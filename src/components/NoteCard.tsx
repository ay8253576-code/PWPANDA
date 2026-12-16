import { useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { fetchPdfUrl } from '../lib/api';
import type { NormalizedNote } from '../lib/schedule';
import { recordStudyHistory } from '../lib/storage';
import { toast } from './Toaster';

async function resolvePdfUrl(note: NormalizedNote): Promise<string> {
  if (note.batchId && note.subjectId && note.pdfId) {
    try {
      const json = await fetchPdfUrl(
        note.batchId,
        note.subjectId,
        note.pdfId,
        note.attachmentId || undefined,
      );
      const data = json?.data?.data ?? json?.data;
      if (data?.baseUrl && data?.key) {
        return `${data.baseUrl}${data.key}`;
      }
      if (typeof data?.url === 'string' && data.url) {
        return data.url;
      }
    } catch (err) {
      if (!note.url) throw err;
    }
  }
  if (note.url) return note.url;
  throw new Error('Note is not available');
}

export function NoteCard({
  note,
  horizontal = false,
  onAttachments,
}: {
  note: NormalizedNote;
  horizontal?: boolean;
  onAttachments?: () => void;
}) {
  const [loading, setLoading] = useState(false);

  const handleView = async () => {
    setLoading(true);
    try {
      const resolvedUrl = await resolvePdfUrl(note);
      recordStudyHistory({
        type: /dpp|test paper|practice test/i.test(`${note.label} ${note.title}`)
          ? 'dpp-pdf'
          : 'note',
        contentId: note.id || note.pdfId || note.attachmentId,
        title: note.title,
        batchId: note.batchId,
        subjectId: note.subjectId,
        subject: note.subject,
        url: resolvedUrl,
        meta: { ...note, resolvedUrl, openedAt: new Date().toISOString() },
      });
      const a = document.createElement('a');
      a.href = resolvedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to open note');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    setLoading(true);
    try {
      const resolvedUrl = await resolvePdfUrl(note);
      const a = document.createElement('a');
      a.href = resolvedUrl;
      a.download = note.fileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to download note');
    } finally {
      setLoading(false);
    }
  };

  return (
    <article
      className={`min-w-0 max-w-full overflow-hidden rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md ${
        horizontal ? 'w-[290px] min-w-[290px] shrink-0' : 'w-full'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <img
          src="https://static.pw.live/study-mf/assets/svg/notes-android-1764087133.svg"
          alt="Notes"
          className="h-16 w-16 shrink-0 rounded-xl bg-sky-100 object-contain sm:h-[72px] sm:w-[72px]"
        />
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="mb-1 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs uppercase text-muted-foreground">
            <span className="min-w-0 truncate">{note.label}</span>
            {note.date && <span className="shrink-0">• {note.date}</span>}
          </div>
          <h3
            className="line-clamp-2 break-words text-sm font-semibold text-foreground"
            title={note.title}
          >
            {note.title}
          </h3>
          {note.subject && (
            <p className="mt-1 max-w-full truncate text-xs text-muted-foreground">
              {note.subject}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex min-w-0 gap-2">
        <button
          type="button"
          onClick={handleView}
          disabled={loading}
          className="flex h-9 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-md bg-muted px-3 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white disabled:opacity-50 sm:px-4"
        >
          <Eye className="h-5 w-5 shrink-0" />
          <span className="truncate">{loading ? 'Loading...' : 'View Note'}</span>
        </button>

        {onAttachments && (
          <button
            type="button"
            onClick={onAttachments}
            className="flex h-9 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-md bg-muted px-3 text-sm font-medium transition hover:bg-muted/70"
          >
            <span className="truncate">Attachments</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={loading}
          className="flex h-9 w-11 shrink-0 items-center justify-center rounded-md bg-muted transition hover:bg-[#7567ee] hover:text-white disabled:opacity-50 sm:w-12"
          aria-label={`Download ${note.title}`}
        >
          <Download className="h-5 w-5" />
        </button>
      </div>
    </article>
  );
}

export function NoteCardSkeleton({ horizontal = false }: { horizontal?: boolean }) {
  return (
    <article
      aria-hidden="true"
      className={`min-w-0 max-w-full overflow-hidden rounded-2xl border bg-background p-3 ${
        horizontal ? 'w-[290px] min-w-[290px] shrink-0' : 'w-full'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="skeleton-shimmer h-16 w-16 shrink-0 rounded-xl sm:h-[72px] sm:w-[72px]" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="skeleton-shimmer h-3 w-24 max-w-full rounded" />
          <div className="skeleton-shimmer h-4 w-full rounded" />
          <div className="skeleton-shimmer h-3 w-2/3 rounded" />
        </div>
      </div>
      <div className="mt-3 flex min-w-0 gap-2">
        <div className="skeleton-shimmer h-9 min-w-0 flex-1 rounded-md" />
        <div className="skeleton-shimmer h-9 w-11 shrink-0 rounded-md sm:w-12" />
      </div>
    </article>
  );
}
