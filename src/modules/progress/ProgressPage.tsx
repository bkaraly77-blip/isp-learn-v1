import { ArrowLeft, ArrowRight, BarChart3, Bookmark, FolderInput, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { ProgressOverview } from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { formatLocaleDateTime } from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export function ProgressPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource } = useRouter();
  const { service, revision } = useAppServices();

  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);

  useEffect(() => {
    let active = true;

    void service
      .getProgressOverview()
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
  }, [service, revision, t]);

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
          {t('progress.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('progress.intro')}
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-4 py-3 text-start text-sm text-[var(--quiet-notice-text)]">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--quiet-notice-icon)]"
          aria-hidden={true}
        />
        <p className="font-medium">{t('progress.nonCertifyingNotice')}</p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && !overview.hasCatalogContent ? (
        <HonestStateCard
          icon={BarChart3}
          badge={t('status.localActiveBadge')}
          title={t('progress.emptyTitle')}
          description={t('progress.emptyDescription')}
          variant="local"
        >
          <button
            type="button"
            onClick={() => navigate('library')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <FolderInput className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('home.importAction')}</span>
          </button>
        </HonestStateCard>
      ) : null}

      {overview ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Card className="p-4 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('progress.summaryPaths')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.completedPaths} / {overview.paths.length}
              </span>
            </Card>
            <Card className="p-4 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('progress.summaryResources')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.completedResources} / {overview.resources.length}
              </span>
            </Card>
            <Card className="col-span-2 p-4 text-start sm:col-span-1">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('progress.summaryEvents')}
              </span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview.totalEvents}
              </span>
            </Card>
          </div>

          {overview.paths.length > 0 ? (
            <Card className="space-y-4 text-start">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {t('progress.pathsSectionTitle')}
              </h2>
              <ul className="space-y-3">
                {overview.paths.map(({ path, progress }) => {
                  const title = resolveLocalizedText(path.title, i18n.language);
                  return (
                    <li
                      key={path.id}
                      className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {title}
                        </span>
                        <Badge
                          variant={
                            progress.status === 'COMPLETED'
                              ? 'success'
                              : progress.status === 'IN_PROGRESS'
                                ? 'brand'
                                : 'neutral'
                          }
                        >
                          {t(`progressStatus.${progress.status}`)} ({progress.completionPercent}%)
                        </Badge>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                        <div
                          className="h-full rounded-full bg-[var(--brand-primary)] transition-[width]"
                          style={{ width: `${progress.completionPercent}%` }}
                        />
                      </div>
                      <p className="text-xs tabular-nums text-[var(--text-muted)]">
                        {progress.completedRequiredCount}/{progress.totalRequiredCount}{' '}
                        {t('catalog.requiredProgress')} · {progress.completedOptionalCount}/
                        {progress.totalOptionalCount} {t('catalog.optionalProgress')}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}

          {overview.resources.length > 0 ? (
            <Card className="space-y-4 text-start">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {t('progress.resourcesSectionTitle')}
              </h2>
              <ul className="space-y-2">
                {overview.resources.map(({ resource, progress }) => (
                  <li
                    key={resource.id}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {resolveLocalizedText(resource.title, i18n.language)}
                      </p>
                      <Badge
                        variant={
                          progress.status === 'COMPLETED'
                            ? 'success'
                            : progress.status === 'IN_PROGRESS'
                              ? 'brand'
                              : 'neutral'
                        }
                      >
                        {t(`progressStatus.${progress.status}`)} ({progress.completionPercent}%)
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => openResource(resource.id, { returnTo: 'progress' })}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] sm:self-auto"
                    >
                      <span>{t('library.openResource')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card className="space-y-3 text-start">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {t('progress.readingPositionsTitle')}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">{t('progress.readingPositionsHint')}</p>

            {overview.readingPositions.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                {t('progress.emptyReadingPositions')}
              </p>
            ) : (
              <ul className="space-y-2">
                {overview.readingPositions.map(({ position, resource }) => (
                  <li
                    key={position.resourceId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm"
                  >
                    <span className="min-w-0 break-all font-medium text-[var(--text-primary)]">
                      {resource
                        ? resolveLocalizedText(resource.title, i18n.language)
                        : position.resourceId}
                    </span>
                    <span className="break-all text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                      {position.scrollPercent}%
                      {position.sectionId ? ` · ${position.sectionId}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3 text-start">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              {t('progress.recentEventsTitle')}
            </h2>
            {overview.recentEvents.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{t('progress.emptyEvents')}</p>
            ) : (
              <ul className="space-y-2">
                {overview.recentEvents.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    <span className="min-w-0 break-all">
                      {t(`progress.eventTypes.${event.type}`)} · {event.resourceId}
                    </span>
                    <time
                      dateTime={event.occurredAt}
                      className="tabular-nums text-[var(--text-muted)]"
                    >
                      {formatLocaleDateTime(event.occurredAt, i18n.language)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
