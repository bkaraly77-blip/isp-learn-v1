import { ArrowLeft, Bot } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRouter } from '../../app/router-context';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';

export function AiAssistantPage() {
  const { t } = useTranslation();
  const { navigate } = useRouter();

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('more')}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
          <span>{t('a11y.backToMore')}</span>
        </button>
      </div>

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('aiAssistant.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('aiAssistant.intro')}
        </p>
      </div>

      <HonestStateCard
        icon={Bot}
        badge={t('status.connectedOnlyBadge')}
        title={t('status.connectedOnlyTitle')}
        description={t('aiAssistant.connectedDescription')}
        variant="connected"
      />

      <NonClinicalNotice />
    </div>
  );
}
