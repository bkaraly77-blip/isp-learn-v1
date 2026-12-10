import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface NonClinicalNoticeProps {
  compact?: boolean;
}

export function NonClinicalNotice({ compact = false }: NonClinicalNoticeProps) {
  const { t } = useTranslation();

  return (
    <aside
      aria-label={t('nonClinical.title')}
      className="rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-4 text-start text-[var(--notice-text)]"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">{t('nonClinical.title')}</h2>
          <p className="text-sm leading-relaxed">
            {compact ? t('nonClinical.compactBody') : t('nonClinical.body')}
          </p>
        </div>
      </div>
    </aside>
  );
}
