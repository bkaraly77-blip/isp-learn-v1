import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSync } from '../../app/sync-context';
import type { SyncUiMode } from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';

function formatSyncTime(iso: string | null, locale: string, neverLabel: string): string {
  if (!iso) {
    return neverLabel;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

function getBadgeStyle(mode: SyncUiMode): string {
  switch (mode) {
    case 'UP_TO_DATE':
      return 'border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-text)]';
    case 'AUTH_REQUIRED':
    case 'ACTION_REQUIRED':
    case 'ERROR':
      return 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]';
    case 'OFFLINE':
    case 'PENDING':
      return 'border-[var(--notice-border)] bg-[var(--notice-bg)] text-[var(--notice-text)]';
    case 'SYNCING':
      return 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]';
    case 'LOCAL_ONLY':
    default:
      return 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]';
  }
}

export function SyncStatusSection() {
  const { t, i18n } = useTranslation();
  const { snapshot, deadLetterItems, syncNow, retryDeadLetterItem, discardDeadLetterItem } =
    useSync();
  const [actionError, setActionError] = useState<FormattedUiError | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const canTriggerManualSync =
    snapshot.isConfigured &&
    snapshot.isAuthenticated &&
    snapshot.isOnline &&
    !snapshot.isSyncing &&
    !snapshot.authPaused;

  async function handleManualSync() {
    setActionError(null);
    try {
      await syncNow();
    } catch (err: unknown) {
      setActionError(formatUiError(err, t('sync.genericSyncError')));
    }
  }

  async function handleRetryDeadLetter(id: string) {
    setActionError(null);
    setBusyItemId(id);
    try {
      await retryDeadLetterItem(id);
    } catch (err: unknown) {
      setActionError(formatUiError(err, t('sync.genericSyncError')));
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleDiscardDeadLetter(id: string) {
    setActionError(null);
    setBusyItemId(id);
    try {
      await discardDeadLetterItem(id);
    } catch (err: unknown) {
      setActionError(formatUiError(err, t('sync.genericSyncError')));
    } finally {
      setBusyItemId(null);
    }
  }

  const totalPending = snapshot.pendingCount + snapshot.retryableCount;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 text-start">
        <div className="flex items-center gap-2.5">
          {snapshot.mode === 'LOCAL_ONLY' || snapshot.mode === 'OFFLINE' ? (
            <CloudOff className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
          ) : snapshot.mode === 'UP_TO_DATE' ? (
            <CheckCircle2
              className="h-5 w-5 shrink-0 text-[var(--success-text)]"
              aria-hidden={true}
            />
          ) : (
            <Cloud className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
          )}
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('sync.sectionTitle')}
          </h2>
        </div>

        <span
          role="status"
          aria-live="polite"
          className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${getBadgeStyle(snapshot.mode)}`}
        >
          {t(`sync.badges.${snapshot.mode}`)}
        </span>
      </div>

      <p className="text-start text-sm leading-relaxed text-[var(--text-secondary)]">
        {t('sync.sectionDescription')}
      </p>

      {actionError ? (
        <StatusAlert
          variant="error"
          message={actionError.message}
          details={actionError.details}
        />
      ) : null}

      {snapshot.mode === 'LOCAL_ONLY' ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start text-sm text-[var(--text-secondary)]">
          {t('sync.localOnlyNotice')}
        </div>
      ) : null}

      {snapshot.mode === 'OFFLINE' ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3.5 text-start text-sm text-[var(--notice-text)]"
        >
          {t('sync.offlineNotice')}
        </div>
      ) : null}

      {snapshot.mode === 'AUTH_REQUIRED' ? (
        <StatusAlert variant="error" message={t('sync.authRequiredNotice')} />
      ) : null}

      {snapshot.mode === 'ERROR' && snapshot.lastErrorMessage ? (
        <StatusAlert
          variant="error"
          message={snapshot.lastErrorMessage}
          details={snapshot.lastErrorCode ? [snapshot.lastErrorCode] : undefined}
        />
      ) : null}

      {snapshot.conflictCopyCount > 0 ? (
        <StatusAlert variant="success" message={t('sync.conflictCopiesNotice')} />
      ) : null}

      {snapshot.isConfigured && snapshot.isAuthenticated ? (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-[var(--text-secondary)]">
              {t('sync.lastSyncedLabel')}{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                {formatSyncTime(snapshot.lastSyncedAt, i18n.language, t('sync.neverSynced'))}
              </strong>
            </span>

            {totalPending > 0 ? (
              <span className="text-xs font-medium text-[var(--notice-text)]">
                {snapshot.pendingCount > 0
                  ? `${snapshot.pendingCount} ${t('sync.pendingSummary')}`
                  : `${snapshot.retryableCount} ${t('sync.retryableSummary')}`}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={!canTriggerManualSync}
            onClick={() => void handleManualSync()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${snapshot.isSyncing ? 'animate-spin' : ''}`}
              aria-hidden={true}
            />
            <span>
              {snapshot.isSyncing ? t('sync.syncingButton') : t('sync.syncNowButton')}
            </span>
          </button>
        </div>
      ) : null}

      {deadLetterItems.length > 0 ? (
        <div className="space-y-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-start">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--danger-text)]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {t('sync.deadLetterTitle')} ({deadLetterItems.length} {t('sync.deadLetterSummary')})
            </span>
          </div>

          <ul className="space-y-2.5">
            {deadLetterItems.map((item) => (
              <li
                key={item.id}
                className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-start"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span className="font-mono">
                    {item.entityStore} · {item.operation}
                  </span>
                  {item.lastErrorCode ? (
                    <span className="font-semibold text-[var(--danger-text)]">
                      {item.lastErrorCode}
                    </span>
                  ) : null}
                </div>

                {item.lastErrorMessage ? (
                  <p className="text-sm text-[var(--text-primary)]">{item.lastErrorMessage}</p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => void handleRetryDeadLetter(item.id)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>{t('sync.retryItemButton')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => void handleDiscardDeadLetter(item.id)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--danger-text)] hover:opacity-90 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>{t('sync.discardItemButton')}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
