import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BatchCard } from '../components/BatchCard';
import { HeroCarousel } from '../components/HeroCarousel';
import { toast } from '../components/Toaster';
import { fetchAllBatches, searchBatches } from '../lib/api';
import { useSearchParams } from '../lib/router';

const PRIORITY_BATCHES = [
  'Yakeen 2027',
  'Yakeen 2.0 2027',
  'Earners',
  'Lakshya JEE 2027',
  'Lakshya NEET 2027',
  'Arjuna JEE 2027',
  'Arjuna NEET 2027',
  'Udaan 2027',
  'Neev 2027',
  'Uday 2027',
  'Parishram 2027',
];

function normName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getPriorityRank(name: string): number {
  const n = normName(name);
  const exactIdx = PRIORITY_BATCHES.findIndex((p) => normName(p) === n);
  if (exactIdx !== -1) return exactIdx;
  const partialIdx = PRIORITY_BATCHES.findIndex((p) => n.includes(normName(p)));
  return partialIdx === -1 ? Number.MAX_SAFE_INTEGER : partialIdx;
}

interface NormalizedBatch {
  _id: string;
  batchId: string;
  batchName: string;
  batchImage: string;
  language: string;
  template: string;
  startDate: string;
  endDate: string;
  batchPrice: number;
  byName: string;
}

function normalizeBatch(raw: Record<string, any>): NormalizedBatch {
  return {
    _id: String(raw?._id || raw?.id || ''),
    batchId: String(raw?.batchId || raw?._id || ''),
    batchName: String(raw?.batchName || raw?.name || ''),
    batchImage: String(raw?.batchImage || raw?.previewImage || ''),
    language: String(raw?.language || ''),
    template: String(raw?.template || raw?.type || 'NORMAL'),
    startDate: String(raw?.startDate || ''),
    endDate: String(raw?.endDate || ''),
    batchPrice: Number(raw?.batchPrice ?? raw?.feeTotal ?? 0),
    byName: String(raw?.byName || ''),
  };
}

function formatBatchDate(raw: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return raw;
}

export function BatchesPage() {
  const [batches, setBatches] = useState<NormalizedBatch[]>([]);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const searchParams = useSearchParams();

  useEffect(() => {
    const t = searchParams.get('toast');
    if (t) toast.error(decodeURIComponent(t));
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    setBatches([]);
  }, [debouncedQuery]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const isSearching = debouncedQuery.trim() !== '';
        const res = isSearching
          ? await searchBatches(debouncedQuery.trim(), page)
          : await fetchAllBatches(String(page));

        const rawList = isSearching
          ? res?.data || res?.batches || []
          : res?.batches || res?.data || [];
        const normalized = Array.isArray(rawList)
          ? rawList.map(normalizeBatch)
          : [];
        const currentPage = Number(res?.currentPage || res?.page || page || 1);
        const totalPages = Number(res?.totalPages || 1);

        if (cancelled) return;
        setBatches((prev) => {
          const combined = page === 1 ? normalized : [...prev, ...normalized];
          if (isSearching) return combined;
          return [...combined].sort((a, b) => {
            const ra = getPriorityRank(a.batchName);
            const rb = getPriorityRank(b.batchName);
            return ra !== rb ? ra - rb : 0;
          });
        });
        setHasMore(currentPage < totalPages);
      } catch (err: any) {
        if (cancelled) return;
        toast.error(err?.message || 'Failed to load batches');
        if (page === 1) setBatches([]);
        setHasMore(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, page]);

  const carouselItems = useMemo(
    () => [
      {
        content: (
          <img
            src="https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/2cd05c71-3897-4e88-9c73-3e307e0dde03.jpg"
            alt="Slide 1"
            className="h-full w-full object-contain"
          />
        ),
      },
      {
        content: (
          <img
            src="https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/4f17deae-eab1-4b19-b5cb-2bb2291d60e5.jpg"
            alt="Slide 2"
            className="h-full w-full object-contain"
          />
        ),
      },
      {
        content: (
          <img
            src="https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/afeb7785-0e5e-4fc9-95e7-57b328032009.jpg"
            alt="Slide 3"
            className="h-full w-full object-contain"
          />
        ),
      },
    ],
    [],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQuery(query);
    setPage(1);
  };

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="rounded-lg border bg-background p-6">
        <h1 className="mb-4 text-2xl font-semibold">Batches</h1>

        <form
          onSubmit={handleSubmit}
          className="divshadow flex flex-wrap items-center gap-3 sm:gap-5"
        >
          <div className="relative w-full">
            <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
              <Search strokeWidth={3} className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="divshadow block w-full flex-grow rounded-md border bg-foreground/10 p-4 ps-10 text-sm outline-none focus:outline-none"
              placeholder="Search Your Batch"
            />
            <button
              type="submit"
              className="absolute end-2.5 bottom-2.5 rounded-lg bg-green-400 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-500 dark:bg-green-500"
            >
              Search
            </button>
          </div>
        </form>

        <HeroCarousel items={carouselItems} />

        {loading && page === 1 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <BatchCard key={idx} isPlaceholder />
            ))}
          </div>
        ) : batches.length > 0 ? (
          <div>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {batches.map((b, idx) => (
                <BatchCard
                  key={b._id || `${b.batchId}-${idx}`}
                  id={b.batchId}
                  title={b.batchName}
                  image={b.batchImage}
                  type={b.language}
                  startDate={formatBatchDate(b.startDate)}
                  endDate={formatBatchDate(b.endDate)}
                  price={b.batchPrice ? b.batchPrice.toFixed(0) : '0'}
                  forText={b.byName}
                  priority={idx === 0}
                />
              ))}
            </div>

            {hasMore && (
              <div className="mt-4 flex flex-col items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!loading && hasMore) setPage((p) => p + 1);
                  }}
                  disabled={loading}
                  className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                >
                  {loading ? 'Loading...' : 'Load More'}
                </button>
                <p
                  data-gb-powered="1"
                  className="text-center text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground"
                >
                  POWERED BY GB STUDY
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-8 text-center text-muted-foreground">
            No batches found.
          </p>
        )}
      </div>
    </div>
  );
}
