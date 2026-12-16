import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  NotebookPen,
  PlayCircle,
} from 'lucide-react';
import { AttachmentsModal } from '../components/AttachmentsModal';
import { toast } from '../components/Toaster';
import { fetchPdfUrl, fetchTeacherDetails } from '../lib/api';
import { useRouter } from '../lib/router';
import { getStudyHistory, type StudyHistoryItem } from '../lib/storage';

const toArr = <T,>(v: T | T[] | null | undefined): T[] =>
  Array.isArray(v) ? v : v ? [v] : [];

function extractId(v: any): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') return extractId(v._id || v.id);
  return '';
}

function getTeacherIdFromHistory(item: StudyHistoryItem): string {
  const sched = item?.meta?.schedule as Record<string, any> | undefined;
  return extractId(toArr(sched?.teachers)[0]);
}

function formatWatchedTime(raw?: string, timeOnly = false): string {
  const d = new Date(raw || 0);
  if (Number.isNaN(d.getTime())) return '';
  if (timeOnly) {
    return d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function formatDayGroup(raw?: string): string {
  const d = new Date(raw || 0);
  if (Number.isNaN(d.getTime())) return 'History';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function extractAttachmentsFromSchedule(sched: Record<string, any> | null) {
  if (!sched) {
    return {
      notes: [] as Array<{ id: string; title: string; attachment: any }>,
      dppQuiz: null as any,
      dppPdfs: [] as Array<{ id: string; title: string; attachment: any }>,
      dppVideos: [] as Array<Record<string, any>>,
    };
  }

  const notes = toArr(sched?.homeworkIds).flatMap((hw: any) =>
    toArr(hw?.attachmentIds).map((att: any) => ({
      id: `${hw?._id || 'note'}-${att?._id || att?.key || 'file'}`,
      title: hw?.topic || hw?.name || att?.name || 'Class Notes',
      attachment: att,
    })),
  );

  let dppQuiz: any = null;
  for (const cand of [
    ...toArr(sched?.dpps),
    ...toArr(sched?.dppIds),
    ...toArr(sched?.exerciseIds),
  ]) {
    if (!cand || typeof cand === 'string') continue;
    const details = cand?.dppQuizDetails || cand;
    const test =
      details?.test || details?.exercise || (details?._id ? details : null);
    if (test?._id) {
      dppQuiz = {
        ...cand,
        dppQuizDetails: { ...details, test },
      };
      break;
    }
  }

  const dppPdfs = toArr(sched?.dpp?.homeworkIds).flatMap((hw: any) =>
    toArr(hw?.attachmentIds).map((att: any) => ({
      id: `${hw?._id || 'dpp'}-${att?._id || att?.key || 'file'}`,
      title: hw?.topic || hw?.name || att?.name || 'DPP PDF',
      attachment: att,
    })),
  );

  const dppVideos = [
    ...toArr(sched?.dppVideos),
    ...toArr(sched?.dpp?.dppVideos),
  ].filter((x) => x && typeof x === 'object');

  return { notes, dppQuiz, dppPdfs, dppVideos };
}

export function HistoryPage() {
  const router = useRouter();
  const [history, setHistory] = useState<StudyHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState<
    Record<string, { name: string; imageUrl: string }>
  >({});
  const [modalSchedule, setModalSchedule] = useState<Record<string, any> | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHistory(getStudyHistory());
      setLoading(false);
    };
    sync();
    window.addEventListener('studyHistoryUpdated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('studyHistoryUpdated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    const missingIds = Array.from(
      new Set(
        history
          .filter((h) => h.type === 'lecture')
          .map(getTeacherIdFromHistory)
          .filter(Boolean),
      ),
    ).filter((id) => teachers[id] === undefined);

    if (missingIds.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchTeacherDetails(missingIds);
        const list = Array.isArray(res?.data) ? res.data : [];
        const next: Record<string, { name: string; imageUrl: string }> = {};
        missingIds.forEach((id) => {
          next[id] = { name: '', imageUrl: '' };
        });
        list.forEach((t: any) => {
          const id = extractId(t);
          if (id) {
            next[id] = {
              name: String(t?.name || ''),
              imageUrl: t?.imageId
                ? `${t.imageId.baseUrl || ''}${t.imageId.key || ''}`
                : String(t?.photoUrl || t?.PhotoUrl || ''),
            };
          }
        });
        if (!cancelled) setTeachers((prev) => ({ ...prev, ...next }));
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [history, teachers]);

  const grouped = useMemo(() => {
    const map = new Map<string, StudyHistoryItem[]>();
    history.forEach((item) => {
      const day = formatDayGroup(item.watchedAt);
      map.set(day, [...(map.get(day) || []), item]);
    });
    return Array.from(map.entries());
  }, [history]);

  const openHistoryItem = (item: StudyHistoryItem) => {
    const route = String(item?.meta?.route || '');
    if (route) {
      router.push(route);
      return;
    }
    if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  };

  const attachments = useMemo(
    () => extractAttachmentsFromSchedule(modalSchedule),
    [modalSchedule],
  );

  const openAttachmentPdf = async (att: any, pdfId: string) => {
    const direct = `${att?.baseUrl || ''}${att?.key || ''}`;
    try {
      const bId = String(modalSchedule?.batchId || '');
      const sId = String(
        modalSchedule?.subjectId?.slug || modalSchedule?.subjectId || '',
      );
      if (bId && sId && modalSchedule?._id) {
        const res = await fetchPdfUrl(
          bId,
          sId,
          String(modalSchedule._id),
          String(att?._id || pdfId),
        );
        const data = res?.data?.data ?? res?.data;
        const resolved =
          data?.baseUrl && data?.key ? `${data.baseUrl}${data.key}` : '';
        if (resolved) {
          window.open(resolved, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      if (direct) {
        window.open(direct, '_blank', 'noopener,noreferrer');
        return;
      }
      toast.error('PDF is not available');
    } catch {
      if (direct) {
        window.open(direct, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Unable to open PDF');
      }
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-muted"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold">History</h1>
            <p className="text-xs text-muted-foreground">
              Your recent study activity
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-3 py-5 sm:px-4">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="skeleton-shimmer h-32 rounded-2xl"
              />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="grid min-h-[55vh] place-items-center text-center">
            <div>
              <Clock className="mx-auto h-12 w-12 text-muted-foreground/60" />
              <h2 className="mt-4 text-lg font-semibold">No history yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Lectures, notes and DPP activity will appear here.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([day, items]) => (
              <section key={day}>
                <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
                  {day}
                </h2>
                <div className="grid grid-cols-1 gap-4">
                  {items.map((item, idx) => {
                    const key =
                      item._id || `${item.type}-${item.contentId}-${idx}`;
                    const openItem = () => openHistoryItem(item);

                    if (item.type === 'lecture') {
                      const tId = getTeacherIdFromHistory(item);
                      const teacher = teachers[tId];
                      const sched = item?.meta?.schedule as any;
                      const tImg =
                        teacher?.imageUrl ||
                        sched?.videoDetails?.image ||
                        '/assets/img/teacher-placeholder.png';
                      const wDate = formatWatchedTime(item.watchedAt);
                      return (
                        <article
                          key={key}
                          className="overflow-hidden rounded-2xl border border-t-[6px] border-t-muted bg-background p-4 shadow-sm transition hover:shadow-md"
                        >
                          <div className="flex items-start gap-3">
                            <div className="relative h-[72px] w-[72px] shrink-0 lg:h-[58px] lg:w-[58px]">
                              <div className="h-full w-full overflow-hidden rounded-lg bg-pink-100">
                                <img
                                  src={tImg}
                                  alt={teacher?.name || 'Teacher'}
                                  className="h-full w-full object-contain object-bottom"
                                  onError={(e) => {
                                    e.currentTarget.src =
                                      '/assets/img/teacher-placeholder.png';
                                  }}
                                />
                              </div>
                              <PlayCircle className="absolute -right-1 -bottom-1 z-10 h-7 w-7 text-red-500 drop-shadow-sm" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                                <span>Lecture</span>
                                {wDate && <span>• {wDate}</span>}
                              </div>
                              <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
                                {item.title}
                              </h3>
                              {item.subject && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {item.subject}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md sm:pl-[70px]">
                            <button
                              type="button"
                              onClick={openItem}
                              className="flex items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                            >
                              <PlayCircle className="h-5 w-5" />
                              Resume
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalSchedule(sched || null);
                                setModalOpen(true);
                              }}
                              className="rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-muted/70"
                            >
                              Notes & more
                            </button>
                          </div>
                        </article>
                      );
                    }

                    if (item.type === 'note' || item.type === 'dpp-pdf') {
                      const isDpp = item.type === 'dpp-pdf';
                      const wDate = formatWatchedTime(item.watchedAt);
                      return (
                        <article
                          key={key}
                          className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md"
                        >
                          <div className="flex items-center gap-3">
                            <img
                              src={
                                isDpp
                                  ? 'https://static.pw.live/study-mf/assets/svg/dpp-android-1764087274.svg'
                                  : 'https://static.pw.live/study-mf/assets/svg/notes-android-1764087133.svg'
                              }
                              alt={isDpp ? 'DPP PDF' : 'Notes'}
                              className={`h-[72px] w-[72px] shrink-0 rounded-xl object-contain ${
                                isDpp ? 'bg-amber-100' : 'bg-sky-100'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="mb-1 flex items-center gap-2 text-xs uppercase text-muted-foreground">
                                <span>{isDpp ? 'DPP PDF' : 'Notes'}</span>
                                {wDate && <span>• {wDate}</span>}
                              </div>
                              <h3
                                className="truncate text-sm font-semibold sm:text-base"
                                title={item.title}
                              >
                                {item.title}
                              </h3>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={openItem}
                            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                          >
                            <Eye className="h-5 w-5" />
                            {isDpp ? 'View DPP PDF' : 'View Note'}
                          </button>
                        </article>
                      );
                    }

                    if (item.type === 'dpp-quiz') {
                      const wDate = formatWatchedTime(item.watchedAt);
                      const qs = Number(item?.meta?.totalQuestions || 0);
                      const marks = Number(item?.meta?.totalMarks || 0);
                      const dur =
                        item?.meta?.maxDuration || item?.meta?.duration;
                      return (
                        <article
                          key={key}
                          className="rounded-2xl border bg-background p-4 shadow-sm transition hover:shadow-md"
                        >
                          <div className="flex gap-3">
                            <img
                              src="https://static.pw.live/pw-omni/assets/svg/dpp-v2-chin-icon-1762937440.svg"
                              alt="DPP"
                              className="h-20 w-20 shrink-0 rounded-xl object-contain"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="mb-1 text-xs text-muted-foreground">
                                DPP {wDate ? `• ${wDate}` : ''}
                              </div>
                              <h3
                                className="truncate text-sm font-semibold"
                                title={item.title}
                              >
                                {item.title}
                              </h3>
                              <p className="mt-2 text-xs text-muted-foreground">
                                {qs} Qs • {marks} Marks
                                {dur ? ` • ${dur} min` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={openItem}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                          >
                            <NotebookPen className="h-4 w-4" />
                            Attempt
                          </button>
                        </article>
                      );
                    }

                    const wTime = formatWatchedTime(item.watchedAt, true);
                    return (
                      <article
                        key={key}
                        className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src="https://static.pw.live/study-mf/assets/svg/dpp-android-1764087274.svg"
                            alt="DPP"
                            className="h-[72px] w-[72px] shrink-0 rounded-xl bg-amber-100 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span>DPP Video</span>
                              {wTime && <span>• {wTime}</span>}
                            </div>
                            <h3
                              className="truncate text-sm font-semibold sm:text-base"
                              title={item.title}
                            >
                              {item.title}
                            </h3>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={openItem}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                        >
                          <PlayCircle className="h-5 w-5" />
                          Resume DPP Solution Video
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <AttachmentsModal
        open={modalOpen}
        title={
          (modalSchedule?.topic as string) ||
          (modalSchedule?.videoDetails?.name as string) ||
          'Attachments'
        }
        notes={attachments.notes}
        dppQuiz={attachments.dppQuiz}
        dppPdfs={attachments.dppPdfs}
        dppVideos={attachments.dppVideos}
        onClose={() => setModalOpen(false)}
        onOpenPdf={(att, id) => openAttachmentPdf(att, id)}
        onAttemptDpp={() => toast('Open this chapter to attempt the attached DPP.')}
        onWatchDppVideo={(vid) => {
          const bId = String(modalSchedule?.batchId || vid?.batchId || '');
          const sId = String(
            modalSchedule?.subjectId?.slug || modalSchedule?.subjectId || '',
          );
          if (bId && vid?._id) {
            const params = new URLSearchParams({
              batchId: bId,
              SubjectId: sId,
              ChildId: String(vid._id),
              Type: String(vid?.urlType || ''),
              VideoUrl: String(vid?.videoDetails?.videoUrl || vid?.url || ''),
            });
            window.location.assign(`/watch?${params.toString()}`);
          }
        }}
      />
    </main>
  );
}
