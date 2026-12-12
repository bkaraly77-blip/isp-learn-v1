import { ArrowRight, FolderInput, GraduationCap, Search, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import {
  mergeHospitalServiceDomains,
  type CatalogOverview,
  type TaxonomyNode,
} from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { HospitalServiceFilter } from '../../shared/ui/HospitalServiceFilter';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { syncPublishedCatalogToLocalDb } from '../../core/infrastructure/remote/sync-published-catalog';
export function CatalogPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource } = useRouter();
  const { service, revision } = useAppServices();
  const [overview, setOverview] = useState<CatalogOverview | null>(null);
  const [selectedDomainId, setSelectedDomainId] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void service
      .getCatalogOverview()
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

    if (import.meta.env.MODE !== 'test') {
      void syncPublishedCatalogToLocalDb()
        .then((syncedCount) => {
          if (!active || syncedCount <= 0) {
            return null;
          }
          return service.getCatalogOverview();
        })
        .then((refreshed) => {
          if (active && refreshed) {
            setError(null);
            setOverview(refreshed);
          }
        })
        .catch(() => 0);
    }

    return () => {
      active = false;
    };
  }, [service, revision, t]);

  const normalizedQuery = searchTerm.trim().toLowerCase();

  const hospitalServices = useMemo<TaxonomyNode[]>(
    () => mergeHospitalServiceDomains(overview?.domains ?? []),
    [overview?.domains],
  );

  const serviceTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const serviceItem of hospitalServices) {
      map.set(serviceItem.id, resolveLocalizedText(serviceItem.title, i18n.language));
    }
    return map;
  }, [hospitalServices, i18n.language]);

  const countsByServiceId = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!overview) {
      return counts;
    }
    for (const { path, items } of overview.paths) {
      const pathServiceIds = new Set<string>([
        ...path.domainIds,
        ...items.flatMap((entry) => entry.resource.domainIds),
      ]);
      for (const serviceId of pathServiceIds) {
        counts[serviceId] = (counts[serviceId] ?? 0) + 1;
      }
    }
    for (const { resource } of overview.standaloneResources) {
      const uniqueIds = new Set(resource.domainIds);
      for (const serviceId of uniqueIds) {
        counts[serviceId] = (counts[serviceId] ?? 0) + 1;
      }
    }
    return counts;
  }, [overview]);

  const filteredPaths = useMemo(() => {
    if (!overview) {
      return [];
    }
    return overview.paths.filter(({ path, items }) => {
      if (
        selectedDomainId !== 'ALL' &&
        !path.domainIds.includes(selectedDomainId) &&
        !items.some((item) => item.resource.domainIds.includes(selectedDomainId))
      ) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const pathText = `${resolveLocalizedText(path.title, i18n.language)} ${resolveLocalizedText(path.summary, i18n.language)}`.toLowerCase();
      if (pathText.includes(normalizedQuery)) {
        return true;
      }
      return items.some((item) =>
        `${resolveLocalizedText(item.resource.title, i18n.language)} ${resolveLocalizedText(item.resource.summary, i18n.language)}`
          .toLowerCase()
          .includes(normalizedQuery),
      );
    });
  }, [overview, selectedDomainId, normalizedQuery, i18n.language]);

  const filteredStandalone = useMemo(() => {
    if (!overview) {
      return [];
    }
    return overview.standaloneResources.filter(({ resource }) => {
      if (selectedDomainId !== 'ALL' && !resource.domainIds.includes(selectedDomainId)) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const text = `${resolveLocalizedText(resource.title, i18n.language)} ${resolveLocalizedText(resource.summary, i18n.language)}`.toLowerCase();
      return text.includes(normalizedQuery);
    });
  }, [overview, selectedDomainId, normalizedQuery, i18n.language]);

  const hasContent =
    overview !== null && (overview.paths.length > 0 || overview.allResources.length > 0);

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

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {isLoading && !overview ? (
        <Card>
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {t('status.loading')}
          </p>
        </Card>
      ) : null}

      {overview && !hasContent ? (
        <HonestStateCard
          icon={GraduationCap}
          badge={t('status.localActiveBadge')}
          title={t('catalog.emptyTitle')}
          description={t('catalog.emptyDescription')}
          variant="local"
        >
          <button
            type="button"
            onClick={() => navigate('library')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <FolderInput className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('catalog.goToImport')}</span>
          </button>
        </HonestStateCard>
      ) : null}

      {hasContent && overview ? (
        <>
          <Card className="space-y-4">
            <div className="space-y-2 text-start">
              <label
                htmlFor="catalog-filter-input"
                className="block text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('catalog.filterLabel')}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden={true}
                />
                <input
                  id="catalog-filter-input"
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t('catalog.filterPlaceholder')}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2.5 ps-10 pe-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-muted)]">
                  {t('catalog.noSearchHistoryNotice')}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('search')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-text)] hover:border-[var(--brand-primary)]"
                >
                  <Search className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('catalog.openGlobalSearch')}</span>
                </button>
              </div>
            </div>

            <HospitalServiceFilter
              id="catalog-service-filter"
              label={t('catalog.serviceFilterLabel')}
              allLabel={t('catalog.allDomains')}
              clearLabel={t('catalog.clearServiceFilter')}
              services={hospitalServices}
              selectedServiceId={selectedDomainId}
              onChange={setSelectedDomainId}
              language={i18n.language}
              countsByServiceId={countsByServiceId}
              totalCount={overview.paths.length + overview.standaloneResources.length}
              showQuickPills={true}
            />
          </Card>

          {filteredPaths.length === 0 && filteredStandalone.length === 0 ? (
            <Card>
              <p className="text-start text-sm text-[var(--text-secondary)]">
                {t('catalog.noFilterResults')}
              </p>
            </Card>
          ) : null}

          {filteredPaths.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-start text-lg font-semibold text-[var(--text-primary)]">
                {t('catalog.pathsSectionTitle')}
              </h2>

              {filteredPaths.map(({ path, progress, items }) => {
                const pathTitle = resolveLocalizedText(path.title, i18n.language);
                const pathServiceIds = Array.from(
                  new Set([
                    ...path.domainIds,
                    ...items.flatMap((entry) => entry.resource.domainIds),
                  ]),
                );
                return (
                  <Card key={path.id} className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 text-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[var(--text-primary)]">
                            {pathTitle}
                          </h3>
                          {path.status === 'UPDATE_NEEDED' ? (
                            <span className="rounded-full border border-[var(--notice-border)] bg-[var(--notice-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--notice-text)]">
                              {t('status.updateNeededBadge')}
                            </span>
                          ) : null}
                        </div>
                        {pathServiceIds.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {pathServiceIds.map((serviceId) => (
                              <span
                                key={`${path.id}-${serviceId}`}
                                className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                              >
                                {serviceTitleById.get(serviceId) ?? serviceId}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        <p className="text-sm text-[var(--text-secondary)]">
                          {resolveLocalizedText(path.summary, i18n.language)}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {path.estimatedMinutes} {t('catalog.estimatedDuration')} ·{' '}
                          {progress.completedRequiredCount}/{progress.totalRequiredCount}{' '}
                          {t('catalog.requiredProgress')} · {progress.completedOptionalCount}/
                          {progress.totalOptionalCount} {t('catalog.optionalProgress')}
                        </p>
                      </div>

                      <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
                        {t(`progressStatus.${progress.status}`)} ({progress.completionPercent}%)
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={pathTitle}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress.completionPercent}
                      className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
                        style={{ width: `${progress.completionPercent}%` }}
                      />
                    </div>

                    {path.learningObjectives.length > 0 ? (
                      <div className="space-y-1 rounded-xl bg-[var(--surface-subtle)] p-3 text-start">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {t('catalog.objectivesTitle')}
                        </p>
                        <ul className="list-disc space-y-0.5 ps-5 text-xs text-[var(--text-secondary)]">
                          {path.learningObjectives.map((objective, idx) => (
                            <li key={`${path.id}-obj-${idx}`}>
                              {resolveLocalizedText(objective, i18n.language)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <ul className="space-y-2">
                      {items.map(({ item, resource, progress: itemProgress, isFavorite }) => {
                        const resourceTitle = resolveLocalizedText(resource.title, i18n.language);
                        return (
                          <li
                            key={resource.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--text-primary)]">
                                  {resourceTitle}
                                </span>
                                {isFavorite ? (
                                  <Star
                                    className="h-4 w-4 text-[var(--brand-text)]"
                                    aria-hidden={true}
                                  />
                                ) : null}
                              </div>
                              <p className="text-xs text-[var(--text-muted)]">
                                {t(`resourceKind.${resource.kind}`)} ·{' '}
                                {item.requirement === 'REQUIRED'
                                  ? t('catalog.requiredLabel')
                                  : t('catalog.optionalLabel')}{' '}
                                · {resource.estimatedMinutes} min ·{' '}
                                {t(`progressStatus.${itemProgress.status}`)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                openResource(resource.id, {
                                  learningPathId: path.id,
                                  returnTo: 'catalog',
                                })
                              }
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                            >
                              <span>{t('catalog.openInReader')}</span>
                              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                );
              })}
            </section>
          ) : null}

          {filteredStandalone.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-start text-lg font-semibold text-[var(--text-primary)]">
                {t('catalog.standaloneSectionTitle')}
              </h2>
              <div className="grid gap-3">
                {filteredStandalone.map(({ resource, progress, isFavorite }) => (
                  <Card key={resource.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1 text-start">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {resolveLocalizedText(resource.title, i18n.language)}
                        </h3>
                        {isFavorite ? (
                          <Star className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {resolveLocalizedText(resource.summary, i18n.language)}
                      </p>
                      {resource.domainIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {resource.domainIds.map((serviceId) => (
                            <span
                              key={`${resource.id}-${serviceId}`}
                              className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                            >
                              {serviceTitleById.get(serviceId) ?? serviceId}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <p className="text-xs text-[var(--text-muted)]">
                        {t(`resourceKind.${resource.kind}`)} · {resource.estimatedMinutes} min ·{' '}
                        {t(`progressStatus.${progress.status}`)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openResource(resource.id, { returnTo: 'catalog' })}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                    >
                      <span>{t('catalog.openInReader')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                    </button>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
