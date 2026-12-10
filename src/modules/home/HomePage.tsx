import { ArrowRight, BookOpen, GraduationCap, Layers, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRouter } from '../../app/router-context';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';

export function HomePage() {
  const { t } = useTranslation();
  const { navigate } = useRouter();

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('home.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">{t('home.intro')}</p>
      </div>

      <HonestStateCard
        icon={Layers}
        badge={t('status.phase2ReadyBadge')}
        title={t('home.stateTitle')}
        description={t('home.stateDescription')}
        variant="local"
      />

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-[var(--text-primary)] text-start">
          {t('home.quickLinksTitle')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <GraduationCap className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openCatalog')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => navigate('library')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openLibrary')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => navigate('more')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openSettings')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>
        </div>
      </Card>

      <NonClinicalNotice compact={true} />
    </div>
  );
}
