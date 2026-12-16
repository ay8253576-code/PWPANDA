import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  CalendarCheck2,
  GraduationCap,
  PinOff,
  UserCheck,
} from 'lucide-react';
import { useRouter } from '../lib/router';
import { enrollBatchApi, unenrollBatchApi } from '../lib/api';
import {
  getEnrolledBatches,
  getSelectedBatch,
  setEnrolledBatches,
  setSelectedBatch,
} from '../lib/storage';
import { toast } from './Toaster';

export interface BatchCardProps {
  id?: string;
  title?: string;
  type?: string;
  image?: string;
  startDate?: string;
  endDate?: string;
  price?: string;
  forText?: string;
  isPlaceholder?: boolean;
  priority?: boolean;
}

export function BatchCard({
  id = '',
  title = '',
  type = '',
  image,
  startDate = '',
  endDate = '',
  price = '',
  forText = '',
  isPlaceholder = false,
}: BatchCardProps) {
  const router = useRouter();
  const [enrolled, setEnrolled] = useState(false);
  const [busy, setBusy] = useState(false);

  const resolvedImage = image || '/assets/img/video-placeholder.svg';

  useEffect(() => {
    const sync = () => {
      setEnrolled(getEnrolledBatches().some((b) => b.batchId === id));
    };
    sync();
    window.addEventListener('batchesUpdated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('batchesUpdated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [id]);

  if (isPlaceholder) {
    return (
      <article
        aria-hidden="true"
        className="overflow-hidden rounded-xl border bg-background p-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="skeleton-shimmer h-5 w-3/5 rounded" />
          <div className="skeleton-shimmer h-6 w-12 rounded" />
        </div>
        <div className="skeleton-shimmer mt-4 aspect-video w-full rounded-lg" />
        <div className="mt-4 space-y-3">
          <div className="skeleton-shimmer h-4 w-2/5 rounded" />
          <div className="skeleton-shimmer h-4 w-4/5 rounded" />
          <div className="flex items-center justify-between gap-3">
            <div className="skeleton-shimmer h-5 w-20 rounded" />
            <div className="skeleton-shimmer h-5 w-28 rounded" />
          </div>
          <div className="flex gap-2 pt-1">
            <div className="skeleton-shimmer h-10 flex-1 rounded-md" />
            <div className="skeleton-shimmer h-10 flex-1 rounded-md" />
          </div>
        </div>
      </article>
    );
  }

  const handleEnroll = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      try {
        const res = await enrollBatchApi(id, title || 'Enrolled Batch');
        if (Array.isArray(res?.enrolledBatches) && res.enrolledBatches.length > 0) {
          const parsedPrice = Number(price);
          const merged = res.enrolledBatches.map((item: any) => {
            const bid = String(item?.batchId || item?._id || item?.id || '');
            if (bid === id) {
              return {
                ...item,
                batchId: id,
                name: title,
                batchName: title,
                batchImage: resolvedImage,
                language: type,
                startDate,
                endDate,
                batchPrice: Number.isFinite(parsedPrice) ? parsedPrice : 0,
                byName: forText,
              };
            }
            return item;
          });
          setEnrolledBatches(merged);
          setEnrolled(true);
          if (res.alreadyEnrolled) {
            toast("You're already enrolled in this batch.");
          } else {
            toast.success(`You've successfully enrolled in "${title}".`);
          }
          return;
        }
      } catch {
        // Fallback to localStorage enrollment persistence when upstream enroll endpoint returns non-JSON or is guest
      }

      const current = getEnrolledBatches();
      if (current.some((b) => b.batchId === id)) {
        toast("You're already enrolled in this batch.");
        setEnrolled(true);
        return;
      }
      const numPrice = Number(price);
      current.push({
        batchId: id,
        name: title,
        batchName: title,
        batchImage: resolvedImage,
        language: type,
        startDate,
        endDate,
        batchPrice: Number.isFinite(numPrice) ? numPrice : 0,
        byName: forText,
      });
      setEnrolledBatches(current);
      setEnrolled(true);
      toast.success(`You've successfully enrolled in "${title}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleUnenroll = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      try {
        await unenrollBatchApi(id, title || 'Batch');
      } catch {
        // Ignore upstream error and remove locally too
      }
      const next = getEnrolledBatches().filter((b) => b.batchId !== id);
      setEnrolledBatches(next);
      const selected = getSelectedBatch();
      if (selected?.batchId === id) {
        setSelectedBatch(null);
      }
      setEnrolled(false);
      toast.success(`You have been unenrolled from "${title}".`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border rounded-xl overflow-hidden hover:shadow-lg dark:border-gray-700 transition-shadow bg-white dark:bg-gray-900 flex flex-wrap">
      <div className="p-4 pb-0 gap-1 space-y-3 relative flex items-center justify-between w-full">
        <h1 className="line-clamp-2 text-lg font-bold">{title}</h1>
        <div className="items-center !m-0">
          <span className="bg-yellow-400 text-xs px-2 py-1 rounded font-medium text-slate-900">
            New
          </span>
        </div>
      </div>

      <div className="w-full p-4 flex flex-wrap justify-between">
        <div className="w-full rounded-lg overflow-hidden relative">
          <img
            src={resolvedImage}
            alt={title}
            width={400}
            height={200}
            className="w-full object-contain"
            onError={(e) => {
              e.currentTarget.src = '/assets/img/video-placeholder.svg';
            }}
          />
          <div className="absolute bottom-2 left-2 z-10">
            <span className="rounded-md bg-pink-500/70 dark:text-white dark:bg-green-500/80 px-2 py-1 text-xs font-medium text-white ring-1 ring-pink-700/10 ring-inset">
              {type || 'Hinglish'}
            </span>
          </div>
        </div>

        <div className="pt-3 space-y-3 w-full">
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <UserCheck className="w-4 h-4 shrink-0" />
            <span className="text-xs font-semibold text-foreground">{forText}</span>
          </div>

          <div className="flex items-center gap-1 text-muted-foreground text-xs">
            <CalendarCheck2 className="w-4 h-4 shrink-0" />
            Starts on{' '}
            <span className="text-xs font-semibold text-foreground">{startDate}</span>
            | Ends on{' '}
            <span className="text-xs font-semibold text-foreground">{endDate}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-base sm:text-lg font-bold text-green-600 dark:text-green-400">
                ₹ FREE
              </span>
              {price && (
                <span className="text-xs text-muted-foreground line-through ml-2">
                  ₹{price}
                </span>
              )}
            </div>
            <span className="text-xs bg-green-50 dark:bg-green-500 text-green-600 dark:text-white px-2 py-1 rounded">
              100% Free For Students
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => router.push(`/study/batches/${id}`)}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 flex-1 min-w-[120px] transition-colors"
            >
              <GraduationCap className="w-4 h-4 mr-2" />
              Study
            </button>

            {enrolled ? (
              <button
                type="button"
                onClick={handleUnenroll}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs sm:text-sm font-medium bg-red-600 hover:bg-red-700 text-destructive-foreground h-10 px-4 py-2 flex-1 min-w-[120px] transition-colors disabled:opacity-50"
              >
                <PinOff className="ml-1 w-4 h-4" />{' '}
                {busy ? 'Please wait...' : 'Unenroll'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnroll}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs sm:text-sm font-medium bg-green-400 text-white hover:bg-green-600 dark:hover:text-white h-10 px-4 py-2 flex-1 min-w-[120px] transition-colors disabled:opacity-50"
              >
                {busy ? 'Enrolling...' : 'Enroll Now'}{' '}
                <BookmarkPlus className="ml-1 w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
