import { useEffect, useState } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastVariant = 'default' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

type Listener = (toast: ToastItem) => void;

const listeners = new Set<Listener>();
let nextId = 1;

function emit(message: string, variant: ToastVariant = 'default') {
  const item: ToastItem = { id: nextId++, message, variant };
  listeners.forEach((fn) => fn(item));
}

export const toast = Object.assign(
  (message: string) => emit(message, 'default'),
  {
    success: (message: string) => emit(message, 'success'),
    error: (message: string) => emit(message, 'error'),
  },
);

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast: Listener = (item) => {
      setItems((prev) => [...prev.slice(-3), item]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
      }, 3600);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => toast.success('✅ You are back online');
    const handleOffline = () => toast.error('⚠️ You are offline');
    if (!navigator.onLine) {
      handleOffline();
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-4 right-4 z-[120] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {items.map((item) => {
        const cls =
          item.variant === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950 dark:text-emerald-100'
            : item.variant === 'error'
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950 dark:text-red-100'
              : 'border-border bg-background text-foreground';
        return (
          <div
            key={item.id}
            className={`animate-in-menu pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-3 text-sm font-medium shadow-lg ${cls}`}
          >
            {item.variant === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : item.variant === 'error' ? (
              <XCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#5a4bda]" />
            )}
            <span className="min-w-0 flex-1 break-words">{item.message}</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => prev.filter((x) => x.id !== item.id))
              }
              className="rounded p-0.5 opacity-60 transition hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
