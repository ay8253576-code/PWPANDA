import { useEffect, useState } from 'react';
import { BatchCard } from '../components/BatchCard';
import { fetchBatchInfo, syncEnrolledBatches } from '../lib/api';
import {
  getEnrolledBatches,
  setEnrolledBatches,
  type StoredBatch,
} from '../lib/storage';

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function MyBatchesPage() {
  const [batches, setBatches] = useState<StoredBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const readLocal = () => {
      setBatches(getEnrolledBatches());
    };
    readLocal();

    let cancelled = false;
    (async () => {
      try {
        const localBefore = new Map(
          getEnrolledBatches().map((b) => [b.batchId, b]),
        );
        const { enrolledBatches } = await syncEnrolledBatches();
        if (cancelled) return;

        // Enrich any sparse batch entries from local cache or BatchInfo
        const enriched = await Promise.all(
          enrolledBatches.map(async (b) => {
            const cached = localBefore.get(b.batchId);
            if (cached?.batchImage && cached?.startDate) {
              return { ...cached, ...b };
            }
            if (!b.batchImage || !b.startDate) {
              try {
                const detailRes = await fetchBatchInfo(b.batchId, 'details');
                const d = detailRes?.data;
                if (d) {
                  const previewUrl = d.previewImage?.baseUrl
                    ? `${d.previewImage.baseUrl}${d.previewImage.key || ''}`
                    : d.batchImage || cached?.batchImage || '';
                  return {
                    ...cached,
                    ...b,
                    name: String(d.name || b.name),
                    batchName: String(d.name || b.name),
                    batchImage: previewUrl,
                    language: String(d.language || cached?.language || ''),
                    startDate: formatShortDate(d.startDate || cached?.startDate),
                    endDate: formatShortDate(d.endDate || cached?.endDate),
                    batchPrice: Number(d.fee?.total ?? cached?.batchPrice ?? 0),
                    byName: String(d.byName || cached?.byName || ''),
                  };
                }
              } catch {
                // ignore enrichment error
              }
            }
            return { ...cached, ...b };
          }),
        );

        if (!cancelled) {
          setEnrolledBatches(enriched);
          setBatches(enriched);
        }
      } catch {
        // fallback to localStorage
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    window.addEventListener('batchesUpdated', readLocal);
    window.addEventListener('storage', readLocal);
    return () => {
      cancelled = true;
      window.removeEventListener('batchesUpdated', readLocal);
      window.removeEventListener('storage', readLocal);
    };
  }, []);

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="rounded-lg border bg-background p-6">
        <h1 className="mb-4 text-2xl font-semibold">My Batches</h1>

        {loading && batches.length === 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <BatchCard key={i} isPlaceholder />
            ))}
          </div>
        ) : batches.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {batches.map((b, idx) => (
              <BatchCard
                key={b.batchId}
                id={b.batchId}
                title={b.batchName || b.name}
                image={b.batchImage}
                type={b.language}
                startDate={b.startDate || ''}
                endDate={b.endDate || ''}
                price={String(b.batchPrice || 0)}
                forText={b.byName || ''}
                priority={idx === 0}
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 text-center text-gray-500 dark:text-muted-foreground">
            You are not enrolled in any batches yet.
          </div>
        )}
      </div>
    </div>
  );
}
