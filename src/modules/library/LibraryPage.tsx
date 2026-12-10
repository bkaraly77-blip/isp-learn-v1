import {
  ArrowRight,
  BookOpen,
  Download,
  FileJson,
  Star,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { LibraryOverview } from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { readFileAsText, triggerJsonDownload } from '../../shared/utils/file-io';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export function LibraryPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();

  const [overview, setOverview] = useState<LibraryOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const [pastedJson, setPastedJson] = useState('');

  useEffect(() => {
    let active = true;

    void service
      .getLibraryOverview()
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

  async function runJsonImport(rawJson: string) {
    setError(null);
    setStatusMessage(null);
    if (rawJson.trim().length === 0) {
      setError({ message: t('library.importEmptyInput'), details: [] });
      return;
    }

    try {
      const summary = await service.importBackupJson(rawJson, importMode);
      setPastedJson('');
      setStatusMessage(
        `${t('library.importSuccess')} (${summary.totalRecordsImported} ${t('library.importRecordsCount')})`,
      );
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleFileImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const rawJson = await readFileAsText(file);
      await runJsonImport(rawJson);
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericRead')));
    } finally {
      event.target.value = '';
    }
  }

  async function handlePasteImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runJsonImport(pastedJson);
  }

  async function handleExportJson() {
    setError(null);
    setStatusMessage(null);
    try {
      const { json, filename } = await service.exportBackupJson();
      triggerJsonDownload(json, filename);
      setStatusMessage(t('library.exportSuccess'));
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericRead')));
    }
  }

  async function handleRemoveFavorite(entryId: string) {
    setError(null);
    setStatusMessage(null);
    try {
      await service.deleteWorkspaceEntry(entryId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleDeleteNote(entryId: string) {
    setError(null);
    setStatusMessage(null);
    try {
      await service.deleteWorkspaceEntry(entryId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('library.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('library.intro')}
        </p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}

      {isLoading && !overview ? (
        <Card>
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {t('status.loading')}
          </p>
        </Card>
      ) : null}

      {overview ? (
        <>
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-start">
              <Star className="h-5 w-5 text-[var(--brand-text)]" aria-hidden={true} />
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {t('library.favoritesTitle')} ({overview.favorites.length})
              </h2>
            </div>

            {overview.favorites.length === 0 ? (
              <HonestStateCard
                icon={BookOpen}
                badge={t('status.localActiveBadge')}
                title={t('library.emptyFavoritesTitle')}
                description={t('library.emptyFavoritesDescription')}
                variant="local"
              >
                <button
                  type="button"
                  onClick={() => navigate('catalog')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                >
                  <span>{t('library.browseCatalog')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
                </button>
              </HonestStateCard>
            ) : (
              <ul className="space-y-3">
                {overview.favorites.map(({ entry, resource, progress }) => (
                  <li key={entry.id}>
                    <Card className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1 text-start">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {resource
                            ? resolveLocalizedText(resource.title, i18n.language)
                            : `${t('library.unknownResource')} (${entry.resourceId})`}
                        </p>
                        {resource && progress ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            {t(`resourceKind.${resource.kind}`)} ·{' '}
                            {t(`progressStatus.${progress.status}`)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {resource ? (
                          <button
                            type="button"
                            onClick={() =>
                              openResource(resource.id, { returnTo: 'library' })
                            }
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                          >
                            <span>{t('library.openResource')}</span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => void handleRemoveFavorite(entry.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                          <span>{t('library.removeFavorite')}</span>
                        </button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2 text-start">
              <StickyNote className="h-5 w-5 text-[var(--brand-text)]" aria-hidden={true} />
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {t('library.notesTitle')} ({overview.notes.length})
              </h2>
            </div>

            {overview.notes.length === 0 ? (
              <Card>
                <div className="space-y-1 text-start">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('library.emptyNotesTitle')}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {t('library.emptyNotesDescription')}
                  </p>
                </div>
              </Card>
            ) : (
              <ul className="space-y-3">
                {overview.notes.map(({ entry, resource }) => (
                  <li key={entry.id}>
                    <Card className="space-y-3 text-start">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--brand-text)]">
                          {resource
                            ? resolveLocalizedText(resource.title, i18n.language)
                            : `${t('library.unknownResource')} (${entry.resourceId})`}
                        </span>
                        <div className="flex items-center gap-2">
                          {resource ? (
                            <button
                              type="button"
                              onClick={() =>
                                openResource(resource.id, { returnTo: 'library' })
                              }
                              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                            >
                              <span>{t('library.openResource')}</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(entry.id)}
                            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                            <span>{t('library.deleteNote')}</span>
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-line text-sm text-[var(--text-primary)]">
                        {entry.body}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Card className="space-y-5 text-start">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                <FileJson className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                  {t('library.backupTitle')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('library.backupDescription')}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                {t('library.countsSummary')}
              </p>
              <p className="mt-1">
                {overview.counts.paths} {t('library.pathsCount')} · {overview.counts.resources}{' '}
                {t('library.resourcesCount')} · {overview.counts.assessments}{' '}
                {t('library.assessmentsCount')} · {overview.counts.assessmentAttempts}{' '}
                {t('library.attemptsCount')} · {overview.counts.learningEvents}{' '}
                {t('library.eventsCount')} · {overview.counts.favorites}{' '}
                {t('library.favoritesCount')} · {overview.counts.notes}{' '}
                {t('library.notesCount')} · {overview.counts.weeklyPlanItems}{' '}
                {t('library.plansCount')}
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              >
                <Download className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                <span>{t('library.exportButton')}</span>
              </button>
            </div>

            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
              <div className="space-y-2">
                <span className="block text-sm font-semibold text-[var(--text-primary)]">
                  {t('library.importModeLabel')}
                </span>
                <div role="group" aria-label={t('library.importModeLabel')} className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={importMode === 'REPLACE'}
                    onClick={() => setImportMode('REPLACE')}
                    className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                      importMode === 'REPLACE'
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t('library.importModeReplace')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={importMode === 'MERGE'}
                    onClick={() => setImportMode('MERGE')}
                    className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                      importMode === 'MERGE'
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t('library.importModeMerge')}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="library-json-file-input"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  {t('library.importFileLabel')}
                </label>
                <input
                  id="library-json-file-input"
                  type="file"
                  accept=".json,application/json"
                  onChange={(event) => void handleFileImport(event)}
                  className="block min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <form onSubmit={(event) => void handlePasteImport(event)} className="space-y-2.5">
                <label
                  htmlFor="library-json-paste-input"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  {t('library.importPasteLabel')}
                </label>
                <textarea
                  id="library-json-paste-input"
                  rows={4}
                  value={pastedJson}
                  onChange={(event) => setPastedJson(event.target.value)}
                  placeholder={t('library.importPastePlaceholder')}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
                >
                  <Upload className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span>{t('library.importPasteButton')}</span>
                </button>
              </form>
            </div>
          </Card>
        </>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
