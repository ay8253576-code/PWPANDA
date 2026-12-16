import { useEffect } from 'react';
import {
  ChevronRight,
  ChevronUp,
  Eye,
  FileText,
  NotebookPen,
  PlayCircle,
  X,
} from 'lucide-react';

export interface AttachmentPdf {
  id: string;
  title: string;
  attachment: Record<string, any>;
}

export interface AttachmentsModalProps {
  open: boolean;
  title?: string;
  loading?: boolean;
  error?: string;
  notes: AttachmentPdf[];
  dppQuiz: Record<string, any> | null;
  dppPdfs: AttachmentPdf[];
  dppVideos: Array<Record<string, any>>;
  onClose: () => void;
  onOpenPdf: (attachment: Record<string, any>, pdfId: string) => void;
  onAttemptDpp: (quiz: Record<string, any>) => void;
  onWatchDppVideo: (video: Record<string, any>) => void;
}

export function AttachmentsModal({
  open,
  title = 'Attachments',
  loading = false,
  error = '',
  notes,
  dppQuiz,
  dppPdfs,
  dppVideos,
  onClose,
  onOpenPdf,
  onAttemptDpp,
  onWatchDppVideo,
}: AttachmentsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dppTest = dppQuiz?.dppQuizDetails?.test || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="animate-in-menu flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="min-w-0 truncate text-base font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 hover:bg-muted"
            aria-label="Close attachments"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-6 overflow-y-auto p-5">
          {loading && (
            <div className="space-y-5" aria-label="Loading attachments">
              <div className="skeleton-shimmer h-4 w-20 rounded" />
              <div className="skeleton-shimmer h-16 w-full rounded-lg" />
              <div className="skeleton-shimmer h-4 w-16 rounded" />
              <div className="skeleton-shimmer h-20 w-full rounded-lg" />
            </div>
          )}

          {!loading && error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && (
            <div className="space-y-6">
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">NOTES</h3>
                  <ChevronUp className="h-4 w-4" />
                </div>
                <div className="space-y-2">
                  {notes.length > 0 ? (
                    notes.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenPdf(item.attachment, String(item.id || ''))}
                        className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-muted/50"
                      >
                        <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {item.title}
                        </span>
                        <Eye className="h-4 w-4 shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                      No notes are attached to this lecture.
                    </div>
                  )}
                </div>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">DPP</h3>
                  <ChevronUp className="h-4 w-4" />
                </div>
                {dppQuiz && dppTest?._id ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAttemptDpp(dppQuiz);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-muted/50"
                  >
                    <NotebookPen className="h-6 w-6 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {dppTest.name || 'Lecture DPP'}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {dppTest.totalQuestions || 0} Questions |{' '}
                        {dppTest.totalMarks || 0} Marks
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-center text-xs font-medium text-[#7567ee]">
                      <PlayCircle className="h-7 w-7" />
                      Start
                    </span>
                  </button>
                ) : (
                  <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                    No DPP is attached to this lecture.
                  </div>
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">DPP PDFs</h3>
                  <ChevronUp className="h-4 w-4" />
                </div>
                <div className="space-y-2">
                  {dppPdfs.length > 0 ? (
                    dppPdfs.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenPdf(item.attachment, String(item.id || ''))}
                        className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-muted/50"
                      >
                        <FileText className="h-5 w-5 shrink-0 text-amber-600" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {item.title}
                        </span>
                        <Eye className="h-4 w-4 shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                      No DPP PDF is attached to this lecture.
                    </div>
                  )}
                </div>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">DPP Videos</h3>
                  <ChevronUp className="h-4 w-4" />
                </div>
                <div className="space-y-2">
                  {dppVideos.length > 0 ? (
                    dppVideos.map((vid, idx) => (
                      <button
                        key={String(vid?._id || idx)}
                        type="button"
                        onClick={() => {
                          onClose();
                          onWatchDppVideo(vid);
                        }}
                        className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-muted/50"
                      >
                        <img
                          src="https://static.pw.live/study-mf/assets/svg/dpp-android-1764087274.svg"
                          alt="DPP video"
                          className="h-12 w-12 shrink-0 rounded-lg bg-amber-100 object-contain"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {vid?.topic ||
                              vid?.videoDetails?.name ||
                              vid?.name ||
                              'DPP Solution Video'}
                          </span>
                          <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <PlayCircle className="h-4 w-4" />
                            Watch solution
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                      No DPP video is attached to this lecture.
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
