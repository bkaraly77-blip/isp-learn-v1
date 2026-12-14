import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GraduationCap,
  HelpCircle,
  Layers,
  Pin,
  Play,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import { mergeHospitalServiceDomains, type HomeOverview } from '../../core/application';
import { syncPublishedCatalogToLocalDb } from '../../core/infrastructure/remote/sync-published-catalog';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { usePinnedHospitalService } from '../../shared/hooks/usePinnedHospitalService';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { useToast } from '../../shared/ui/toast-context';
import { getHospitalServiceIcon } from '../../shared/ui/hospital-service-icons';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { getCurrentIsoWeek } from '../../shared/utils/iso-week';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { useUserGuide } from '../help-onboarding/guide-context';
import { RecommendationsPanel } from '../recommendations/RecommendationsPanel';

export const ONBOARDING_DISMISSED_STORAGE_KEY = 'isp_learn_onboarding_dismissed_v1';

function readOnboardingDismissed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function computeRatioPercent(completed: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)));
}

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { navigate, openCatalog, openResource, openAssessment } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();
  const { pinnedServiceId, pinService, togglePinnedService } = usePinnedHospitalService();
  const { openGuide } = useUserGuide();
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() =>
    readOnboardingDismissed(),
  );
  const [overview, setOverview] = useState<HomeOverview | null>(null);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingCatalog, setIsSyncingCatalog] = useState(false);
  const hasAutoSyncedRef = useRef(false);

  const weekIso = getCurrentIsoWeek();

  useEffect(() => {
    let active = true;

    void service
      .getHomeOverview(weekIso)
      .then((result) => {
        if (!active) {
          return;
        }
        setError(null);
        setOverview(result);

        if (
          (!result.hasCatalogContent || result.totalResources === 0) &&
          !hasAutoSyncedRef.current &&
          import.meta.env.MODE !== 'test' &&
          isOnline &&
          typeof navigator !== 'undefined' &&
          navigator.onLine
        ) {
          hasAutoSyncedRef.current = true;
          setIsSyncingCatalog(true);
          void syncPublishedCatalogToLocalDb()
            .then((syncedCount) => {
              if (!active || syncedCount <= 0) {
                return null;
              }
              return service.getHomeOverview(weekIso);
            })
            .then((refreshed) => {
              if (active && refreshed) {
                setError(null);
                setOverview(refreshed);
              }
            })
            .catch(() => 0)
            .finally(() => {
              if (active) {
                setIsSyncingCatalog(false);
              }
            });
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
  }, [service, revision, weekIso, isOnline, t]);

  const orderedServices = useMemo(() => {
    const merged = mergeHospitalServiceDomains(overview?.domains ?? []);
    const counts = overview?.serviceCounts ?? {};
    return [...merged].sort((a, b) => {
      const aPinned = a.id === pinnedServiceId ? 1 : 0;
      const bPinned = b.id === pinnedServiceId ? 1 : 0;
      if (aPinned !== bPinned) {
        return bPinned - aPinned;
      }
      const aPopulated = (counts[a.id] ?? 0) > 0 ? 1 : 0;
      const bPopulated = (counts[b.id] ?? 0) > 0 ? 1 : 0;
      if (aPopulated !== bPopulated) {
        return bPopulated - aPopulated;
      }
      return a.order - b.order;
    });
  }, [overview?.domains, overview?.serviceCounts, pinnedServiceId]);

  const pinnedServiceItem = useMemo(() => {
    if (!pinnedServiceId) {
      return null;
    }
    return orderedServices.find((item) => item.id === pinnedServiceId) ?? null;
  }, [orderedServices, pinnedServiceId]);

  const prioritizedActivePaths = useMemo(() => {
    const active = overview?.activePaths ?? [];
    if (!pinnedServiceId || active.length <= 1) {
      return active;
    }
    return [...active].sort((a, b) => {
      const aMatches =
        a.path.domainIds.includes(pinnedServiceId) ||
        a.items.some((item) => item.resource.domainIds.includes(pinnedServiceId));
      const bMatches =
        b.path.domainIds.includes(pinnedServiceId) ||
        b.items.some((item) => item.resource.domainIds.includes(pinnedServiceId));
      if (aMatches !== bMatches) {
        return aMatches ? -1 : 1;
      }
      return 0;
    });
  }, [overview?.activePaths, pinnedServiceId]);

  function dismissOnboarding() {
    setOnboardingDismissed(true);
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(ONBOARDING_DISMISSED_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  const showQuickOnboarding = !pinnedServiceId && !onboardingDismissed;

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

  const resumeTarget = overview?.resumeTarget ?? null;
  const resumeProgressPercent = (() => {
    if (!resumeTarget) {
      return 0;
    }
    if (resumeTarget.readingPosition && resumeTarget.readingPosition.scrollPercent > 0) {
      return Math.min(100, Math.max(0, Math.round(resumeTarget.readingPosition.scrollPercent)));
    }
    if (resumeTarget.learningPathProgress) {
      return resumeTarget.learningPathProgress.completionPercent;
    }
    return resumeTarget.progress.completionPercent;
  })();

  const pathsPercent = overview
    ? computeRatioPercent(overview.completedPaths, overview.totalPaths)
    : 0;
  const resourcesPercent = overview
    ? computeRatioPercent(overview.completedResources, overview.totalResources)
    : 0;
  const weeklyPercent = overview
    ? computeRatioPercent(overview.weeklyPlanSummary.doneCount, overview.weeklyPlanSummary.totalCount)
    : 0;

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

      {showQuickOnboarding ? (
        <Card
          variant="elevated"
          aria-labelledby="home-onboarding-title"
          className="space-y-3 border-[var(--brand-soft-border)] bg-[var(--brand-soft)]/35 text-start"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                <Sparkles className="h-4 w-4" aria-hidden={true} />
              </span>
              <h2
                id="home-onboarding-title"
                className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              >
                {t('home.onboardingTitle')}
              </h2>
            </div>

            <button
              type="button"
              onClick={dismissOnboarding}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {t('home.onboardingSkipAction')}
            </button>
          </div>

          <div className="space-y-1">
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('home.onboardingOfflineSummary')}
            </p>
            <button
              type="button"
              onClick={openGuide}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-semibold text-[var(--brand-text)] underline underline-offset-4 hover:text-[var(--brand-primary)]"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{t('home.onboardingGuideLink')}</span>
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {t('home.onboardingSelectServicePrompt')}
            </p>
            <div
              role="group"
              aria-label={t('home.onboardingSelectServicePrompt')}
              className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1.5"
            >
              {orderedServices.map((serviceItem) => {
                const Icon = getHospitalServiceIcon(serviceItem.id);
                const title = resolveLocalizedText(serviceItem.title, i18n.language);
                return (
                  <button
                    key={serviceItem.id}
                    type="button"
                    onClick={() => {
                      pinService(serviceItem.id);
                      dismissOnboarding();
                      showToast({
                        message: t('home.onboardingServiceConfiguredToast', { service: title }),
                        variant: 'success',
                      });
                    }}
                    className="inline-flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
                  >
                    <Icon
                      className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                      aria-hidden={true}
                    />
                    <span>{title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      ) : null}

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && !overview.hasCatalogContent && isSyncingCatalog ? (
        <LoadingSkeleton label={t('home.syncingCatalogStatus')} />
      ) : null}

      {overview && !overview.hasCatalogContent && !isSyncingCatalog ? (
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
              onClick={() => navigate('catalog')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
            >
              <GraduationCap className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{t('home.quickStartAction')}</span>
              <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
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

      {overview && overview.hasCatalogContent ? (
        resumeTarget ? (
          <Card variant="elevated" className="space-y-4 border-[var(--brand-soft-border)] text-start">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand">
                  <Play className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('home.resumeSectionTitle')}</span>
                </Badge>
                <Badge variant="neutral">
                  {t(`resourceKind.${resumeTarget.resource.kind}`)}
                </Badge>
              </div>
              <span className="inline-flex items-center gap-1 text-xs tabular-nums text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{resumeTarget.resource.estimatedMinutes} min</span>
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                {resolveLocalizedText(resumeTarget.resource.title, i18n.language)}
              </h2>
              {resumeTarget.learningPath ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {resolveLocalizedText(resumeTarget.learningPath.title, i18n.language)}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>
                  {resumeTarget.readingPosition && resumeTarget.readingPosition.scrollPercent > 0
                    ? t('home.resumeReadingMarker')
                    : t(`progressStatus.${resumeTarget.progress.status}`)}
                </span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {resumeProgressPercent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={resolveLocalizedText(resumeTarget.resource.title, i18n.language)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={resumeProgressPercent}
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                  style={{ width: `${resumeProgressPercent}%` }}
                />
              </div>
            </div>

            <div>
              <Button
                variant="primary"
                onClick={() =>
                  openResource(resumeTarget.resource.id, {
                    ...(resumeTarget.learningPath
                      ? { learningPathId: resumeTarget.learningPath.id }
                      : {}),
                    ...(resumeTarget.readingPosition?.sectionId
                      ? { sectionId: resumeTarget.readingPosition.sectionId }
                      : {}),
                    returnTo: 'home',
                  })
                }
              >
                <span>{t('home.resumeAction')}</span>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
              </Button>
            </div>
          </Card>
        ) : (
          <Card variant="elevated" className="space-y-3 border-[var(--brand-soft-border)] text-start">
            <Badge variant="brand">
              <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{t('home.quickStartBadge')}</span>
            </Badge>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              {t('home.quickStartTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('home.quickStartDescription')}
            </p>
            <div>
              <Button variant="primary" onClick={() => navigate('catalog')}>
                <span>{t('home.quickStartAction')}</span>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
              </Button>
            </div>
          </Card>
        )
      ) : null}

      {overview && overview.expressReviewQuestionCount > 0 ? (
        <Card
          variant="elevated"
          className="flex flex-col gap-3 border-[var(--brand-soft-border)] bg-[var(--brand-soft)]/30 text-start sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
              <Zap className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
                {t('home.expressReviewTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {pinnedServiceItem
                  ? t('home.expressReviewSubtitleService', {
                      service: resolveLocalizedText(pinnedServiceItem.title, i18n.language),
                    })
                  : t('home.expressReviewSubtitleDefault')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openAssessment('express', { returnTo: 'home' })}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] sm:text-sm"
          >
            <span>{t('home.expressReviewStartAction')}</span>
            <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
          </button>
        </Card>
      ) : null}

      <Card className="space-y-3">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('home.quickLinksTitle')}
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('library')}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-start text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span className="line-clamp-2">{t('nav.library')}</span>
            </span>
            <ArrowRight
              className="hidden h-4 w-4 shrink-0 text-[var(--text-muted)] sm:block rtl:rotate-180"
              aria-hidden={true}
            />
          </button>

          <button
            type="button"
            onClick={() => navigate('assessments')}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-start text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <ClipboardCheck
                className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                aria-hidden={true}
              />
              <span className="line-clamp-2">{t('home.openAssessments')}</span>
            </span>
            <ArrowRight
              className="hidden h-4 w-4 shrink-0 text-[var(--text-muted)] sm:block rtl:rotate-180"
              aria-hidden={true}
            />
          </button>

          <button
            type="button"
            onClick={() => navigate('weekly-plan')}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-start text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <CalendarClock
                className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                aria-hidden={true}
              />
              <span className="line-clamp-2">{t('home.openWeeklyPlan')}</span>
            </span>
            <ArrowRight
              className="hidden h-4 w-4 shrink-0 text-[var(--text-muted)] sm:block rtl:rotate-180"
              aria-hidden={true}
            />
          </button>

          <button
            type="button"
            onClick={openGuide}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-start text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span className="line-clamp-2">{t('home.openGuide')}</span>
            </span>
            <ArrowRight
              className="hidden h-4 w-4 shrink-0 text-[var(--text-muted)] sm:block rtl:rotate-180"
              aria-hidden={true}
            />
          </button>
        </div>
      </Card>

      {overview ? (
        <Card className="space-y-3">
          <div className="space-y-1 text-start">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('home.servicesStripTitle')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t('home.servicesStripSubtitle')}
            </p>
          </div>

          <div
            role="region"
            aria-label={t('home.servicesStripTitle')}
            className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2"
          >
            {orderedServices.map((serviceItem) => {
              const Icon = getHospitalServiceIcon(serviceItem.id);
              const title = resolveLocalizedText(serviceItem.title, i18n.language);
              const count = overview.serviceCounts[serviceItem.id] ?? 0;
              const isPinned = pinnedServiceId === serviceItem.id;
              const pinLabel = isPinned
                ? t('home.unpinServiceAction')
                : t('home.pinServiceAction');

              return (
                <div
                  key={serviceItem.id}
                  className={`flex w-60 shrink-0 snap-start items-start gap-1.5 rounded-xl border p-2.5 transition-colors sm:w-64 ${
                    isPinned
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openCatalog(serviceItem.id)}
                    className="flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-lg p-1 text-start"
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isPinned
                          ? 'bg-[var(--surface-card)] text-[var(--brand-text)]'
                          : 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden={true} />
                    </span>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="line-clamp-2 block text-xs font-semibold leading-snug text-[var(--text-primary)]">
                        {title}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {isPinned ? (
                          <span className="inline-flex items-center rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-text)]">
                            {t('home.pinnedServiceBadge')}
                          </span>
                        ) : null}
                        {count > 0 ? (
                          <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                            {count}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={isPinned}
                    aria-label={`${pinLabel} — ${title}`}
                    title={pinLabel}
                    onClick={() => {
                      togglePinnedService(serviceItem.id);
                      showToast({
                        message: isPinned
                          ? t('toast.serviceUnpinned', { service: title })
                          : t('toast.servicePinned', { service: title }),
                        variant: 'info',
                      });
                    }}
                    className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isPinned
                        ? 'text-[var(--brand-text)] hover:bg-[var(--surface-card)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Pin
                      className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`}
                      aria-hidden={true}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </Card>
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

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="flex min-h-11 flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--surface-hover)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <GraduationCap className="h-4 w-4" aria-hidden={true} />
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                  aria-hidden={true}
                />
              </div>
              <div>
                <span className="block text-xs text-[var(--text-muted)]">
                  {t('home.pathsMetricLabel')}
                </span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {overview.completedPaths} / {overview.totalPaths}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                  style={{ width: `${pathsPercent}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('progress')}
              className="flex min-h-11 flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--surface-hover)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <BookOpen className="h-4 w-4" aria-hidden={true} />
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                  aria-hidden={true}
                />
              </div>
              <div>
                <span className="block text-xs text-[var(--text-muted)]">
                  {t('home.resourcesMetricLabel')}
                </span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {overview.completedResources} / {overview.totalResources}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                  style={{ width: `${resourcesPercent}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('weekly-plan')}
              className="flex min-h-11 flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--surface-hover)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <CalendarClock className="h-4 w-4" aria-hidden={true} />
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                  aria-hidden={true}
                />
              </div>
              <div>
                <span className="block text-xs text-[var(--text-muted)]">
                  {t('home.weeklyMetricLabel')} ({overview.weeklyPlanSummary.weekIso})
                </span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {overview.weeklyPlanSummary.doneCount} / {overview.weeklyPlanSummary.totalCount}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                  style={{ width: `${weeklyPercent}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('library')}
              className="flex min-h-11 flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--surface-hover)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <Star className="h-4 w-4" aria-hidden={true} />
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                  aria-hidden={true}
                />
              </div>
              <div>
                <span className="block text-xs text-[var(--text-muted)]">
                  {t('home.favoritesMetricLabel')}
                </span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {overview.favoritesCount} · {overview.notesCount}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-soft-border)] transition-all"
                  style={{
                    width: overview.favoritesCount + overview.notesCount > 0 ? '100%' : '0%',
                  }}
                />
              </div>
            </button>
          </div>
        </Card>
      ) : null}

      {overview ? (
        <RecommendationsPanel
          hasCatalogContent={overview.hasCatalogContent}
          totalResources={overview.totalResources}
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

      {overview && prioritizedActivePaths.length > 0 ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
            {prioritizedActivePaths.map(({ path, progress, items }) => {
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

      <NonClinicalNotice compact={true} />
    </div>
  );
}
