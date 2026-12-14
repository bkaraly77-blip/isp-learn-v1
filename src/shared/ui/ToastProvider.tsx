import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePwaStatus } from '../../app/pwa-context';
import { ToastContext, type ToastInput, type ToastVariant } from './toast-context';

interface ActiveToast {
  id: string;
  message: string;
  variant: ToastVariant;
}

const DEFAULT_DURATION_MS = 4000;
const MAX_TOASTS = 3;

const TOAST_STYLES: Record<
  ToastVariant,
  { border: string; iconClass: string; Icon: typeof Info }
> = {
  success: {
    border: 'border-s-[var(--success-border)]',
    iconClass: 'text-[var(--success-text)]',
    Icon: CheckCircle2,
  },
  info: {
    border: 'border-s-[var(--brand-primary)]',
    iconClass: 'text-[var(--brand-text)]',
    Icon: Info,
  },
  notice: {
    border: 'border-s-[var(--notice-border)]',
    iconClass: 'text-[var(--notice-text)]',
    Icon: AlertTriangle,
  },
  error: {
    border: 'border-s-[var(--danger-border)]',
    iconClass: 'text-[var(--danger-text)]',
    Icon: AlertCircle,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { needRefresh, offlineReady, registrationError } = usePwaStatus();
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const nextIdRef = useRef(0);
  const hasPwaBanner = needRefresh || offlineReady || Boolean(registrationError);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ message, variant = 'info', durationMs = DEFAULT_DURATION_MS }: ToastInput) => {
      const trimmed = message.trim();
      if (!trimmed) {
        return;
      }

      nextIdRef.current += 1;
      const id = `toast-${nextIdRef.current}`;

      setToasts((prev) => {
        const next = [...prev, { id, message: trimmed, variant }];
        if (next.length > MAX_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_TOASTS);
          for (const item of evicted) {
            const timer = timersRef.current.get(item.id);
            if (timer !== undefined) {
              window.clearTimeout(timer);
              timersRef.current.delete(item.id);
            }
          }
          return next.slice(next.length - MAX_TOASTS);
        }
        return next;
      });

      if (durationMs > 0 && typeof window !== 'undefined') {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timerId);
      }
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  const contextValue = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className={`pointer-events-none fixed end-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 md:end-6 ${
          hasPwaBanner
            ? 'bottom-[calc(14rem+env(safe-area-inset-bottom))] md:bottom-44'
            : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6'
        }`}
      >
        {toasts.map((toast) => {
          const { border, iconClass, Icon } = TOAST_STYLES[toast.variant];
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] border-s-4 bg-[var(--surface-elevated)] py-2.5 ps-3.5 pe-2 text-start text-sm text-[var(--text-primary)] shadow-[var(--shadow-elevated)] ${border}`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden={true} />
              <p className="min-w-0 flex-1 font-medium leading-snug">{toast.message}</p>
              <button
                type="button"
                aria-label={t('toast.dismiss')}
                onClick={() => dismissToast(toast.id)}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
