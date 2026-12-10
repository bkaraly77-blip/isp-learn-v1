import { GraduationCap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';

export function CatalogPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('catalog.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('catalog.intro')}
        </p>
      </div>

      <HonestStateCard
        icon={GraduationCap}
        badge={t('status.phase2ReadyBadge')}
        title={t('catalog.emptyTitle')}
        description={t('catalog.emptyDescription')}
        variant="local"
      />
    </div>
  );
}
