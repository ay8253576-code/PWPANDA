import { useEffect, useState } from 'react';
import { toast } from '../components/Toaster';
import { fetchSubjectInfo } from '../lib/api';
import { useRouter, useSearchParams } from '../lib/router';

function formatSubjectTitle(slug: string): string {
  if (!slug) return 'Unknown';
  try {
    return decodeURIComponent(slug)
      .replace(/-\d+$/, '')
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  } catch {
    return 'Unknown';
  }
}

export function SubjectChaptersPage({
  batchId,
  subjectId,
}: {
  batchId: string;
  subjectId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const batchSubjectId = searchParams.get('batchSubjectId') || '';
  const querySubjectId = searchParams.get('subjectId') || '';

  const [chapters, setChapters] = useState<Array<Record<string, any>>>([]);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    setLoading(true);
    setChapters([]);
    setPage(1);
  }, [batchId, subjectId]);

  useEffect(() => {
    if (!batchId || !subjectId) return;
    let cancelled = false;

    (async () => {
      if (page === 1) setLoading(true);
      else setLoadingMore(true);
      setError(null);

      try {
        const res = await fetchSubjectInfo(batchId, subjectId, page);
        const list = Array.isArray(res?.data) ? res.data : [];
        if (cancelled) return;
        setChapters((prev) => (page === 1 ? list : [...prev, ...list]));
        setHasMore(list.length > 0);
      } catch (err: any) {
        if (cancelled) return;
        toast.error('Failed to load chapters');
        setError(err?.message || 'Failed to fetch chapters');
        if (page === 1) setChapters([]);
        setHasMore(false);
      } finally {
        if (!cancelled) {
          if (page === 1) setLoading(false);
          else setLoadingMore(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [page, batchId, subjectId]);

  const buildTopicUrl = (slug: string, chapterId?: string) => {
    const qs = new URLSearchParams();
    if (batchSubjectId) qs.set('batchSubjectId', batchSubjectId);
    if (querySubjectId) qs.set('subjectId', querySubjectId);
    if (chapterId) qs.set('chapterId', chapterId);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return `/study/batches/${batchId}/subjects/${subjectId}/subject-topics/${slug}${queryStr}`;
  };

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="space-y-6">
        <h1 className="text-xl font-bold text-foreground sm:text-2xl">
          {formatSubjectTitle(subjectId || 'unknown')}
        </h1>

        <section className="divshadow rounded-xl border bg-background p-4 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">Chapters</h2>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <article
                  key={`skeleton-${idx}`}
                  aria-hidden="true"
                  className="divshadow rounded-xl border bg-background p-4"
                >
                  <div className="border-l-4 border-indigo-400/40 pl-4">
                    <div className="skeleton-shimmer mb-3 h-5 w-3/4 rounded" />
                    <div className="flex gap-2">
                      <div className="skeleton-shimmer h-3 w-20 rounded" />
                      <div className="skeleton-shimmer h-3 w-16 rounded" />
                      <div className="skeleton-shimmer h-3 w-14 rounded" />
                    </div>
                  </div>
                </article>
              ))
            ) : chapters.length === 0 ? (
              <div className="rounded-lg bg-muted/60 p-7 text-center text-sm text-muted-foreground lg:col-span-2">
                No chapters are available for this subject.
              </div>
            ) : (
              chapters.map((ch) => (
                <article
                  key={String(ch?._id || ch?.slug)}
                  onClick={() => router.push(buildTopicUrl(ch.slug, ch._id))}
                  className="divshadow cursor-pointer rounded-xl border bg-background p-4 transition hover:shadow-md"
                >
                  <div className="rounded border-l-4 border-indigo-400 pl-3">
                    <h3 className="mb-2 text-lg font-semibold text-foreground">
                      {ch?.name}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {ch?.videos ?? 0} Videos <span className="mx-1">|</span>
                      {ch?.exercises ?? 0} Exercises
                      <span className="mx-1">|</span> {ch?.notes ?? 0} Notes
                    </p>
                  </div>
                </article>
              ))
            )}
          </div>

          {hasMore && !loading && chapters.length > 0 && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  if (!loadingMore && hasMore) setPage((p) => p + 1);
                }}
                disabled={loadingMore}
                className="rounded-md border px-4 py-2 transition hover:bg-foreground/20 disabled:opacity-50"
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 text-center font-semibold text-red-600">
              {error}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
