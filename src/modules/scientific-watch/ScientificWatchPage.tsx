import { CloudOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';

export function ScientificWatchPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('scientificWatch.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('scientificWatch.intro')}
        </p>
      </div>

      <HonestStateCard
        icon={CloudOff}
        badge={t('status.connectedOnlyBadge')}
        title={t('status.connectedOnlyTitle')}
        description={t('scientificWatch.connectedDescription')}
        variant="connected"
      />

      <NonClinicalNotice compact={true} />
    </div>
  );
}
