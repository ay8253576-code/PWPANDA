import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  EllipsisVertical,
  Search,
  X,
} from 'lucide-react';
import { NoteCard, NoteCardSkeleton } from '../components/NoteCard';
import { toast } from '../components/Toaster';
import {
  fetchTeacherDetails,
  fetchTodaysSchedule,
  syncEnrolledBatches,
} from '../lib/api';
import { useRouter } from '../lib/router';
import {
  extractNotesFromSchedules,
  formatCountdown,
  getScheduleStatus,
  isVideoSchedule,
  type NormalizedNote,
} from '../lib/schedule';
import {
  getEnrolledBatches,
  getSelectedBatch,
  setSelectedBatch as saveSelectedBatch,
  type StoredBatch,
} from '../lib/storage';

const TEACHER_PLACEHOLDER = '/assets/img/teacher-placeholder.png';
const BATCH_ICONS = {
  allClasses:
    'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/d9884a89-e9f5-4d01-ad95-ff4435c66284.svg',
  myBatches:
    'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/d9884a89-e9f5-4d01-ad95-ff4435c66284.svg',
};

const toArr = <T,>(v: T | T[] | null | undefined): T[] =>
  Array.isArray(v) ? v : v ? [v] : [];

function extractId(v: any): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') return extractId(v._id || v.id);
  return '';
}

function getTodayIST(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const val = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${val('year')}-${val('month')}-${val('day')}`;
}

function WeeklyCalendarSvg() {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="h-full w-full text-[#6674f4] dark:text-[#60a5fa]"
    >
      <rect width="48" height="48" rx="8" fill="white" />
      <rect x="8" y="11" width="32" height="30" rx="5" fill="currentColor" />
      <rect x="12" y="19" width="24" height="18" rx="2" fill="white" />
      <rect x="14" y="7" width="4" height="10" rx="2" fill="currentColor" />
      <rect x="30" y="7" width="4" height="10" rx="2" fill="currentColor" />
      <path
        d="M16 24H20M24 24H28M32 24H34M16 29H20M24 29H28M32 29H34M16 34H20M24 34H28"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BatchSelectorDrawer({
  open,
  batches,
  selectedBatch,
  onClose,
  onSelect,
}: {
  open: boolean;
  batches: StoredBatch[];
  selectedBatch: StoredBatch | null;
  onClose: () => void;
  onSelect: (b: StoredBatch) => void;
}) {
  const [search, setSearch] = useState('');
  const [chosenId, setChosenId] = useState('');

  useEffect(() => {
    if (!open) return;
    setChosenId(selectedBatch?.batchId || batches[0]?.batchId || '');
    setSearch('');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, batches, selectedBatch, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? batches.filter((b) => b.name.toLowerCase().includes(q))
      : batches;
  }, [batches, search]);

  return (
    <div
      className={`fixed inset-0 z-[80] ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      <button
        type="button"
        aria-label="Close batch selector"
        onClick={onClose}
        className={`absolute inset-0 bg-black/60 transition-opacity ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Select your batch"
        className={`absolute inset-y-0 right-0 flex w-full max-w-[410px] flex-col border-l bg-background shadow-2xl transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
          <h2 className="font-semibold">Select your batch</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md transition hover:bg-muted"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <label className="mb-5 flex h-12 items-center gap-2 rounded-md border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search enrolled batches"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>

          <section role="radiogroup" aria-label="Enrolled batches">
            <h3 className="mb-2 text-sm font-semibold">
              Enrolled Batches ({filtered.length})
            </h3>
            {filtered.length > 0 ? (
              <div className="overflow-hidden rounded-lg border bg-background">
                {filtered.map((b) => {
                  const selected = b.batchId === chosenId;
                  return (
                    <button
                      key={b.batchId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setChosenId(b.batchId)}
                      className={`flex w-full items-center gap-3 border-b px-3 py-3 text-left text-sm transition last:border-b-0 ${
                        selected
                          ? 'bg-[#7567ee]/10 dark:bg-[#29ff94]/10'
                          : 'hover:bg-muted/60'
                      }`}
                    >
                      <span className="min-w-0 flex-1 leading-5">{b.name}</span>
                      <span
                        aria-hidden="true"
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                          selected
                            ? 'border-[#7567ee] dark:border-[#29ff94]'
                            : 'border-input'
                        }`}
                      >
                        {selected && (
                          <span className="h-3 w-3 rounded-full bg-[#7567ee] dark:bg-[#29ff94]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                No enrolled batches match your search.
              </div>
            )}
          </section>
        </div>

        <div className="shrink-0 border-t bg-background p-4">
          <button
            type="button"
            onClick={() => {
              const found = batches.find((b) => b.batchId === chosenId);
              if (found) onSelect(found);
              onClose();
            }}
            disabled={!chosenId}
            className="h-11 w-full rounded-md bg-foreground text-sm font-semibold text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue
          </button>
        </div>
      </aside>
    </div>
  );
}

export function StudyHomePage() {
  const router = useRouter();
  const [batches, setBatches] = useState<StoredBatch[]>([]);
  const [selectedBatch, setSelectedBatchState] = useState<StoredBatch | null>(
    null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [initLoading, setInitLoading] = useState(true);
  const [classes, setClasses] = useState<Array<Record<string, any>>>([]);
  const [notes, setNotes] = useState<NormalizedNote[]>([]);
  const [teachers, setTeachers] = useState<
    Record<string, { name: string; imageUrl: string }>
  >({});
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState('');

  useEffect(() => {
    const updateFromStorage = () => {
      const enrolled = getEnrolledBatches();
      setBatches(enrolled);
      const saved = getSelectedBatch();
      const matched = saved
        ? enrolled.find((b) => b.batchId === saved.batchId) || null
        : null;
      setSelectedBatchState(matched || enrolled[0] || null);
      setInitLoading(false);
    };

    updateFromStorage();
    syncEnrolledBatches().catch(() => {});

    window.addEventListener('batchesUpdated', updateFromStorage);
    window.addEventListener('storage', updateFromStorage);
    return () => {
      window.removeEventListener('batchesUpdated', updateFromStorage);
      window.removeEventListener('storage', updateFromStorage);
    };
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const handleSelectBatch = useCallback((b: StoredBatch) => {
    setSelectedBatchState(b);
  }, []);

  useEffect(() => {
    if (!selectedBatch?.batchId) {
      setClasses([]);
      setNotes([]);
      setTeachers({});
      return;
    }
    saveSelectedBatch(selectedBatch);

    let cancelled = false;
    (async () => {
      setScheduleLoading(true);
      setScheduleError('');
      try {
        const res = await fetchTodaysSchedule(selectedBatch.batchId);
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.data)
            ? res.data.data
            : [];
        if (cancelled) return;

        setNotes(extractNotesFromSchedules(list));
        setClasses(
          list
            .filter(isVideoSchedule)
            .sort(
              (a: any, b: any) =>
                new Date(a?.startTime || a?.date || 0).getTime() -
                new Date(b?.startTime || b?.date || 0).getTime(),
            ),
        );

        const teacherIds = Array.from(
          new Set<string>(
            list
              .map((s: any) => extractId(toArr(s?.teachers)[0]))
              .filter(Boolean),
          ),
        );

        if (teacherIds.length) {
          const tRes = await fetchTeacherDetails(teacherIds);
          const map: Record<string, { name: string; imageUrl: string }> = {};
          toArr(tRes?.data).forEach((t: any) => {
            const id = extractId(t);
            if (!id) return;
            map[id] = {
              name: String(t?.name || ''),
              imageUrl: t?.imageId
                ? `${t.imageId.baseUrl || ''}${t.imageId.key || ''}`
                : String(t?.photoUrl || t?.PhotoUrl || ''),
            };
          });
          if (!cancelled) setTeachers(map);
        }
      } catch (err: any) {
        if (!cancelled) {
          setScheduleError(err?.message || "Unable to load today's schedule.");
        }
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedBatch]);

  const upcomingClasses = useMemo(() => classes.slice(0, 4), [classes]);
  const allClassesPath = selectedBatch
    ? `/study/batches/${selectedBatch.batchId}`
    : '/study/batches';
  const weeklyPath = selectedBatch
    ? `/weekly-schedule?${new URLSearchParams({
        batch_id: selectedBatch.batchId,
        current_day: getTodayIST(),
      }).toString()}`
    : '';

  const openWeeklySchedule = () => {
    if (!weeklyPath) {
      toast.error('Select a batch first.');
      return;
    }
    router.push(weeklyPath);
  };

  const openScheduleClass = (item: Record<string, any>) => {
    const st = getScheduleStatus(item);
    if (st.isCancelled) {
      toast.error('This class was cancelled.');
      return;
    }
    if (st.isUpcoming) {
      toast.error(
        `Class will be live after ${formatCountdown(item?.startTime)}`,
      );
      return;
    }
    const batchId = String(item?.batchId || selectedBatch?.batchId || '');
    const childId = String(item?._id || '');
    if (!batchId || !childId) {
      toast.error('This class is missing its video details.');
      return;
    }
    const subj = item?.subject || item?.subjectId;
    const subjectSlug = String(
      item?.subject?.slug ||
        item?.subjectId?.slug ||
        (typeof subj === 'string' ? subj : subj?._id || ''),
    );
    const params = new URLSearchParams({
      batchId,
      SubjectId: subjectSlug,
      ChildId: childId,
      Type: String(item?.urlType || item?.scheduleType || 'penpencilvdo'),
    });
    if (st.isLive) {
      router.push(`/live?${params.toString()}`);
      return;
    }
    params.set(
      'VideoUrl',
      String(item?.videoDetails?.videoUrl || item?.url || ''),
    );
    params.set('isLocked', String(Boolean(item?.isLocked)));
    params.set('topicId', String(item?.slug || ''));
    router.push(`/watch?${params.toString()}`);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-muted/20 pb-12">
      <div className="container mx-auto w-full max-w-[1180px] space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7">
        <section className="relative isolate overflow-hidden rounded-xl border border-white/10 bg-[#20262c] bg-[url(/assets/img/descriptionHeader.svg)] bg-cover bg-center px-5 py-6 text-white shadow-[0_14px_42px_rgba(15,23,42,0.18)] sm:px-8 sm:py-7">
          <div className="relative flex min-h-[72px] items-center justify-between gap-5">
            <div className="min-w-0">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
                Your batch
              </p>
              {initLoading ? (
                <div className="h-9 w-64 animate-pulse rounded-lg bg-white/10" />
              ) : selectedBatch ? (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="group flex max-w-full items-center gap-2 text-left text-xl font-bold sm:text-2xl"
                >
                  <span className="max-w-[235px] truncate sm:max-w-[560px]">
                    {selectedBatch.name}
                  </span>
                  <ChevronDown className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => router.push('/study/batches')}
                  className="text-xl font-bold hover:underline sm:text-2xl"
                >
                  Explore a batch
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open batch selector"
              className="hidden h-10 w-10 place-items-center rounded-full text-white/85 hover:bg-white/10 sm:grid"
            >
              <EllipsisVertical className="h-6 w-6" />
            </button>
          </div>
        </section>

        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#7567ee]">
              Start learning
            </p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">
              Batch Offerings
            </h1>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              title="Subjects, chapters and lectures"
              onClick={() => router.push(allClassesPath)}
              disabled={initLoading}
              className="group flex min-h-[76px] w-full items-center gap-3 rounded-xl bg-background px-4 py-3 text-left shadow-[0_6px_18px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.02] transition hover:shadow-md active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center p-0.5">
                <img
                  src={BATCH_ICONS.allClasses}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium sm:text-base">
                  All Classes
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/45" />
            </button>

            <button
              type="button"
              title="See classes and notes by day"
              onClick={openWeeklySchedule}
              disabled={!selectedBatch}
              className="group flex min-h-[76px] w-full items-center gap-3 rounded-xl bg-background px-4 py-3 text-left shadow-[0_6px_18px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.02] transition hover:shadow-md active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center p-0.5">
                <WeeklyCalendarSvg />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium sm:text-base">
                  Weekly Schedule
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/45" />
            </button>
          </div>
        </section>

        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-2">
            <h2 className="text-xl font-bold sm:text-2xl">Upcoming Events</h2>
            {!scheduleLoading && upcomingClasses.length > 0 && (
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#7567ee]/10 px-1.5 text-xs font-bold text-[#7567ee]">
                {upcomingClasses.length}
              </span>
            )}
          </div>

          {scheduleLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex min-h-[104px] items-center gap-3 rounded-2xl border border-border/70 bg-background p-3 shadow-sm"
                >
                  <div className="skeleton-shimmer h-[72px] w-[72px] shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="skeleton-shimmer h-3 w-28 rounded" />
                    <div className="skeleton-shimmer h-4 w-2/3 rounded" />
                    <div className="skeleton-shimmer h-3 w-5/6 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : scheduleError ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
              {scheduleError}
            </div>
          ) : upcomingClasses.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2">
              {upcomingClasses.map((item, idx) => {
                const st = getScheduleStatus(item);
                const tId = extractId(toArr(item?.teachers)[0]);
                const teacher = teachers[tId];
                const rawTeacher = toArr(item?.teachers)[0];
                const tImage =
                  teacher?.imageUrl ||
                  (rawTeacher && typeof rawTeacher === 'object'
                    ? rawTeacher?.imageId
                      ? `${rawTeacher.imageId.baseUrl || ''}${rawTeacher.imageId.key || ''}`
                      : String(
                          rawTeacher?.imageUrl ||
                            rawTeacher?.photoUrl ||
                            rawTeacher?.PhotoUrl ||
                            rawTeacher?.image ||
                            '',
                        )
                    : '') ||
                  String(item?.videoDetails?.image || '') ||
                  TEACHER_PLACEHOLDER;

                const subjectName = String(
                  item?.subject?.name ||
                    item?.subjectId?.name ||
                    item?.subjectName ||
                    'Class',
                );
                const timeLabel = item?.startTime
                  ? new Date(item.startTime).toLocaleTimeString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : 'Time not set';

                return (
                  <button
                    key={String(item?._id || item?.startTime || idx)}
                    type="button"
                    onClick={() => openScheduleClass(item)}
                    disabled={st.isCancelled}
                    className="group relative flex min-h-[104px] w-full items-center gap-3 overflow-hidden rounded-2xl border border-border/70 bg-background p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#7567ee]/50 hover:shadow-md disabled:opacity-65"
                  >
                    <span className="relative h-[72px] w-[72px] shrink-0 rounded-xl bg-[#dff8e8]">
                      <img
                        src={tImage}
                        alt={teacher?.name || 'Class teacher'}
                        className="h-full w-full rounded-xl object-cover object-top"
                        onError={(e) => {
                          e.currentTarget.src = TEACHER_PLACEHOLDER;
                        }}
                      />
                      {!st.isCancelled && (
                        <img
                          src="https://static.pw.live/study-mf/assets/svg/play-circle-1782192765.svg"
                          alt=""
                          className="absolute -right-1 -bottom-1 h-6 w-6 drop-shadow-sm"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          {timeLabel}
                        </span>
                        {st.isLive && (
                          <span className="rounded-full bg-red-500/10 px-2 py-0.5 font-semibold uppercase text-red-500">
                            Live
                          </span>
                        )}
                        {st.isUpcoming && (
                          <span className="rounded-full bg-sky-500/10 px-2 py-0.5 font-semibold uppercase text-sky-500">
                            Upcoming
                          </span>
                        )}
                        {st.isEnded && (
                          <span className="rounded-full bg-muted px-2 py-0.5 font-semibold uppercase text-muted-foreground">
                            Recorded
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 block truncate text-sm font-bold">
                        Lecture • {subjectName}
                      </span>
                      <span className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground sm:text-sm">
                        {String(item?.topic || item?.videoDetails?.name || 'Class')}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed bg-muted/20 p-9 text-center">
              <CalendarDays className="mx-auto h-6 w-6 text-[#7567ee]" />
              <p className="mt-3 font-semibold">No classes scheduled today</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Open the weekly schedule to check another day.
              </p>
            </div>
          )}

          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={openWeeklySchedule}
              disabled={!selectedBatch}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#7567ee] px-7 py-2.5 text-sm font-semibold text-[#7567ee] transition hover:bg-[#7567ee] hover:text-white disabled:opacity-50"
            >
              View Full Schedule
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {(scheduleLoading || notes.length > 0) && (
          <section className="min-w-0 overflow-hidden rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
            <div className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#7567ee]">
                Shared today
              </p>
              <h2 className="mt-1 text-xl font-bold sm:text-2xl">
                Today's Notes
              </h2>
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {scheduleLoading
                ? Array.from({ length: 3 }).map((_, idx) => (
                    <NoteCardSkeleton key={idx} />
                  ))
                : notes.map((note) => <NoteCard key={note.id} note={note} />)}
            </div>
          </section>
        )}

        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#7567ee]">
              Quick access
            </p>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">
              My Study Zone
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => router.push('/study/mybatches')}
              className="group relative min-h-[142px] overflow-hidden rounded-2xl border border-border/70 bg-background p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#7567ee]/50 hover:shadow-md"
            >
              <span className="mb-4 flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#f2f0ff] p-1.5">
                  <img
                    src={BATCH_ICONS.myBatches}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-muted/70">
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </span>
              </span>
              <span className="block text-base font-bold">My Batches</span>
              <span className="mt-1.5 block line-clamp-2 text-sm leading-5 text-muted-foreground">
                View all the batches you are enrolled in
              </span>
            </button>

            <button
              type="button"
              onClick={() => router.push('/study/batches')}
              className="group relative min-h-[142px] overflow-hidden rounded-2xl border border-border/70 bg-background p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#7567ee]/50 hover:shadow-md"
            >
              <span className="mb-4 flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#f2f0ff] p-1.5">
                  <img
                    src={BATCH_ICONS.allClasses}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-muted/70">
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </span>
              </span>
              <span className="block text-base font-bold">Explore Batches</span>
              <span className="mt-1.5 block line-clamp-2 text-sm leading-5 text-muted-foreground">
                Browse classes and discover more batches
              </span>
            </button>

            <button
              type="button"
              onClick={openWeeklySchedule}
              disabled={!selectedBatch}
              className="group relative min-h-[142px] overflow-hidden rounded-2xl border border-border/70 bg-background p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#7567ee]/50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="mb-4 flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#f2f0ff] p-1.5">
                  <WeeklyCalendarSvg />
                </span>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-muted/70">
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </span>
              </span>
              <span className="block text-base font-bold">Weekly Schedule</span>
              <span className="mt-1.5 block line-clamp-2 text-sm leading-5 text-muted-foreground">
                Plan your week with classes, notes and tests
              </span>
            </button>
          </div>
        </section>
      </div>

      <BatchSelectorDrawer
        open={drawerOpen}
        batches={batches}
        selectedBatch={selectedBatch}
        onClose={closeDrawer}
        onSelect={handleSelectBatch}
      />
    </div>
  );
}
