import { AlertTriangle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePwaStatus } from '../../app/pwa-context';

interface PwaUpdatePromptProps {
  isDedicatedReader?: boolean;
}

export function PwaUpdatePrompt({ isDedicatedReader = false }: PwaUpdatePromptProps) {
  const { t } = useTranslation();
  const {
    needRefresh,
    offlineReady,
    registrationError,
    isUpdating,
    applyUpdate,
    dismissUpdatePrompt,
    dismissOfflineReady,
    dismissRegistrationError,
  } = usePwaStatus();

  if (!needRefresh && !offlineReady && !registrationError) {
    return null;
  }

  const positionClass = `fixed inset-x-3 z-40 sm:inset-x-4 md:inset-x-auto md:end-6 md:w-full md:max-w-md ${
    isDedicatedReader
      ? 'bottom-[calc(1rem+env(safe-area-inset-bottom))] md:bottom-4'
      : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4'
  }`;

  if (registrationError) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic={true}
        className={`${positionClass} rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-start text-[var(--danger-text)] shadow-lg`}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold">{t('pwa.registrationErrorTitle')}</p>
            <p className="text-xs leading-relaxed">{t('pwa.registrationErrorDescription')}</p>
            <p className="break-words text-xs opacity-90">{registrationError}</p>
          </div>
          <button
            type="button"
            onClick={dismissRegistrationError}
            aria-label={t('pwa.dismissNotification')}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--danger-border)]/40 bg-[var(--surface-card)]/70 text-[var(--danger-text)] hover:bg-[var(--surface-card)]"
          >
            <X className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>
      </div>
    );
  }

  if (needRefresh) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-atomic={true}
        className={`${positionClass} rounded-2xl border-2 border-[var(--brand-primary)] bg-[var(--surface-elevated)] p-4 text-start text-[var(--text-primary)] shadow-[var(--shadow-elevated)]`}
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
            <RefreshCw className={`h-5 w-5 ${isUpdating ? 'animate-spin' : ''}`} aria-hidden={true} />
          </span>
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {t('pwa.updateAvailableTitle')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('pwa.updateAvailableDescription')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void applyUpdate()}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${isUpdating ? 'animate-spin' : ''}`}
                  aria-hidden={true}
                />
                <span>{isUpdating ? t('pwa.updatingAction') : t('pwa.updateAction')}</span>
              </button>
              <button
                type="button"
                onClick={dismissUpdatePrompt}
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                {t('pwa.laterAction')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic={true}
      className={`${positionClass} rounded-2xl border border-[var(--success-border)] bg-[var(--success-bg)] p-4 text-start text-[var(--success-text)] shadow-lg`}
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold">{t('pwa.offlineReadyTitle')}</p>
          <p className="text-xs leading-relaxed">{t('pwa.offlineReadyDescription')}</p>
        </div>
        <button
          type="button"
          onClick={dismissOfflineReady}
          aria-label={t('pwa.dismissNotification')}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--success-border)]/40 bg-[var(--surface-card)]/70 text-[var(--success-text)] hover:bg-[var(--surface-card)]"
        >
          <X className="h-4 w-4" aria-hidden={true} />
        </button>
      </div>
    </div>
  );
}
