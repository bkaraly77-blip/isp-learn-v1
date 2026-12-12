import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface NonClinicalNoticeProps {
  compact?: boolean;
}

/**
 * Permanent D-02 educational and non-clinical scope reminder.
 * Compact mode uses a calm quiet surface so it remains visible without visual fatigue.
 */
export function NonClinicalNotice({ compact = false }: NonClinicalNoticeProps) {
  const { t } = useTranslation();

  if (compact) {
    return (
      <aside
        aria-label={t('nonClinical.title')}
        className="rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-3.5 py-3 text-start text-[var(--quiet-notice-text)]"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--quiet-notice-icon)]"
            aria-hidden={true}
          />
          <div className="space-y-0.5">
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              {t('nonClinical.title')}
            </h2>
            <p className="text-xs leading-relaxed">{t('nonClinical.compactBody')}</p>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label={t('nonClinical.title')}
      className="rounded-xl border border-[var(--notice-border)]/70 bg-[var(--notice-bg)] p-4 text-start text-[var(--notice-text)]"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">{t('nonClinical.title')}</h2>
          <p className="text-sm leading-relaxed">{t('nonClinical.body')}</p>
        </div>
      </div>
    </aside>
  );
}
