import { ArrowLeft, ArrowRight, FolderInput, Search, ShieldCheck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type {
  LocalSearchCorpus,
  LocalSearchItemKind,
  LocaleCode,
} from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

const SEARCH_FILTERS: readonly (LocalSearchItemKind | 'ALL')[] = [
  'ALL',
  'LEARNING_PATH',
  'RESOURCE',
  'ASSESSMENT',
  'NOTE',
];

export function SearchPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource, openAssessment } = useRouter();
  const { service, revision } = useAppServices();

  const [corpus, setCorpus] = useState<LocalSearchCorpus | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<LocalSearchItemKind | 'ALL'>('ALL');
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void service
      .getLocalSearchCorpus()
      .then((result) => {
        if (active) {
          setError(null);
          setCorpus(result);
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

  const locale: LocaleCode = i18n.language === 'ar' ? 'ar' : 'fr';

  const hasCorpusContent =
    corpus !== null &&
    (corpus.paths.length > 0 ||
      corpus.resources.length > 0 ||
      corpus.assessments.length > 0 ||
      corpus.notes.length > 0);

  const trimmedQuery = query.trim();

  const results = useMemo(() => {
    if (!corpus || trimmedQuery.length === 0) {
      return [];
    }
    return service.searchLocalCorpus(trimmedQuery, corpus, { kindFilter, locale });
  }, [service, corpus, trimmedQuery, kindFilter, locale]);

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('catalog')}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
          <span>{t('a11y.backToPrevious')}</span>
        </button>
      </div>

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('search.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('search.intro')}
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-4 py-3 text-start text-xs text-[var(--quiet-notice-text)]">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--quiet-notice-icon)]"
          aria-hidden={true}
        />
        <p className="font-medium leading-relaxed">{t('search.privacyBanner')}</p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {isLoading && !corpus ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {corpus && !hasCorpusContent ? (
        <HonestStateCard
          icon={Search}
          badge={t('status.localActiveBadge')}
          title={t('search.emptyCatalogTitle')}
          description={t('search.emptyCatalogDescription')}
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

      {corpus && hasCorpusContent ? (
        <>
          <Card className="space-y-4 text-start">
            <div className="space-y-2">
              <label
                htmlFor="local-search-input"
                className="block text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('search.inputLabel')}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden={true}
                  />
                  <input
                    id="local-search-input"
                    type="search"
                    autoComplete="off"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('search.inputPlaceholder')}
                    className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2.5 ps-10 pe-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
                {query.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  >
                    <X className="h-4 w-4" aria-hidden={true} />
                    <span>{t('search.clearButton')}</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div
              role="group"
              aria-label={t('search.filters.ALL')}
              className="flex flex-wrap gap-2"
            >
              {SEARCH_FILTERS.map((filterKey) => {
                const isSelected = kindFilter === filterKey;
                return (
                  <button
                    key={filterKey}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setKindFilter(filterKey)}
                    className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t(`search.filters.${filterKey}`)}
                  </button>
                );
              })}
            </div>
          </Card>

          {trimmedQuery.length === 0 ? (
            <Card className="space-y-1 text-start">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('search.promptTitle')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {t('search.promptDescription')}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              <p
                role="status"
                aria-live="polite"
                className="text-start text-xs font-semibold tabular-nums text-[var(--text-secondary)]"
              >
                {results.length} {t('search.resultsCount')}
              </p>

              {results.length === 0 ? (
                <Card className="space-y-1 text-start">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('search.noResultsTitle')}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t('search.noResultsDescription')}
                  </p>
                </Card>
              ) : (
                <ul className="space-y-3">
                  {results.map((result) => (
                    <li key={result.id}>
                      <Card className="flex flex-wrap items-center justify-between gap-3 text-start">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="brand">
                              {t(`search.filters.${result.kind}`)}
                            </Badge>
                            {result.resourceKind ? (
                              <span className="text-[var(--text-muted)]">
                                {t(`resourceKind.${result.resourceKind}`)}
                              </span>
                            ) : null}
                            {result.assessmentFormat ? (
                              <span className="text-[var(--text-muted)]">
                                {t(`assessments.formats.${result.assessmentFormat}`)}
                              </span>
                            ) : null}
                          </div>

                          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                            {resolveLocalizedText(result.title, i18n.language)}
                          </h2>

                          {result.snippet ? (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {result.snippet}
                            </p>
                          ) : null}
                        </div>

                        {result.kind === 'ASSESSMENT' && result.assessmentId ? (
                          <button
                            type="button"
                            onClick={() =>
                              openAssessment(result.assessmentId, { returnTo: 'search' })
                            }
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                          >
                            <span>{t('search.openAssessmentAction')}</span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                          </button>
                        ) : result.resourceId ? (
                          <button
                            type="button"
                            onClick={() =>
                              openResource(result.resourceId!, {
                                ...(result.learningPathId
                                  ? { learningPathId: result.learningPathId }
                                  : {}),
                                returnTo: 'search',
                              })
                            }
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                          >
                            <span>{t('search.openAction')}</span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate('catalog')}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                          >
                            <span>{t('search.openAction')}</span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                          </button>
                        )}
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
