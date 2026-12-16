import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  FileText,
  HelpCircle,
  MessagesSquare,
  X,
} from 'lucide-react';
import { BatchCard } from '../components/BatchCard';
import { NoteCard, NoteCardSkeleton } from '../components/NoteCard';
import { toast } from '../components/Toaster';
import {
  fetchBatchInfo,
  fetchBatchTests,
  fetchTeacherDetails,
  fetchTestInstructions,
  fetchTodaysSchedule,
} from '../lib/api';
import { useRouter, useSearchParams } from '../lib/router';
import {
  extractNotesFromSchedules,
  getScheduleStatus,
  isVideoSchedule,
} from '../lib/schedule';

function extractId(v: any): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') return extractId(v._id || v.id);
  return '';
}

function BatchDetailSkeleton() {
  return (
    <div className="p-5" aria-busy="true" aria-label="Loading batch details">
      <div className="container mx-auto px-0 py-6">
        <div className="rounded-lg border bg-background p-6 divshadow">
          <div className="skeleton-shimmer h-8 w-64 max-w-full rounded" />
          <div className="mt-5 flex flex-wrap gap-3">
            <div className="skeleton-shimmer h-9 w-28 rounded-md" />
            <div className="skeleton-shimmer h-9 w-32 rounded-md" />
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="rounded-lg border p-4">
                <div className="flex items-center gap-3">
                  <div className="skeleton-shimmer h-10 w-10 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="skeleton-shimmer h-4 w-4/5 rounded" />
                    <div className="skeleton-shimmer h-3 w-2/5 rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function TestsTabPanel({ batchId }: { batchId: string }) {
  const router = useRouter();
  const [tests, setTests] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  const [syllabusData, setSyllabusData] = useState<Record<string, any> | null>(
    null,
  );

  useEffect(() => {
    if (!batchId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchBatchTests(batchId);
        const list =
          [res?.data?.data, res?.data, res?.tests, res].find(Array.isArray) ||
          [];
        if (!cancelled) setTests(list);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Unable to load tests');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  const sortedTests = useMemo(
    () =>
      [...tests].sort(
        (a, b) =>
          new Date(a?.startTime || 0).getTime() -
          new Date(b?.startTime || 0).getTime(),
      ),
    [tests],
  );

  const openSyllabus = async (test: Record<string, any>) => {
    setDrawerOpen(true);
    setSyllabusData(null);
    setSyllabusLoading(true);
    try {
      const res = await fetchTestInstructions(
        String(test?._id || ''),
        batchId,
      );
      setSyllabusData(res?.data || res);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load syllabus');
      setDrawerOpen(false);
    } finally {
      setSyllabusLoading(false);
    }
  };

  const handleStartTest = (test: Record<string, any>) => {
    if (!test?._id || String(test?.tag2 || '') === 'StartDisabled') return;
    const startMs = new Date(test?.startTime || 0).getTime();
    const params = new URLSearchParams({
      type: String(test?.tag2 || 'Start').includes('Reattempt')
        ? 'Reattempt'
        : 'Start',
      source: 'BATCH_TEST_SERIES',
      testSource: 'BATCH_TEST_SERIES',
      batchId,
      mode: 'Online',
      startTime: Number.isFinite(startMs) ? String(startMs) : '0',
    });
    router.push(
      `/practice-v2/test/${encodeURIComponent(test._id)}/instructions?${params.toString()}`,
    );
  };

  return (
    <div className="container mx-auto px-0 py-6">
      <div className="rounded-xl border bg-background p-4 divshadow sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Tests</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Batch tests, practice tests and PYQs
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-xl border bg-background p-5">
                <div className="skeleton-shimmer h-4 w-16 rounded" />
                <div className="skeleton-shimmer mt-4 h-5 w-3/4 rounded" />
                <div className="skeleton-shimmer mt-4 h-4 w-full rounded" />
                <div className="skeleton-shimmer mt-5 h-4 w-32 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl bg-red-50 p-5 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        ) : sortedTests.length === 0 ? (
          <div className="rounded-xl bg-muted/50 p-8 text-center text-sm text-muted-foreground">
            No tests available in this batch.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {sortedTests.map((t, idx) => {
              const disabled = String(t?.tag2 || '') === 'StartDisabled';
              const actionLabel =
                String(t?.tag2 || 'Start').replace('Disabled', '') || 'Start';
              const marks = Number(t?.totalMarks || 0);
              const startDate = new Date(t?.startTime || 0);
              const formattedStart = Number.isNaN(startDate.getTime())
                ? '—'
                : startDate.toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

              return (
                <article
                  key={String(t?._id || idx)}
                  className="rounded-xl border bg-background p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <h3 className="line-clamp-2 text-base font-semibold text-foreground sm:text-lg">
                    {t?.name || 'Untitled Test'}
                  </h3>

                  <div className="mt-4 flex items-center gap-3">
                    <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{Number(t?.totalQuestions || 0)} Questions</span>
                        <span>|</span>
                        <span>{marks} Marks</span>
                        <span>|</span>
                        <span>{Number(t?.maxDuration || 0)} Mins</span>
                        <span>|</span>
                        <span>Attempts: {Number(t?.attempts || 0)}</span>
                      </div>
                    </div>

                    <div className="hidden min-w-[70px] text-center text-[11px] text-muted-foreground sm:block">
                      <div>Earn upto</div>
                      <div className="font-semibold text-foreground">
                        {marks}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleStartTest(t)}
                      className="flex shrink-0 flex-col items-center gap-1 text-[11px] font-medium text-[#5a4bda] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#7567ee] text-white">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                      {actionLabel}
                    </button>
                  </div>

                  <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" />
                    <span>Started on {formattedStart}</span>
                  </div>

                  {t?.enableSyllabus !== false && (
                    <button
                      type="button"
                      onClick={() => openSyllabus(t)}
                      className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#1673c9] underline underline-offset-2"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Syllabus
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {drawerOpen && (
          <div
            className="fixed inset-0 z-[100] bg-black/35"
            onClick={() => setDrawerOpen(false)}
          >
            <aside
              className="absolute top-0 right-0 h-full w-full max-w-[520px] overflow-y-auto bg-background shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-5 py-4">
                <h3 className="text-lg font-semibold">Syllabus</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-full p-2 hover:bg-muted"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5">
                {syllabusLoading ? (
                  <div className="space-y-3">
                    <div className="skeleton-shimmer h-5 w-40 rounded" />
                    <div className="skeleton-shimmer h-4 w-full rounded" />
                    <div className="skeleton-shimmer h-4 w-2/3 rounded" />
                  </div>
                ) : (
                  <div
                    className="prose prose-sm max-w-none dark:prose-invert"
                    dangerouslySetInnerHTML={{
                      __html:
                        syllabusData?.syllabus?.en ||
                        '<p>No syllabus available.</p>',
                    }}
                  />
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

export function BatchDetailPage({ batchId }: { batchId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<'batch' | 'announcement'>('batch');
  const [activeTab, setActiveTab] = useState<'classes' | 'live' | 'tests'>(
    'classes',
  );
  const [details, setDetails] = useState<Record<string, any> | null>(null);
  const [internalId, setInternalId] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [announcements, setAnnouncements] = useState<Array<Record<string, any>>>([]);
  const [annLoading, setAnnLoading] = useState(false);
  const [annHasMore, setAnnHasMore] = useState(true);
  const [annPage, setAnnPage] = useState(1);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const [liveSchedules, setLiveSchedules] = useState<Array<Record<string, any>>>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [teacherMap, setTeacherMap] = useState<
    Record<string, { name: string; imageUrl: string }>
  >({});

  useEffect(() => {
    const t = searchParams.get('toast');
    if (t) toast.success(decodeURIComponent(t));
  }, [searchParams]);

  useEffect(() => {
    if (!batchId) return;
    let cancelled = false;
    (async () => {
      setLoadingDetails(true);
      setDetailsError(null);
      try {
        const res = await fetchBatchInfo(batchId, 'details');
        const data = res?.data || null;
        if (!cancelled) {
          setDetails(data);
          if (data?._id) setInternalId(data._id);
        }
      } catch (err: any) {
        if (!cancelled) {
          setDetailsError(err?.message || 'Error fetching batch details');
        }
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  useEffect(() => {
    if (viewMode === 'announcement') {
      setAnnouncements([]);
      setAnnPage(1);
      setAnnHasMore(true);
    }
  }, [viewMode]);

  useEffect(() => {
    const targetId = internalId || batchId;
    if (viewMode !== 'announcement' || !targetId) return;
    let cancelled = false;
    (async () => {
      setAnnLoading(true);
      try {
        const res = await fetchBatchInfo(targetId, 'announcement', annPage);
        const list = Array.isArray(res?.data) ? res.data : [];
        if (!cancelled) {
          setAnnouncements((prev) => (annPage === 1 ? list : [...prev, ...list]));
          setAnnHasMore(list.length > 0);
        }
      } catch {
        if (!cancelled) {
          toast.error('Failed to load announcements');
          setAnnHasMore(false);
        }
      } finally {
        if (!cancelled) setAnnLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [viewMode, internalId, batchId, annPage]);

  useEffect(() => {
    setLiveSchedules([]);
    setLiveLoaded(false);
    setLiveLoading(false);
    setLiveError('');
    setTeacherMap({});
  }, [batchId]);

  useEffect(() => {
    if (activeTab !== 'live' || liveLoaded || !details) return;
    let cancelled = false;
    (async () => {
      setLiveLoading(true);
      setLiveError('');
      try {
        const bId = String(details?.batchId || details?._id || batchId);
        const res = await fetchTodaysSchedule(bId);
        const list = Array.isArray(res?.data) ? res.data : [];
        const tIds = Array.from(
          new Set<string>(
            list
              .filter(isVideoSchedule)
              .flatMap((s: any) =>
                Array.isArray(s?.teachers)
                  ? s.teachers
                  : s?.teachers
                    ? [s.teachers]
                    : [],
              )
              .map((t: any) => extractId(t))
              .filter(Boolean),
          ),
        );
        let tData: Record<string, { name: string; imageUrl: string }> = {};
        if (tIds.length > 0) {
          const tRes = await fetchTeacherDetails(tIds);
          tData = (Array.isArray(tRes?.data) ? tRes.data : []).reduce(
            (acc: any, t: any) => {
              const id = extractId(t);
              if (id) {
                acc[id] = {
                  name: String(t?.name || ''),
                  imageUrl: t?.imageId
                    ? `${t.imageId.baseUrl || ''}${t.imageId.key || ''}`
                    : String(t?.photoUrl || t?.PhotoUrl || ''),
                };
              }
              return acc;
            },
            {},
          );
        }
        if (!cancelled) {
          setLiveSchedules(list);
          setTeacherMap(tData);
          setLiveLoaded(true);
        }
      } catch (err: any) {
        if (!cancelled) {
          setLiveError(err?.message || "Unable to load today's schedule.");
          setLiveLoaded(true);
        }
      } finally {
        if (!cancelled) setLiveLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, batchId, details, liveLoaded]);

  const handleOpenLiveClass = (item: Record<string, any>) => {
    const st = getScheduleStatus(item);
    if (st.isCancelled) {
      toast.error('This class was cancelled.');
      return;
    }
    if (st.isUpcoming) {
      toast.error('This live class has not started yet.');
      return;
    }
    const urlType = String(item?.urlType || item?.scheduleType || '');
    const subj = item?.subjectId || item?.subject;
    const subjSlug =
      (typeof subj === 'string' ? subj : subj?.slug || subj?._id) || '';
    const params = new URLSearchParams({
      batchId: String(
        item?.batchId || details?.batchId || details?._id || batchId,
      ),
      SubjectId: String(subjSlug),
      ChildId: String(item?._id || ''),
      Type: urlType,
      isLocked: String(Boolean(item?.isLocked)),
      topicId: String(item?.slug || ''),
    });
    if (st.isLive) {
      router.push(`/live?${params.toString()}`);
      return;
    }
    params.set(
      'VideoUrl',
      String(item?.videoDetails?.videoUrl || item?.url || ''),
    );
    router.push(`/watch?${params.toString()}`);
  };

  const handleShareBatch = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Batch link copied to clipboard!');
    } catch {
      toast('Share URL: ' + window.location.href);
    }
  };

  if (viewMode === 'batch' && loadingDetails && !details) {
    return <BatchDetailSkeleton />;
  }

  if (viewMode === 'announcement') {
    return (
      <>
        {previewImg && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70"
            onClick={() => setPreviewImg(null)}
          >
            <div className="divshadow relative w-full max-w-3xl rounded bg-foreground p-4 dark:border">
              <img
                src={previewImg}
                alt="Preview"
                className="mx-auto max-h-[80vh] rounded-lg"
              />
            </div>
          </div>
        )}

        <div className="min-w-0 w-full max-w-full overflow-x-hidden px-3 py-5 sm:p-5">
          <div className="container mx-auto px-0 py-6">
            <div className="divshadow rounded-lg border bg-background p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('batch')}
                  className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  ← Back to Batch
                </button>
                <h3 className="text-xl font-bold">📢 Announcements</h3>
              </div>

              {annLoading && annPage === 1 ? (
                <div className="grid grid-cols-1 gap-4 py-4 md:grid-cols-2 lg:grid-cols-3">
                  <BatchCard isPlaceholder />
                  <BatchCard isPlaceholder />
                  <BatchCard isPlaceholder />
                </div>
              ) : announcements.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 gap-4 py-4 md:grid-cols-2 lg:grid-cols-3">
                    {announcements.map((ann, idx) => (
                      <div
                        key={String(ann?._id || ann?.createdAt || idx)}
                        className="no-scrollbar divshadow flex max-h-96 flex-col justify-between gap-4 overflow-y-scroll rounded-lg border bg-background p-4"
                      >
                        <div className="flex items-start gap-4">
                          <img
                            className="h-11 w-11"
                            src="/assets/img/defaultSubject.svg"
                            alt="PW Logo"
                          />
                          <div>
                            <span className="mt-3 text-sm font-bold">
                              PW Team
                            </span>
                            <p className="text-xs text-muted-foreground">
                              {ann?.createdAt
                                ? new Date(ann.createdAt).toLocaleString()
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 text-sm">
                          <p className="whitespace-pre-wrap break-words">
                            {ann?.announcement}
                          </p>
                        </div>

                        {ann?.attachment && (
                          <div
                            onClick={() =>
                              setPreviewImg(
                                `${ann.attachment.baseUrl || ''}${ann.attachment.key || ''}`,
                              )
                            }
                            className="cursor-pointer"
                          >
                            <div className="relative aspect-video w-full">
                              <img
                                src={`${ann.attachment.baseUrl || ''}${ann.attachment.key || ''}`}
                                alt="Announcement visual"
                                className="h-full w-full rounded object-contain"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {annHasMore && (
                    <div className="mt-4 flex flex-col items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setAnnPage((p) => p + 1)}
                        disabled={annLoading}
                        className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                      >
                        {annLoading ? 'Loading...' : 'Load More'}
                      </button>
                      <p
                        data-gb-powered="1"
                        className="text-center text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground"
                      >
                        POWERED BY GB STUDY
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-md border p-3 text-center">
                  <p className="p-4">No announcements available.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  const resolvedBatchId = String(details?.batchId || details?._id || batchId);
  const subjects: Array<Record<string, any>> = Array.isArray(details?.subjects)
    ? details.subjects
    : [];
  const liveNotes = extractNotesFromSchedules(liveSchedules);
  const videoClasses = liveSchedules.filter(isVideoSchedule);

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-hidden px-3 py-5 sm:p-5">
      <div className="rounded-[20px_20px_0_0] border bg-background">
        <div className="overflow-hidden rounded-[20px_20px_0_0]">
          <div className="container mx-auto bg-[#20262c] bg-[url(/assets/img/descriptionHeader.svg)] bg-cover bg-center bg-no-repeat px-4 py-6">
            {details ? (
              <h1 className="p-2 text-2xl font-bold text-white">
                {details.name}
              </h1>
            ) : (
              <div className="h-8 w-64 animate-pulse rounded bg-muted-foreground/30 p-2" />
            )}
          </div>
        </div>

        <div className="divshadow flex min-w-0 w-full flex-wrap items-center justify-between px-0 py-1 sm:py-0">
          <div className="mx-3 flex min-w-0 max-w-full gap-5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('tests')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all ${
                activeTab === 'tests'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              📝 Tests
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('classes')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all ${
                activeTab === 'classes'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              🎁 All Classes
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all ${
                activeTab === 'live'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              🔴 Live Classes
            </button>
          </div>

          <div className="mx-5 flex items-center gap-1 rounded-lg py-2 text-foreground sm:py-0">
            <button
              type="button"
              onClick={handleShareBatch}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium transition hover:bg-accent hover:text-accent-foreground"
            >
              <MessagesSquare className="h-4 w-4" />
              Share Batch
            </button>

            <button
              type="button"
              onClick={() => setViewMode('announcement')}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium transition hover:bg-accent hover:text-accent-foreground"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                className="stroke-black dark:stroke-white"
              >
                <path
                  d="M14.1426 15.8113C15.5636 15.6427 16.9337 15.3087 18.2333 14.8289C17.1557 13.6328 16.4999 12.0492 16.4999 10.3125V9.78689C16.5 9.7746 16.5 9.76231 16.5 9.75C16.5 7.26472 14.4853 5.25 12 5.25C9.51472 5.25 7.5 7.26472 7.5 9.75L7.49985 10.3125C7.49985 12.0492 6.84396 13.6328 5.76636 14.8289C7.06605 15.3087 8.43632 15.6428 9.85735 15.8113M14.1426 15.8113C13.44 15.8946 12.7249 15.9375 11.9999 15.9375C11.2749 15.9375 10.5599 15.8946 9.85735 15.8113M14.1426 15.8113C14.2124 16.0283 14.25 16.2598 14.25 16.5C14.25 17.7426 13.2426 18.75 12 18.75C10.7574 18.75 9.75 17.7426 9.75 16.5C9.75 16.2598 9.78764 16.0284 9.85735 15.8113"
                  strokeWidth="1.325"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="16.125"
                  cy="7.125"
                  r="3.1875"
                  fill="#BF2734"
                  stroke="white"
                  strokeWidth="1.125"
                />
              </svg>
              Announcement
            </button>
          </div>
        </div>
      </div>

      {detailsError && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {detailsError}
        </div>
      )}

      {activeTab === 'tests' && <TestsTabPanel batchId={resolvedBatchId} />}

      {activeTab === 'classes' && (
        <div className="container mx-auto min-w-0 max-w-full px-0 py-6">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <div className="divshadow min-w-0 max-w-full overflow-hidden rounded-lg border bg-background p-4 sm:p-6">
              <h3 className="mb-2 text-2xl font-bold max-md:text-xl max-sm:text-base">
                Subjects
              </h3>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {subjects.length > 0
                  ? subjects.map((subj) => {
                      const imgUrl = subj?.imageId
                        ? `${subj.imageId.baseUrl || ''}${subj.imageId.key || ''}`
                        : '/assets/img/defaultSubject.svg';
                      const targetBatch = String(
                        details?.batchId || details?._id || details?.slug || batchId,
                      );
                      const qs = new URLSearchParams();
                      const bsId =
                        extractId(subj?.batchSubjectId) || extractId(subj);
                      const sId =
                        extractId(subj?.subjectId) ||
                        extractId(subj?.subject?._id) ||
                        extractId(subj?.subjectDetails?._id);
                      if (bsId) qs.set('batchSubjectId', bsId);
                      if (sId) qs.set('subjectId', sId);
                      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

                      return (
                        <div
                          key={String(subj?._id || subj?.slug)}
                          onClick={() =>
                            router.push(
                              `/study/batches/${targetBatch}/subjects/${subj?.slug}${queryStr}`,
                            )
                          }
                          className="divshadow flex min-w-0 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg border bg-background p-3 transition-shadow hover:shadow-md sm:p-4"
                        >
                          <div className="flex-shrink-0 text-xl text-[#2a4365]">
                            <img
                              src={imgUrl}
                              alt={subj?.subject || 'Subject'}
                              width={40}
                              height={40}
                              className="h-10 w-10 object-contain"
                              onError={(e) => {
                                e.currentTarget.src =
                                  '/assets/img/defaultSubject.svg';
                              }}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="min-w-0 max-w-full overflow-hidden">
                              <p className="block w-full truncate text-sm font-semibold text-foreground sm:text-base md:text-lg">
                                {subj?.subject}
                              </p>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {subj?.tagCount ?? 0} Chapters
                            </p>
                          </div>
                        </div>
                      );
                    })
                  : Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="space-y-3">
                        <div className="h-4 w-full animate-pulse rounded bg-muted-foreground/30" />
                        <div className="h-4 w-5/6 animate-pulse rounded bg-muted-foreground/30" />
                        <div className="h-4 w-4/6 animate-pulse rounded bg-muted-foreground/30" />
                      </div>
                    ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'live' && (
        <div className="container mx-auto space-y-6 px-0 py-6">
          <section className="divshadow rounded-xl border bg-background p-4 sm:p-6">
            <h2 className="mb-4 text-lg font-semibold">Live Classes</h2>
            {liveError && (
              <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                {liveError}
              </div>
            )}
            <div className="flex gap-4 overflow-x-auto pb-2 sm:flex-wrap">
              {liveLoading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <article
                    key={idx}
                    aria-hidden="true"
                    className="w-[220px] min-w-[220px] rounded-md border bg-background p-3"
                  >
                    <div className="skeleton-shimmer h-28 w-full rounded" />
                    <div className="mt-3 flex justify-between gap-3">
                      <div className="skeleton-shimmer h-6 w-16 rounded" />
                      <div className="skeleton-shimmer h-4 w-20 rounded" />
                    </div>
                    <div className="skeleton-shimmer mt-3 h-4 w-full rounded" />
                  </article>
                ))
              ) : videoClasses.length === 0 ? (
                <div className="w-full rounded-lg bg-muted/60 p-7 text-center text-sm text-muted-foreground">
                  No live or recorded classes are scheduled today.
                </div>
              ) : (
                videoClasses.map((item, idx) => {
                  const rawT = Array.isArray(item?.teachers)
                    ? item.teachers[0]
                    : item?.teachers;
                  const tInfo = teacherMap[extractId(rawT)];
                  const rawTImg =
                    rawT && typeof rawT === 'object' && rawT?.imageId
                      ? `${rawT.imageId.baseUrl || ''}${rawT.imageId.key || ''}`
                      : '';
                  const tImg =
                    tInfo?.imageUrl ||
                    rawTImg ||
                    item?.videoDetails?.image ||
                    '/assets/img/teacher-placeholder.png';
                  const tName =
                    tInfo?.name ||
                    (rawT && typeof rawT === 'object' ? rawT?.name : '') ||
                    '';
                  const st = getScheduleStatus(item);
                  const tag = st.isCancelled
                    ? 'CANCELLED'
                    : st.isLive
                      ? 'LIVE'
                      : st.isUpcoming
                        ? 'UPCOMING'
                        : 'ENDED';
                  const startDate = new Date(item?.startTime || 0);
                  const startStr = Number.isNaN(startDate.getTime())
                    ? '—'
                    : startDate.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                  return (
                    <div
                      key={String(item?._id || idx)}
                      onClick={() => handleOpenLiveClass(item)}
                      className="w-[220px] min-w-[220px] max-w-[220px] cursor-pointer select-none overflow-hidden rounded-md border bg-background p-2 shadow-md transition hover:shadow-lg"
                    >
                      <div
                        className="relative h-28 w-full bg-cover bg-center"
                        style={{
                          backgroundImage:
                            "url('https://study-mf.pw.live/static/image/teacherbg.807b2b2f.png')",
                        }}
                      >
                        <img
                          src={tImg}
                          alt={tName}
                          draggable={false}
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            e.currentTarget.src =
                              '/assets/img/teacher-placeholder.png';
                          }}
                        />
                        {tName.trim() && (
                          <div className="absolute bottom-0 w-full bg-foreground/90 py-1 text-center text-sm font-medium capitalize text-background">
                            {tName}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between py-3 text-xs uppercase">
                        <span
                          className={`rounded-md px-2 py-1 font-medium ${
                            tag === 'LIVE'
                              ? 'bg-red-600 text-white'
                              : tag === 'UPCOMING'
                                ? 'bg-purple-600 text-purple-100'
                                : tag === 'ENDED'
                                  ? 'bg-emerald-500 text-green-100'
                                  : 'bg-red-100 text-red-600'
                          }`}
                        >
                          {tag}
                        </span>
                        <span className="flex items-center gap-1 uppercase text-muted-foreground">
                          <Clock size={14} className="stroke-[2.5]" />
                          {startStr}
                        </span>
                      </div>

                      <div className="border-t py-1 text-center text-sm font-semibold text-foreground">
                        {item?.topic || item?.subjectId?.name || 'Live Class'}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="divshadow rounded-xl border bg-background p-4 sm:p-6">
            <h2 className="mb-4 text-lg font-semibold">Today's Notes</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {liveLoading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <NoteCardSkeleton key={idx} />
                ))
              ) : liveNotes.length === 0 ? (
                <div className="rounded-lg bg-muted/60 p-7 text-center text-sm text-muted-foreground md:col-span-2 xl:col-span-3">
                  No notes are scheduled today.
                </div>
              ) : (
                liveNotes.map((n) => <NoteCard key={n.id} note={n} />)
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
