import {
  BookOpen,
  Calendar,
  CloudOff,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import {
  filterWatchItems,
  isVerifiableWatchSourceUrl,
  mergeHospitalServiceDomains,
  type WatchOverview,
} from '../../core/application';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import {
  formatColonLabel,
  formatLocaleDate,
  formatLocaleDateTime,
} from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export function ScientificWatchPage() {
  const { t, i18n } = useTranslation();
  const { watchService, revision, notifyDataChanged } = useAppServices();
  const isOnline = useOnlineStatus();

  const [overview, setOverview] = useState<WatchOverview | null>(null);
  const [selectedDomainId, setSelectedDomainId] = useState<string>('ALL');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const initialAutoSyncTriggeredRef = useRef(false);

  const loadOverview = useCallback(async () => {
    try {
      const nextOverview = await watchService.getOverview();
      setOverview(nextOverview);
      setError(null);
    } catch (err: unknown) {
      setError(formatUiError(err, t('scientificWatch.genericLoadError')));
    } finally {
      setIsLoading(false);
    }
  }, [watchService, t]);

  useEffect(() => {
    let active = true;

    void watchService
      .getOverview()
      .then(async (nextOverview) => {
        if (!active) {
          return;
        }
        if (
          !initialAutoSyncTriggeredRef.current &&
          nextOverview.remoteMode === 'REMOTE_SUPABASE' &&
          isOnline &&
          nextOverview.items.length === 0 &&
          nextOverview.lastSyncedAt === null
        ) {
          initialAutoSyncTriggeredRef.current = true;
          setIsRefreshing(true);
          try {
            const refreshResult = await watchService.refreshFromRemote();
            if (!active) {
              return;
            }
            const refreshedOverview = await watchService.getOverview();
            if (active) {
              setOverview(refreshedOverview);
              if (refreshResult.status === 'ERROR') {
                setError({
                  message:
                    refreshResult.errorMessage ?? t('scientificWatch.genericRefreshError'),
                  code: refreshResult.errorCode,
                  details: [],
                });
              } else {
                setError(null);
              }
            }
          } catch (err: unknown) {
            if (active) {
              setOverview(nextOverview);
              setError(formatUiError(err, t('scientificWatch.genericRefreshError')));
            }
          } finally {
            if (active) {
              setIsRefreshing(false);
            }
          }
          return;
        }

        setOverview(nextOverview);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(formatUiError(err, t('scientificWatch.genericLoadError')));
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
  }, [watchService, revision, isOnline, t]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) {
      return;
    }

    setIsRefreshing(true);
    setError(null);
    setStatusMessage(null);

    try {
      const result = await watchService.refreshFromRemote();
      await loadOverview();

      if (result.status === 'SYNCED') {
        notifyDataChanged();
        if (result.upsertedCount === 0 && result.removedCount === 0) {
          setStatusMessage(t('scientificWatch.refreshUpToDate'));
        } else {
          setStatusMessage(t('scientificWatch.refreshSuccess'));
        }
      } else if (result.status === 'OFFLINE') {
        setStatusMessage(t('scientificWatch.refreshOfflineNotice'));
      } else if (result.status === 'ERROR') {
        setError({
          message: result.errorMessage ?? t('scientificWatch.genericRefreshError'),
          code: result.errorCode,
          details: [],
        });
      }
    } catch (err: unknown) {
      setError(formatUiError(err, t('scientificWatch.genericRefreshError')));
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, watchService, loadOverview, notifyDataChanged, t]);

  const mergedDomains = useMemo(
    () => mergeHospitalServiceDomains(overview?.domains ?? []),
    [overview?.domains],
  );

  const domainMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const domain of mergedDomains) {
      map.set(domain.id, resolveLocalizedText(domain.title, i18n.language));
    }
    return map;
  }, [mergedDomains, i18n.language]);

  const filterDomains = useMemo(() => {
    if (!overview || overview.items.length === 0) {
      return [];
    }
    const activeIds = new Set<string>();
    for (const item of overview.items) {
      for (const domainId of item.domainIds) {
        activeIds.add(domainId);
      }
    }
    return mergedDomains.filter((domain) => activeIds.has(domain.id));
  }, [overview, mergedDomains]);

  const filteredItems = useMemo(() => {
    if (!overview) {
      return [];
    }
    return filterWatchItems(overview.items, {
      domainId: selectedDomainId,
      sourceName: selectedSource,
      query: searchTerm,
    });
  }, [overview, selectedDomainId, selectedSource, searchTerm]);

  const hasCachedItems = overview !== null && overview.items.length > 0;
  const isRemoteConfigured = overview?.remoteMode === 'REMOTE_SUPABASE';

  const refreshButton = isRemoteConfigured ? (
    <button
      type="button"
      onClick={() => void handleRefresh()}
      disabled={!isOnline || isRefreshing}
      aria-busy={isRefreshing}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <RefreshCw
        className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
        aria-hidden={true}
      />
      <span>
        {isRefreshing ? t('scientificWatch.refreshingButton') : t('scientificWatch.refreshButton')}
      </span>
    </button>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 text-start">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {t('scientificWatch.title')}
          </h1>
          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            {t('scientificWatch.intro')}
          </p>
        </div>
        {hasCachedItems ? refreshButton : null}
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && !hasCachedItems ? (
        <HonestStateCard
          icon={!isRemoteConfigured ? CloudOff : !isOnline ? WifiOff : Newspaper}
          badge={
            !isRemoteConfigured
              ? t('status.localActiveBadge')
              : !isOnline
                ? t('scientificWatch.emptyOfflineBadge')
                : t('scientificWatch.connectedReadyBadge')
          }
          title={
            !isRemoteConfigured
              ? t('scientificWatch.emptyLocalTitle')
              : !isOnline
                ? t('scientificWatch.emptyOfflineTitle')
                : t('scientificWatch.emptyRemoteTitle')
          }
          description={
            !isRemoteConfigured
              ? t('scientificWatch.emptyLocalDescription')
              : !isOnline
                ? t('scientificWatch.emptyOfflineDescription')
                : t('scientificWatch.emptyRemoteDescription')
          }
          variant={isRemoteConfigured ? 'connected' : 'local'}
        >
          {isRemoteConfigured ? <div className="flex flex-wrap gap-3">{refreshButton}</div> : null}
        </HonestStateCard>
      ) : null}

      {overview && hasCachedItems ? (
        <>
          <Card className="space-y-3 text-start">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {!isOnline ? (
                  <Badge variant="notice">
                    <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>{t('scientificWatch.offlineCacheBadge')}</span>
                  </Badge>
                ) : (
                  <Badge variant="brand">
                    <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>
                      {isRemoteConfigured
                        ? t('scientificWatch.connectedReadyBadge')
                        : t('status.localActiveBadge')}
                    </span>
                  </Badge>
                )}
              </div>

              <p className="text-xs tabular-nums text-[var(--text-muted)]">
                {t('scientificWatch.lastUpdatedLabel')}{' '}
                <span className="font-medium text-[var(--text-secondary)]">
                  {overview.lastSyncedAt
                    ? formatLocaleDateTime(overview.lastSyncedAt, i18n.language, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                    : t('scientificWatch.neverSynced')}
                </span>
              </p>
            </div>

            {!isOnline ? (
              <p className="text-sm text-[var(--text-secondary)]">
                {t('scientificWatch.offlineCacheNotice')}
              </p>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div className="space-y-2 text-start">
              <label
                htmlFor="watch-filter-input"
                className="block text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('scientificWatch.searchLabel')}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden={true}
                />
                <input
                  id="watch-filter-input"
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t('scientificWatch.searchPlaceholder')}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2.5 ps-10 pe-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t('scientificWatch.noSearchHistoryNotice')}
              </p>
            </div>

            {filterDomains.length > 0 ? (
              <div className="space-y-2 text-start">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('scientificWatch.domainFilterLabel')}
                </p>
                <div
                  className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                  role="group"
                  aria-label={t('scientificWatch.domainFilterLabel')}
                >
                  <button
                    type="button"
                    aria-pressed={selectedDomainId === 'ALL'}
                    onClick={() => setSelectedDomainId('ALL')}
                    className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      selectedDomainId === 'ALL'
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t('scientificWatch.allDomains')}
                  </button>
                  {filterDomains.map((domain) => {
                    const isActive = selectedDomainId === domain.id;
                    return (
                      <button
                        key={domain.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setSelectedDomainId(domain.id)}
                        className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          isActive
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {resolveLocalizedText(domain.title, i18n.language)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {overview.sources.length > 0 ? (
              <div className="space-y-2 text-start">
                <label
                  htmlFor="watch-source-filter"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  {t('scientificWatch.sourceFilterLabel')}
                </label>
                <select
                  id="watch-source-filter"
                  value={selectedSource}
                  onChange={(event) => setSelectedSource(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)] sm:max-w-xs"
                >
                  <option value="ALL">{t('scientificWatch.allSources')}</option>
                  {overview.sources.map((sourceName) => (
                    <option key={sourceName} value={sourceName}>
                      {sourceName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <p aria-live="polite" className="text-start text-xs font-medium tabular-nums text-[var(--text-muted)]">
              {filteredItems.length} {t('scientificWatch.resultsCount')}
            </p>
          </Card>

          {filteredItems.length === 0 ? (
            <Card>
              <p className="text-start text-sm text-[var(--text-secondary)]">
                {t('scientificWatch.noFilterResults')}
              </p>
            </Card>
          ) : (
            <section
              aria-label={t('scientificWatch.listSectionTitle')}
              className="space-y-4"
            >
              <h2 className="text-start text-lg font-semibold text-[var(--text-primary)]">
                {t('scientificWatch.listSectionTitle')}
              </h2>

              {filteredItems.map((item) => {
                const title = resolveLocalizedText(item.title, i18n.language);
                const summary = resolveLocalizedText(item.summary, i18n.language);
                const hasValidUrl =
                  typeof item.sourceUrl === 'string' && isVerifiableWatchSourceUrl(item.sourceUrl);

                return (
                  <Card key={item.id} className="space-y-3 text-start">
                    <article className="space-y-3">
                      <div className="space-y-1.5">
                        <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">
                          {title}
                        </h3>
                        <p className="break-words text-sm leading-relaxed text-[var(--text-secondary)]">
                          {summary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-muted)]">
                        <span className="break-words">
                          <strong className="font-semibold text-[var(--text-secondary)]">
                            {formatColonLabel(t('scientificWatch.sourceLabel'), i18n.language)}
                          </strong>{' '}
                          {item.sourceName}
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                          <span>{t('scientificWatch.publishedOnLabel')}</span>
                          <time dateTime={item.publishedAt}>
                            {formatLocaleDate(item.publishedAt, i18n.language)}
                          </time>
                        </span>
                      </div>

                      {item.domainIds.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {item.domainIds.map((domainId) => (
                            <Badge key={domainId} variant="neutral">
                              {domainMap.get(domainId) ?? domainId}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      {hasValidUrl && item.sourceUrl ? (
                        <div className="space-y-1 border-t border-[var(--border-subtle)] pt-3">
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-text)] hover:border-[var(--brand-primary)]"
                          >
                            <span>{t('scientificWatch.openSourceLink')}</span>
                            <ExternalLink
                              className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
                              aria-hidden={true}
                            />
                          </a>
                          <p className="text-xs text-[var(--text-muted)]">
                            {isOnline
                              ? t('scientificWatch.externalLinkNotice')
                              : t('scientificWatch.externalLinkOfflineHint')}
                          </p>
                        </div>
                      ) : null}
                    </article>
                  </Card>
                );
              })}
            </section>
          )}
        </>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
