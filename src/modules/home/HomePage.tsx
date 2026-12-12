import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FolderInput,
  GraduationCap,
  Layers,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { HomeOverview } from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { getCurrentIsoWeek } from '../../shared/utils/iso-week';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { RecommendationsPanel } from '../recommendations/RecommendationsPanel';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource, openAssessment } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();
  const [overview, setOverview] = useState<HomeOverview | null>(null);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const weekIso = getCurrentIsoWeek();

  useEffect(() => {
    let active = true;

    void service
      .getHomeOverview(weekIso)
      .then((result) => {
        if (active) {
          setError(null);
          setOverview(result);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(formatUiError(err, t('errors.genericRead')));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [service, revision, weekIso, t]);

  async function handleDismissRecommendation(recommendationId: string) {
    setError(null);
    try {
      await service.dismissRecommendation(recommendationId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleRestoreRecommendation(recommendationId: string) {
    setError(null);
    try {
      await service.restoreRecommendation(recommendationId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleRestoreAllRecommendations() {
    setError(null);
    try {
      await service.restoreAllRecommendations();
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('home.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">{t('home.intro')}</p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && !overview.hasCatalogContent ? (
        <HonestStateCard
          icon={Layers}
          badge={t('status.localActiveBadge')}
          title={t('home.emptyTitle')}
          description={t('home.emptyDescription')}
          variant="local"
        >
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('library')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
            >
              <FolderInput className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{t('home.importAction')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('weekly-plan')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            >
              <CalendarClock className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.planAction')}</span>
            </button>
          </div>
        </HonestStateCard>
      ) : null}

      {overview ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
              {t('home.metricsTitle')}
            </h2>
            <span className="inline-flex items-center rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
              {t('status.localActiveBadge')}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('home.pathsMetricLabel')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.completedPaths} / {overview.totalPaths}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('home.resourcesMetricLabel')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.completedResources} / {overview.totalResources}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('home.weeklyMetricLabel')} ({overview.weeklyPlanSummary.weekIso})
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.weeklyPlanSummary.doneCount} / {overview.weeklyPlanSummary.totalCount}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('home.favoritesMetricLabel')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.favoritesCount} · {overview.notesCount}
              </span>
            </div>
          </div>
        </Card>
      ) : null}

      {overview ? (
        <RecommendationsPanel
          hasCatalogContent={overview.hasCatalogContent}
          recommendations={overview.recommendations}
          dismissedRecommendations={overview.dismissedRecommendations}
          onOpenResource={(resourceId, learningPathId) =>
            openResource(resourceId, {
              ...(learningPathId ? { learningPathId } : {}),
              returnTo: 'home',
            })
          }
          onOpenAssessment={(assessmentId) =>
            openAssessment(assessmentId, { returnTo: 'home' })
          }
          onDismiss={(id) => void handleDismissRecommendation(id)}
          onRestore={(id) => void handleRestoreRecommendation(id)}
          onRestoreAll={() => void handleRestoreAllRecommendations()}
        />
      ) : null}

      {overview && overview.activePaths.length > 0 ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
              {t('home.activePathsTitle')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
            >
              <span>{t('home.openCatalog')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
            </button>
          </div>

          <div className="space-y-3">
            {overview.activePaths.map(({ path, progress, items }) => {
              const title = resolveLocalizedText(path.title, i18n.language);
              const firstItem = items[0];
              return (
                <article
                  key={path.id}
                  className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
                      <p className="text-xs tabular-nums text-[var(--text-muted)]">
                        {progress.completedRequiredCount}/{progress.totalRequiredCount}{' '}
                        {t('catalog.requiredProgress')} · {progress.completionPercent}%
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand-text)]" aria-hidden={true} />
                      <span>{t(`progressStatus.${progress.status}`)}</span>
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={title}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.completionPercent}
                    className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-card)]"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                      style={{ width: `${progress.completionPercent}%` }}
                    />
                  </div>

                  {firstItem ? (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          openResource(firstItem.resource.id, {
                            learningPathId: path.id,
                            returnTo: 'home',
                          })
                        }
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                      >
                        <span>{t('home.openPathResource')}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </Card>
      ) : null}

      {overview ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
              {t('home.weeklyOverviewTitle')} ({overview.weeklyPlanSummary.weekIso})
            </h2>
            <button
              type="button"
              onClick={() => navigate('weekly-plan')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
            >
              <span>{t('home.openWeeklyPlan')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
            </button>
          </div>
          <p className="text-start text-sm text-[var(--text-secondary)]">
            {overview.weeklyPlanSummary.completedMinutes} {t('home.weeklyMinutes')}{' '}
            {overview.weeklyPlanSummary.totalPlannedMinutes} min · {t('home.weeklyNoPenalty')}
          </p>
        </Card>
      ) : null}

      <Card className="space-y-4">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('home.quickLinksTitle')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            onClick={() => navigate('progress')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openProgress')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => navigate('weekly-plan')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <CalendarClock className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openWeeklyPlan')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => navigate('assessments')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <ClipboardCheck className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openAssessments')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180" aria-hidden={true} />
          </button>

          <button
            type="button"
            onClick={() => navigate('search')}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span className="flex items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('home.openSearch')}</span>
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
