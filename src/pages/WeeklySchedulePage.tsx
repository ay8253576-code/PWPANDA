import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  NotebookPen,
  X,
} from 'lucide-react';
import { NoteCard } from '../components/NoteCard';
import { toast } from '../components/Toaster';
import {
  fetchBatchInfo,
  fetchPdfUrl,
  fetchScheduleDetails,
  fetchTeacherDetails,
  fetchWeeklySchedules,
} from '../lib/api';
import { useRouter, useSearchParams } from '../lib/router';
import {
  extractNotesFromSchedules,
  formatCountdown,
  getScheduleStatus,
  type NormalizedNote,
} from '../lib/schedule';

const TEACHER_PLACEHOLDER = '/assets/img/teacher-placeholder.png';
const DPP_ICON_URL =
  'https://static.pw.live/study-mf/assets/svg/dpp-android-1764086906.svg';

const toArr = <T,>(v: T | T[] | null | undefined): T[] =>
  Array.isArray(v) ? v : v ? [v] : [];

function extractId(v: any): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') return extractId(v._id || v.id);
  return '';
}

function unwrapScheduleItem(item: any): Record<string, any> | null {
  if (!item) return null;
  return item?.notesDetails || item?.videoDetails || item?.bulkScheduleDetails || item;
}

function getTodayIST(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const val = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${val('year')}-${val('month')}-${val('day')}`;
}

function isValidDayStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parseDayStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function formatDayStr(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDurationMinutes(mins: number): string {
  const total = Math.max(1, Math.round(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

function formatVideoDuration(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return formatDurationMinutes(raw / 60);
  }
  const s = String(raw || '');
  if (/^\d+:\d{2}:\d{2}$/.test(s)) {
    const [h, m, sec] = s.split(':').map(Number);
    return formatDurationMinutes((h * 3600 + m * 60 + sec) / 60);
  }
  if (/^\d{1,2}:\d{2}$/.test(s)) {
    const [m, sec] = s.split(':').map(Number);
    return formatDurationMinutes((m * 60 + sec) / 60);
  }
  return s;
}

function PlayCircleIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M10 1.875C14.4873 1.875 18.125 5.51269 18.125 10C18.125 14.4873 14.4873 18.125 10 18.125C5.51269 18.125 1.875 14.4873 1.875 10C1.875 5.51269 5.51269 1.875 10 1.875ZM8.89258 6.58691C8.26773 6.23987 7.50002 6.69148 7.5 7.40625V12.5938C7.50011 13.3083 8.26783 13.7608 8.89258 13.4141L13.5615 10.8193C14.2044 10.4622 14.2044 9.53788 13.5615 9.18066L8.89258 6.58691Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MobileWeekStrip({
  selectedDate,
  onSelect,
}: {
  selectedDate: string;
  onSelect: (d: string) => void;
}) {
  const parsed = useMemo(() => parseDayStr(selectedDate), [selectedDate]);
  const [expanded, setExpanded] = useState(false);
  const [cursor, setCursor] = useState(
    () => new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12),
  );
  useEffect(() => {
    setCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12));
  }, [parsed]);

  const weekDays = useMemo(() => {
    const base = new Date(parsed);
    const monOffset = (base.getDay() + 6) % 7;
    base.setDate(base.getDate() - monOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, [parsed]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOffset = (new Date(year, month, 1, 12).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
  const cells = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const today = getTodayIST();

  return (
    <section className="mb-4 rounded-xl border bg-background px-3 py-4 shadow-sm lg:hidden">
      <div className="mb-4 flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-sm font-semibold"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse calendar' : 'Expand calendar'}
        >
          {cursor.toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
          })}
          <ChevronDown
            className={`h-4 w-4 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelect(today)}
            className="rounded-md bg-[#7567ee]/10 px-5 py-1.5 text-xs font-medium text-[#6655e8]"
          >
            Today
          </button>
          {expanded && (
            <>
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month - 1, 1, 12))}
                className="rounded-md p-1.5 hover:bg-muted"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month + 1, 1, 12))}
                className="rounded-md p-1.5 hover:bg-muted"
                aria-label="Next month"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {expanded ? (
        <div className="grid grid-cols-7 gap-y-2 text-center text-xs">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <span key={`${d}-${i}`} className="py-1 text-muted-foreground">
              {d}
            </span>
          ))}
          {cells.map((day, idx) => {
            if (!day) return <span key={`empty-${idx}`} />;
            const ds = formatDayStr(new Date(year, month, day, 12));
            const isSel = ds === selectedDate;
            const isToday = ds === today;
            return (
              <button
                key={ds}
                type="button"
                onClick={() => onSelect(ds)}
                className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full transition ${
                  isSel
                    ? 'bg-[#7567ee] text-white shadow-sm'
                    : isToday
                      ? 'border border-foreground text-foreground'
                      : 'hover:bg-muted'
                }`}
                aria-current={isSel ? 'date' : undefined}
              >
                {day}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-7 text-center text-[11px]">
          {weekDays.map((d) => {
            const ds = formatDayStr(d);
            const isSel = ds === selectedDate;
            const isToday = ds === today;
            return (
              <button
                key={ds}
                type="button"
                onClick={() => onSelect(ds)}
                className={`mx-auto flex min-h-[54px] w-10 flex-col items-center justify-center gap-1 rounded-xl transition ${
                  isSel
                    ? 'bg-[#3f4148] text-white shadow-sm'
                    : isToday
                      ? 'text-[#7567ee]'
                      : 'text-muted-foreground hover:bg-muted'
                }`}
                aria-current={isSel ? 'date' : undefined}
              >
                <span className="text-[10px]">
                  {d.toLocaleDateString('en-IN', { weekday: 'short' })}
                </span>
                <span className="font-medium">{d.getDate()}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function DesktopMonthCalendar({
  selectedDate,
  onSelect,
}: {
  selectedDate: string;
  onSelect: (d: string) => void;
}) {
  const parsed = parseDayStr(selectedDate);
  const [cursor, setCursor] = useState(
    () => new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12),
  );
  useEffect(() => {
    setCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1, 12));
  }, [selectedDate]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOffset = (new Date(year, month, 1, 12).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
  const cells = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const today = getTodayIST();

  return (
    <aside className="sticky top-5 hidden rounded-xl border bg-background p-4 shadow-sm lg:block">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">
          {cursor.toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
          })}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelect(today)}
            className="mr-2 rounded-md bg-[#7567ee]/10 px-3 py-1.5 text-xs font-medium text-[#7567ee] hover:bg-[#7567ee]/15"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1, 12))}
            className="rounded-md p-1.5 hover:bg-muted"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1, 12))}
            className="rounded-md p-1.5 hover:bg-muted"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-2 text-center text-xs">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={`${d}-${i}`} className="py-1 text-muted-foreground">
            {d}
          </span>
        ))}
        {cells.map((day, idx) => {
          if (!day) return <span key={`empty-${idx}`} />;
          const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const isSel = ds === selectedDate;
          const isToday = ds === today;
          return (
            <button
              key={ds}
              type="button"
              onClick={() => onSelect(ds)}
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full transition ${
                isSel
                  ? 'bg-[#7567ee] text-white shadow-sm'
                  : isToday
                    ? 'border border-[#7567ee] text-foreground hover:bg-muted'
                    : 'hover:bg-muted'
              }`}
              aria-current={isSel ? 'date' : undefined}
            >
              {day}
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function SubjectFilterDrawer({
  subjects,
  open,
  value,
  loading,
  onClose,
  onApply,
}: {
  subjects: Array<{ id: string; name: string }>;
  open: boolean;
  value: string[];
  loading: boolean;
  onClose: () => void;
  onApply: (v: string[]) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const toggle = (id: string) =>
    setDraft((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  return (
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        aria-label="Close subject filters"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/65"
      />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative ml-auto flex h-full w-full flex-col overflow-hidden bg-background shadow-2xl sm:max-w-[390px]"
      >
        <header className="flex h-[60px] shrink-0 items-center justify-between border-b px-5">
          <h2 className="text-base font-semibold">Refine Batches</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close subject filters"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <nav className="w-[70px] shrink-0 border-r bg-muted/50 pt-6 sm:w-[84px]">
            <div className="border-l-2 border-[#5b4ae5] bg-background px-2 py-3 text-center text-xs font-medium sm:px-3 sm:text-sm">
              Subject
            </div>
          </nav>

          <div className="min-w-0 flex-1 overflow-y-auto px-5 pt-5 pb-4">
            {loading ? (
              <div className="space-y-1">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between border-b py-3"
                  >
                    <div className="skeleton-shimmer h-4 w-3/5 rounded" />
                    <div className="skeleton-shimmer h-4 w-4 rounded" />
                  </div>
                ))}
              </div>
            ) : subjects.length ? (
              subjects.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center justify-between gap-4 border-b py-3 text-sm text-muted-foreground transition hover:text-foreground"
                >
                  <span className="min-w-0 break-words">{s.name}</span>
                  <input
                    type="checkbox"
                    checked={draft.includes(s.id)}
                    onChange={() => toggle(s.id)}
                    className="h-4 w-4 shrink-0 accent-[#5b4ae5]"
                  />
                </label>
              ))
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No subjects available.
              </p>
            )}
          </div>
        </div>

        <footer className="grid shrink-0 grid-cols-[1fr_1.7fr] gap-3 border-t bg-background p-4 shadow-[0_-8px_20px_rgba(0,0,0,0.05)]">
          <button
            type="button"
            onClick={() => setDraft([])}
            className="h-11 rounded-md border border-[#5b4ae5] text-sm font-semibold text-[#5b4ae5] transition hover:bg-[#5b4ae5]/5"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="h-11 rounded-md bg-[#5b4ae5] text-sm font-semibold text-white transition hover:bg-[#4e3ed1]"
          >
            Apply
          </button>
        </footer>
      </aside>
    </div>
  );
}

function WeeklyScheduleSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading weekly schedule">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx}>
          <div className="skeleton-shimmer mb-2 h-3 w-20 rounded" />
          <article className="rounded-2xl border border-t-[6px] border-t-muted bg-background p-3">
            <div className="flex gap-3">
              <div className="skeleton-shimmer h-[72px] w-[72px] shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="skeleton-shimmer h-3 w-32 rounded" />
                <div className="skeleton-shimmer h-4 w-4/5 rounded" />
                <div className="skeleton-shimmer h-3 w-16 rounded" />
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 pl-0 sm:max-w-md sm:pl-[84px]">
              <div className="skeleton-shimmer h-9 rounded-md" />
              <div className="skeleton-shimmer h-9 rounded-md" />
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}

function WeeklyScheduleCard({
  schedule,
  teacher,
  onWatch,
  onAttachments,
  onDpp,
}: {
  schedule: Record<string, any>;
  teacher?: { name: string; imageUrl: string };
  onWatch: () => void;
  onAttachments: () => void;
  onDpp: (ex: Record<string, any>) => void;
}) {
  const { isCancelled, isLive, isUpcoming } = getScheduleStatus(schedule);
  const rawImg = schedule?.videoDetails?.image || schedule?.teacherImage;
  const teacherImg = teacher?.imageUrl || rawImg || TEACHER_PLACEHOLDER;
  const title =
    schedule?.topic || schedule?.videoDetails?.name || 'Scheduled class';
  const durationLabel = formatVideoDuration(schedule?.videoDetails?.duration);
  const exercises = toArr(schedule?.exerciseIds).filter(
    (e) => e && typeof e === 'object',
  );
  const hasAttachments =
    toArr(schedule?.homeworkIds).length > 0 ||
    exercises.length > 0 ||
    Boolean(schedule?.dppScheduleId || schedule?.hasAttachment);

  return (
    <article
      className={`overflow-hidden rounded-2xl border border-t-[6px] bg-background shadow-sm transition hover:shadow-md ${
        isCancelled
          ? 'border-t-red-200 opacity-70'
          : isLive
            ? 'border-t-red-500'
            : 'border-t-muted'
      }`}
    >
      <div className="p-3 sm:p-4">
        <div className="flex items-start gap-3">
          <div className="relative h-[72px] w-[72px] shrink-0">
            <div className="h-full w-full overflow-hidden rounded-lg bg-pink-100">
              <img
                src={teacherImg}
                alt={teacher?.name || 'Teacher'}
                className="h-full w-full object-contain object-bottom"
                onError={(e) => {
                  e.currentTarget.src = TEACHER_PLACEHOLDER;
                }}
              />
            </div>
            {!isCancelled && (
              <PlayCircleIcon className="absolute -bottom-1 -right-1 z-10 h-7 w-7 text-red-500 drop-shadow-sm" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Lecture</span>
              <span>•</span>
              <span className="truncate">
                {schedule?.subjectId?.name || 'Subject'}
              </span>
              {isUpcoming && (
                <span className="ml-auto rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">
                  UPCOMING
                </span>
              )}
              {isLive && (
                <span className="ml-auto flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                  LIVE
                </span>
              )}
              {isCancelled && (
                <span className="ml-auto rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-600">
                  Cancelled
                </span>
              )}
            </div>

            <h3
              className="line-clamp-2 text-sm font-semibold leading-5 sm:text-base"
              title={title}
            >
              {title}
            </h3>

            {durationLabel && (
              <p className="mt-1 text-xs text-muted-foreground">
                {durationLabel}
              </p>
            )}
          </div>
        </div>

        {!isCancelled && (
          <div
            className={`mt-3 grid gap-2 sm:max-w-md sm:pl-[84px] ${
              hasAttachments && !isUpcoming ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <button
              type="button"
              onClick={onWatch}
              className="flex items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
            >
              <PlayCircleIcon className="h-5 w-5" />
              {isLive ? 'Join Live' : 'Watch'}
            </button>
            {hasAttachments && !isUpcoming && (
              <button
                type="button"
                onClick={onAttachments}
                className="rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-muted/70"
              >
                Notes & more
              </button>
            )}
          </div>
        )}
      </div>

      {!isCancelled && !isUpcoming && !isLive && exercises.length > 0 && (
        <button
          type="button"
          onClick={() => onDpp(exercises[0])}
          className="flex w-full items-center justify-between gap-3 border-t px-4 py-3 text-left text-xs transition hover:bg-muted/50"
        >
          <span className="flex min-w-0 items-center gap-2 font-medium text-amber-700">
            <NotebookPen className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {exercises[0]?.title || exercises[0]?.name || 'Lecture DPP'}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 font-medium">
            Attempt DPP
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>
      )}
    </article>
  );
}

interface PdfAttachmentItem {
  id: string;
  title: string;
  attachment: any;
  schedule: Record<string, any>;
}

export function WeeklySchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const batchId = searchParams.get('batch_id') || '';
  const queryDay = searchParams.get('current_day') || '';
  const initialDay = isValidDayStr(queryDay) ? queryDay : getTodayIST();

  const [selectedDate, setSelectedDate] = useState(initialDay);
  const [rawSchedules, setRawSchedules] = useState<Array<Record<string, any>>>(
    [],
  );
  const [teachers, setTeachers] = useState<
    Record<string, { name: string; imageUrl: string }>
  >({});
  const [batchSubjects, setBatchSubjects] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalItem, setModalItem] = useState<Record<string, any> | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (isValidDayStr(queryDay) && queryDay !== selectedDate) {
      setSelectedDate(queryDay);
    }
  }, [queryDay, selectedDate]);

  useEffect(() => {
    setSelectedSubjectIds([]);
    setFilterOpen(false);
    if (!batchId) {
      setBatchSubjects([]);
      setSubjectsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setSubjectsLoading(true);
      try {
        const res = await fetchBatchInfo(batchId, 'details');
        const det = res?.data || res;
        const subs = Array.isArray(det?.subjects) ? det.subjects : [];
        const seen = new Set<string>();
        const out: Array<{ id: string; name: string }> = [];
        subs.forEach((s: any) => {
          const id =
            extractId(s?.batchSubjectId) ||
            extractId(s) ||
            extractId(s?.subjectId) ||
            extractId(s?.subject);
          const name = String(
            s?.subjectId?.name ||
              (typeof s?.subject === 'string'
                ? s.subject
                : s?.subject?.name) ||
              s?.subjectDetails?.name ||
              s?.name ||
              'Subject',
          ).trim();
          if (id && !seen.has(id)) {
            seen.add(id);
            out.push({ id, name });
          }
        });
        if (!cancelled) setBatchSubjects(out);
      } catch {
        if (!cancelled) setBatchSubjects([]);
      } finally {
        if (!cancelled) setSubjectsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!batchId) {
        setLoading(false);
        setError('Choose a batch from the Study page to view its schedule.');
        return;
      }
      setLoading(true);
      setError('');
      setRawSchedules([]);
      try {
        const res = await fetchWeeklySchedules({
          batchId,
          startDate: selectedDate,
          endDate: selectedDate,
          page: 1,
        });
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.data)
            ? res.data.data
            : [];
        if (cancelled) return;
        setRawSchedules(list);

        const tIds = Array.from(
          new Set<string>(
            list.flatMap((entry: any) =>
              toArr(unwrapScheduleItem(entry)?.teachers)
                .map((t: any) => (typeof t === 'string' ? t : extractId(t)))
                .filter(Boolean),
            ),
          ),
        );
        if (tIds.length > 0) {
          const tRes = await fetchTeacherDetails(tIds);
          if (cancelled) return;
          const map: Record<string, { name: string; imageUrl: string }> = {};
          toArr(tRes?.data).forEach((t: any) => {
            const id = String(t?._id || '');
            if (id) {
              map[id] = {
                name: String(t?.name || ''),
                imageUrl: t?.imageId
                  ? `${t.imageId.baseUrl || ''}${t.imageId.key || ''}`
                  : TEACHER_PLACEHOLDER,
              };
            }
          });
          setTeachers(map);
        } else {
          setTeachers({});
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load this schedule.');
          setRawSchedules([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId, selectedDate]);

  const subjectsForFilter = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    batchSubjects.forEach((s) => map.set(s.id, s));
    rawSchedules.forEach((entry) => {
      const sched = unwrapScheduleItem(entry);
      const id = extractId(sched?.batchSubjectId) || extractId(sched?.subjectId);
      const name = String(sched?.subjectId?.name || 'Subject');
      if (id && !map.has(id)) map.set(id, { id, name });
    });
    return Array.from(map.values());
  }, [batchSubjects, rawSchedules]);

  const timeGroups = useMemo(() => {
    const items: Array<{
      kind: 'note' | 'schedule';
      note?: NormalizedNote;
      schedule: Record<string, any>;
    }> = [];

    rawSchedules.forEach((entry) => {
      const sched = unwrapScheduleItem(entry);
      if (!sched) return;
      const subjId =
        extractId(sched?.batchSubjectId) || extractId(sched?.subjectId);
      if (
        selectedSubjectIds.length > 0 &&
        !selectedSubjectIds.includes(subjId)
      ) {
        return;
      }
      if (String(entry?.type || '').toUpperCase() === 'NOTES') {
        extractNotesFromSchedules([sched]).forEach((note) => {
          items.push({ kind: 'note', note, schedule: sched });
        });
      } else {
        items.push({ kind: 'schedule', schedule: sched });
      }
    });

    items.sort(
      (a, b) =>
        new Date(a.schedule?.startTime || a.schedule?.date || 0).getTime() -
        new Date(b.schedule?.startTime || b.schedule?.date || 0).getTime(),
    );

    const groups = new Map<string, typeof items>();
    items.forEach((it) => {
      const rawT = it.schedule?.startTime || it.schedule?.date;
      const timeLabel = rawT
        ? new Date(rawT).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Time not set';
      groups.set(timeLabel, [...(groups.get(timeLabel) || []), it]);
    });

    return Array.from(groups, ([time, groupItems]) => ({
      time,
      items: groupItems,
    }));
  }, [rawSchedules, selectedSubjectIds]);

  const selectDate = (ds: string) => {
    if (!isValidDayStr(ds)) return;
    setSelectedDate(ds);
    const params = new URLSearchParams({
      batch_id: batchId,
      current_day: ds,
    });
    router.replace(`/weekly-schedule?${params.toString()}`);
  };

  const openSchedule = (sched: Record<string, any>) => {
    const st = getScheduleStatus(sched);
    if (st.isCancelled) return;
    if (st.isUpcoming) {
      toast.error(
        `Class will be live after ${formatCountdown(sched.startTime)}`,
      );
      return;
    }
    const subj = sched?.subjectId || {};
    const subjSlug = String(subj?.slug || subj?._id || '');
    const childId = String(sched?._id || '');
    const urlType = String(sched?.urlType || sched?.scheduleType || '');
    const params = new URLSearchParams({
      batchId: String(sched?.batchId || batchId),
      SubjectId: subjSlug,
      ChildId: childId,
      Type: urlType,
    });
    if (st.isLive) {
      router.push(`/live?${params.toString()}`);
      return;
    }
    params.set(
      'VideoUrl',
      String(sched?.videoDetails?.videoUrl || sched?.url || ''),
    );
    params.set('isLocked', String(Boolean(sched?.isLocked)));
    params.set('topicId', String(sched?.slug || ''));
    router.push(`/watch?${params.toString()}`);
  };

  const openDpp = (sched: Record<string, any>, ex: Record<string, any>) => {
    const subj = sched?.subjectId || {};
    const dppId = String(ex?.dppId || ex?._id || '');
    if (!dppId) {
      toast('Open this chapter in your batch to attempt the attached DPP.');
      return;
    }
    const params = new URLSearchParams({
      type: 'Start',
      source: 'BATCH_DPP',
      testSource: 'BATCH_DPP',
      batchId: String(sched?.batchId || batchId),
      subjectId: String(subj?.slug || subj?._id || ''),
      mode: 'Online',
    });
    router.push(
      `/practice-v2/test/${encodeURIComponent(dppId)}/instructions?${params.toString()}`,
    );
  };

  const openAttachments = async (sched: Record<string, any>) => {
    setModalItem(sched);
    setModalLoading(true);
    setModalError('');
    try {
      const subj = sched?.subject || sched?.subjectId || {};
      const res = await fetchScheduleDetails(
        String(sched?.batchId || batchId),
        String(subj?.slug || subj?._id || subj || ''),
        String(sched?._id || ''),
      );
      const data = res?.data?.data ?? res?.data;
      const detailed = Array.isArray(data)
        ? data.find((x) => String(x?._id || '') === String(sched?._id || '')) ||
          data[0]
        : data;
      setModalItem({ ...sched, ...(detailed || {}) });
    } catch (err: any) {
      setModalError(err?.message || 'Unable to load attachments.');
    } finally {
      setModalLoading(false);
    }
  };

  const modalAttachments = useMemo(() => {
    if (!modalItem) {
      return {
        notes: [] as PdfAttachmentItem[],
        exercises: [] as Array<{
          exercise: Record<string, any>;
          schedule: Record<string, any>;
        }>,
        dppPdfs: [] as PdfAttachmentItem[],
        videos: [] as Array<Record<string, any>>,
      };
    }

    const notes: PdfAttachmentItem[] = toArr(modalItem?.homeworkIds).flatMap(
      (hw: any) =>
        toArr(hw?.attachmentIds).map((att: any) => ({
          id: `${hw?._id || 'n'}-${att?._id || att?.key || 'f'}`,
          title: String(hw?.topic || hw?.name || att?.name || 'Class Notes'),
          attachment: att,
          schedule: modalItem,
        })),
    );

    const exercises = toArr(modalItem?.exerciseIds)
      .filter((e: any) => e && typeof e === 'object')
      .map((exercise: any) => ({ exercise, schedule: modalItem }));

    const dppPdfs: PdfAttachmentItem[] = toArr(
      modalItem?.dpp?.homeworkIds || modalItem?.dppHomeworkIds,
    ).flatMap((hw: any) =>
      toArr(hw?.attachmentIds).map((att: any) => ({
        id: `${hw?._id || 'dpp'}-${att?._id || att?.key || 'f'}`,
        title: String(hw?.topic || hw?.name || att?.name || 'DPP PDF'),
        attachment: att,
        schedule: modalItem,
      })),
    );

    const videos = [
      ...toArr(modalItem?.dppVideos),
      ...toArr(modalItem?.dpp?.dppVideos),
    ].filter((x) => x && typeof x === 'object');

    return { notes, exercises, dppPdfs, videos };
  }, [modalItem]);

  const openPdfItem = async (item: PdfAttachmentItem) => {
    const att = item.attachment;
    const direct = `${att?.baseUrl || ''}${att?.key || ''}`;
    try {
      const subj = item.schedule?.subjectId || item.schedule?.subject || {};
      const res = await fetchPdfUrl(
        String(item.schedule?.batchId || batchId),
        String(subj?.slug || subj?._id || subj || ''),
        String(item.schedule?._id || item.id),
        String(att?._id || ''),
      );
      const data = res?.data?.data ?? res?.data;
      const url =
        data?.baseUrl && data?.key ? `${data.baseUrl}${data.key}` : direct;
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      else toast.error('PDF not available');
    } catch {
      if (direct) window.open(direct, '_blank', 'noopener,noreferrer');
      else toast.error('Unable to open PDF');
    }
  };

  const dateSubtitle = useMemo(() => {
    const d = parseDayStr(selectedDate);
    return d.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [selectedDate]);

  return (
    <div className="min-h-screen bg-muted/35 text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" />
            Back
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-0 py-4 sm:px-4 lg:py-5">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 rounded-none border-y bg-background p-4 shadow-sm sm:rounded-xl sm:border sm:p-6">
            <MobileWeekStrip selectedDate={selectedDate} onSelect={selectDate} />

            <div className="mb-5 hidden lg:block">
              <h1 className="text-2xl font-semibold sm:text-3xl">
                Weekly Schedule
              </h1>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                {dateSubtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className="mb-6 inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-xs font-medium outline-none transition hover:border-[#7567ee] hover:text-[#7567ee] focus-visible:ring-2 focus-visible:ring-[#7567ee]/40"
              aria-haspopup="dialog"
              aria-expanded={filterOpen}
            >
              <span>Subjects</span>
              {selectedSubjectIds.length > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#7567ee] px-1 text-[10px] font-semibold text-white">
                  {selectedSubjectIds.length}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {loading ? (
              <WeeklyScheduleSkeleton />
            ) : error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            ) : timeGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed p-10 text-center">
                <p className="font-medium">No classes scheduled</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose another date from the calendar.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {timeGroups.map((group) => (
                  <section key={group.time}>
                    <h2 className="mb-2 text-xs font-medium text-muted-foreground">
                      {group.time}
                    </h2>
                    <div className="space-y-2">
                      {group.items.map((item, idx) => {
                        if (item.kind === 'note' && item.note) {
                          return (
                            <NoteCard
                              key={`${item.note.id}-${idx}`}
                              note={item.note}
                            />
                          );
                        }
                        const sched = item.schedule;
                        const firstT = toArr(sched?.teachers)[0];
                        const tId =
                          typeof firstT === 'string'
                            ? firstT
                            : String(firstT?._id || '');
                        return (
                          <WeeklyScheduleCard
                            key={String(sched?._id || idx)}
                            schedule={sched}
                            teacher={teachers[tId]}
                            onWatch={() => openSchedule(sched)}
                            onAttachments={() => openAttachments(sched)}
                            onDpp={(ex) => openDpp(sched, ex)}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>

          <DesktopMonthCalendar
            selectedDate={selectedDate}
            onSelect={selectDate}
          />
        </div>
      </main>

      {modalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setModalItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="weekly-attachments-title"
            className="w-full max-w-md overflow-hidden rounded-xl bg-background shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b px-5 py-4">
              <h2 id="weekly-attachments-title" className="text-lg font-semibold">
                Attachments
              </h2>
              <button
                type="button"
                onClick={() => setModalItem(null)}
                className="rounded-md p-1 hover:bg-muted"
                aria-label="Close attachments"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="max-h-[75vh] space-y-6 overflow-y-auto p-5">
              {modalLoading && (
                <div className="space-y-3">
                  <div className="skeleton-shimmer h-4 w-20 rounded" />
                  <div className="skeleton-shimmer h-16 rounded-lg" />
                  <div className="skeleton-shimmer h-16 rounded-lg" />
                </div>
              )}

              {!modalLoading && modalError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                  {modalError}
                </div>
              )}

              {!modalLoading && (
                <>
                  <section>
                    <h3 className="mb-3 text-sm font-semibold">NOTES</h3>
                    <div className="space-y-2">
                      {modalAttachments.notes.length ? (
                        modalAttachments.notes.map((n) => (
                          <div
                            key={n.id}
                            className="flex items-center gap-2 rounded-lg border p-2"
                          >
                            <FileText className="h-5 w-5 shrink-0 text-sky-600" />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {n.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => openPdfItem(n)}
                              className="rounded-md p-2 hover:bg-muted"
                              aria-label={`View ${n.title}`}
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openPdfItem(n)}
                              className="rounded-md p-2 hover:bg-muted"
                              aria-label={`Download ${n.title}`}
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                          No notes attached.
                        </p>
                      )}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-3 text-sm font-semibold">DPP QUIZ</h3>
                    <div className="space-y-2">
                      {modalAttachments.exercises.length ? (
                        modalAttachments.exercises.map(({ exercise, schedule }) => (
                          <button
                            key={String(exercise?.dppId || exercise?._id)}
                            type="button"
                            onClick={() => {
                              setModalItem(null);
                              openDpp(schedule, exercise);
                            }}
                            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted/50"
                          >
                            <NotebookPen className="h-6 w-6 shrink-0 text-amber-600" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {exercise?.title ||
                                  exercise?.name ||
                                  'Lecture DPP'}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {exercise?.totalQuestions || 0} Questions •{' '}
                                {exercise?.totalMarks || 0} Marks
                              </span>
                            </span>
                            <PlayCircleIcon className="h-7 w-7 text-[#7567ee]" />
                          </button>
                        ))
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                          No DPP quiz attached.
                        </p>
                      )}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-3 text-sm font-semibold">DPP PDFs</h3>
                    <div className="space-y-2">
                      {modalAttachments.dppPdfs.length ? (
                        modalAttachments.dppPdfs.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => openPdfItem(d)}
                            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted/50"
                          >
                            <img
                              src={DPP_ICON_URL}
                              alt="DPP"
                              className="h-10 w-10 rounded-lg bg-amber-100 object-contain"
                            />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {d.title}
                            </span>
                            <Download className="h-4 w-4 shrink-0" />
                          </button>
                        ))
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                          No DPP PDF attached.
                        </p>
                      )}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-3 text-sm font-semibold">DPP VIDEOS</h3>
                    <div className="space-y-2">
                      {modalAttachments.videos.length ? (
                        modalAttachments.videos.map((v, idx) => (
                          <button
                            key={String(v?._id || idx)}
                            type="button"
                            onClick={() => {
                              setModalItem(null);
                              openSchedule(v);
                            }}
                            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted/50"
                          >
                            <img
                              src={DPP_ICON_URL}
                              alt="DPP video"
                              className="h-10 w-10 rounded-lg bg-amber-100 object-contain"
                            />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {v?.topic ||
                                v?.videoDetails?.name ||
                                'DPP Solution Video'}
                            </span>
                            <PlayCircleIcon className="h-5 w-5 shrink-0" />
                          </button>
                        ))
                      ) : (
                        <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                          No DPP video attached.
                        </p>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <SubjectFilterDrawer
        subjects={subjectsForFilter}
        open={filterOpen}
        value={selectedSubjectIds}
        loading={subjectsLoading}
        onClose={() => setFilterOpen(false)}
        onApply={setSelectedSubjectIds}
      />
    </div>
  );
}
