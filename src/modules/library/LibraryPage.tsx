import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  FileJson,
  Pencil,
  Search,
  Star,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { LibraryOverview } from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { useToast } from '../../shared/ui/toast-context';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { readFileAsText, triggerJsonDownload } from '../../shared/utils/file-io';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

type LibraryTabId = 'favorites' | 'notes' | 'backup';

export function LibraryPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();
  const { showToast } = useToast();

  const [overview, setOverview] = useState<LibraryOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<LibraryTabId>('favorites');
  const [favoritesQuery, setFavoritesQuery] = useState('');
  const [notesQuery, setNotesQuery] = useState('');

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteBody, setEditingNoteBody] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [importMode, setImportMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const [pastedJson, setPastedJson] = useState('');
  const [isAdvancedJsonOpen, setIsAdvancedJsonOpen] = useState(false);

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

  const filteredFavorites = useMemo(() => {
    if (!overview) {
      return [];
    }
    const q = favoritesQuery.trim().toLowerCase();
    if (!q) {
      return overview.favorites;
    }
    return overview.favorites.filter(({ entry, resource }) => {
      if (!resource) {
        return entry.resourceId.toLowerCase().includes(q);
      }
      const titleFr = (resource.title.fr ?? '').toLowerCase();
      const titleAr = (resource.title.ar ?? '').toLowerCase();
      const kindLabel = t(`resourceKind.${resource.kind}`).toLowerCase();
      return titleFr.includes(q) || titleAr.includes(q) || kindLabel.includes(q);
    });
  }, [overview, favoritesQuery, t]);

  const filteredNotes = useMemo(() => {
    if (!overview) {
      return [];
    }
    const q = notesQuery.trim().toLowerCase();
    if (!q) {
      return overview.notes;
    }
    return overview.notes.filter(({ entry, resource }) => {
      const noteText = entry.body.toLowerCase();
      const titleFr = (resource?.title.fr ?? '').toLowerCase();
      const titleAr = (resource?.title.ar ?? '').toLowerCase();
      return (
        noteText.includes(q) ||
        titleFr.includes(q) ||
        titleAr.includes(q) ||
        entry.resourceId.toLowerCase().includes(q)
      );
    });
  }, [overview, notesQuery]);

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

  async function handleConfirmDelete(entryId: string, kind: 'favorite' | 'note') {
    setError(null);
    setStatusMessage(null);
    try {
      await service.deleteWorkspaceEntry(entryId);
      setConfirmDeleteId(null);
      if (editingNoteId === entryId) {
        setEditingNoteId(null);
        setEditingNoteBody('');
      }
      showToast({
        message: kind === 'favorite' ? t('toast.favoriteRemoved') : t('toast.noteDeleted'),
        variant: 'info',
      });
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleSaveEditedNote(entryId: string, resourceId: string) {
    setError(null);
    setStatusMessage(null);
    try {
      await service.savePersonalNote({
        id: entryId,
        resourceId,
        body: editingNoteBody,
      });
      setEditingNoteId(null);
      setEditingNoteBody('');
      showToast({ message: t('library.noteUpdatedStatus'), variant: 'success' });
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

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview ? (
        <div className="space-y-5">
          {/* 3 Clean Nurse-First Tabs */}
          <div
            role="tablist"
            aria-label={t('library.tabsLabel')}
            className="flex gap-2 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-[var(--shadow-card)] sm:grid sm:grid-cols-3 sm:overflow-visible"
          >
            <button
              id="library-tab-favorites"
              type="button"
              role="tab"
              aria-selected={activeTab === 'favorites'}
              aria-controls="library-panel-favorites"
              onClick={() => {
                setActiveTab('favorites');
                setConfirmDeleteId(null);
              }}
              className={`flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'favorites'
                  ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Star
                className={`h-4 w-4 shrink-0 ${activeTab === 'favorites' ? 'fill-current' : ''}`}
                aria-hidden={true}
              />
              <span className="sm:truncate">{t('library.tabFavorites')}</span>
              <span className="rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {overview.favorites.length}
              </span>
            </button>

            <button
              id="library-tab-notes"
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              aria-controls="library-panel-notes"
              onClick={() => {
                setActiveTab('notes');
                setConfirmDeleteId(null);
              }}
              className={`flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'notes'
                  ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <StickyNote className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span className="sm:truncate">{t('library.tabNotes')}</span>
              <span className="rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {overview.notes.length}
              </span>
            </button>

            <button
              id="library-tab-backup"
              type="button"
              role="tab"
              aria-selected={activeTab === 'backup'}
              aria-controls="library-panel-backup"
              onClick={() => {
                setActiveTab('backup');
                setConfirmDeleteId(null);
              }}
              className={`flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'backup'
                  ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FileJson className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span className="sm:truncate">{t('library.tabBackup')}</span>
            </button>
          </div>

          {/* TAB 1: Favoris / المفضلة */}
          {activeTab === 'favorites' ? (
            <section
              id="library-panel-favorites"
              role="tabpanel"
              aria-labelledby="library-tab-favorites"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-start">
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 text-[var(--brand-text)]" aria-hidden={true} />
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    {t('library.favoritesTitle')} ({overview.favorites.length})
                  </h2>
                </div>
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
                <>
                  <div className="relative">
                    <label htmlFor="library-favorites-search" className="sr-only">
                      {t('library.searchFavoritesLabel')}
                    </label>
                    <Search
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                      aria-hidden={true}
                    />
                    <input
                      id="library-favorites-search"
                      type="search"
                      value={favoritesQuery}
                      onChange={(event) => setFavoritesQuery(event.target.value)}
                      placeholder={t('library.searchFavoritesPlaceholder')}
                      className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] py-2 ps-10 pe-12 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                    {favoritesQuery.trim().length > 0 ? (
                      <button
                        type="button"
                        aria-label={t('library.clearFilter')}
                        onClick={() => setFavoritesQuery('')}
                        className="absolute end-0 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-4 w-4" aria-hidden={true} />
                      </button>
                    ) : null}
                  </div>

                  {filteredFavorites.length === 0 ? (
                    <Card className="space-y-3 text-start">
                      <p className="text-sm text-[var(--text-secondary)]">
                        {t('library.noFilterResults')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setFavoritesQuery('')}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {t('library.clearFilter')}
                      </button>
                    </Card>
                  ) : (
                    <ul className="space-y-3">
                      {filteredFavorites.map(({ entry, resource, progress }) => {
                        const isConfirming = confirmDeleteId === entry.id;
                        return (
                          <li key={entry.id}>
                            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0 flex-1 space-y-1.5 text-start">
                                <p className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                                  {resource
                                    ? resolveLocalizedText(resource.title, i18n.language)
                                    : `${t('library.unknownResource')} (${entry.resourceId})`}
                                </p>
                                {resource && progress ? (
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                                    <Badge variant="brand">
                                      {t(`resourceKind.${resource.kind}`)}
                                    </Badge>
                                    <Badge
                                      variant={
                                        progress.status === 'COMPLETED'
                                          ? 'success'
                                          : progress.status === 'IN_PROGRESS'
                                            ? 'brand'
                                            : 'neutral'
                                      }
                                    >
                                      {t(`progressStatus.${progress.status}`)}
                                    </Badge>
                                  </div>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {resource ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openResource(resource.id, { returnTo: 'library' })
                                    }
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                                  >
                                    <span>{t('library.openResource')}</span>
                                    <ArrowRight
                                      className="h-3.5 w-3.5 rtl:rotate-180"
                                      aria-hidden={true}
                                    />
                                  </button>
                                ) : null}

                                {isConfirming ? (
                                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--danger-border)]/60 bg-[var(--danger-bg)] px-2.5 py-1">
                                    <span className="text-xs font-semibold text-[var(--danger-text)]">
                                      {t('library.confirmDeletePrompt')}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleConfirmDelete(entry.id, 'favorite')}
                                      className="inline-flex min-h-11 items-center rounded-lg bg-[var(--danger-border)] px-3 py-1.5 text-xs font-semibold text-white"
                                    >
                                      {t('library.confirmDeleteAction')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                                    >
                                      {t('library.cancelDeleteAction')}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(entry.id)}
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                                    <span>{t('library.removeFavorite')}</span>
                                  </button>
                                )}
                              </div>
                            </Card>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>
          ) : null}

          {/* TAB 2: Mes notes / ملاحظاتي */}
          {activeTab === 'notes' ? (
            <section
              id="library-panel-notes"
              role="tabpanel"
              aria-labelledby="library-tab-notes"
              className="space-y-4"
            >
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
                <>
                  <div className="relative">
                    <label htmlFor="library-notes-search" className="sr-only">
                      {t('library.searchNotesLabel')}
                    </label>
                    <Search
                      className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                      aria-hidden={true}
                    />
                    <input
                      id="library-notes-search"
                      type="search"
                      value={notesQuery}
                      onChange={(event) => setNotesQuery(event.target.value)}
                      placeholder={t('library.searchNotesPlaceholder')}
                      className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] py-2 ps-10 pe-12 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                    {notesQuery.trim().length > 0 ? (
                      <button
                        type="button"
                        aria-label={t('library.clearFilter')}
                        onClick={() => setNotesQuery('')}
                        className="absolute end-0 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-4 w-4" aria-hidden={true} />
                      </button>
                    ) : null}
                  </div>

                  {filteredNotes.length === 0 ? (
                    <Card className="space-y-3 text-start">
                      <p className="text-sm text-[var(--text-secondary)]">
                        {t('library.noFilterResults')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setNotesQuery('')}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {t('library.clearFilter')}
                      </button>
                    </Card>
                  ) : (
                    <ul className="space-y-3">
                      {filteredNotes.map(({ entry, resource }) => {
                        const isEditing = editingNoteId === entry.id;
                        const isConfirming = confirmDeleteId === entry.id;

                        return (
                          <li key={entry.id}>
                            <Card className="space-y-3 text-start">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--brand-text)]">
                                  {resource
                                    ? resolveLocalizedText(resource.title, i18n.language)
                                    : `${t('library.unknownResource')} (${entry.resourceId})`}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  {resource ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openResource(resource.id, { returnTo: 'library' })
                                      }
                                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                                    >
                                      <span>{t('library.openResource')}</span>
                                    </button>
                                  ) : null}

                                  {!isEditing ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteId(null);
                                        setEditingNoteId(entry.id);
                                        setEditingNoteBody(entry.body);
                                      }}
                                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                                      <span>{t('library.editNote')}</span>
                                    </button>
                                  ) : null}

                                  {isConfirming ? (
                                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--danger-border)]/60 bg-[var(--danger-bg)] px-2.5 py-1">
                                      <span className="text-xs font-semibold text-[var(--danger-text)]">
                                        {t('library.confirmDeletePrompt')}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void handleConfirmDelete(entry.id, 'note')}
                                        className="inline-flex min-h-11 items-center rounded-lg bg-[var(--danger-border)] px-3 py-1.5 text-xs font-semibold text-white"
                                      >
                                        {t('library.confirmDeleteAction')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                                      >
                                        {t('library.cancelDeleteAction')}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingNoteId(null);
                                        setConfirmDeleteId(entry.id);
                                      }}
                                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                                      <span>{t('library.deleteNote')}</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isEditing ? (
                                <div className="space-y-2.5">
                                  <p className="text-xs text-[var(--text-muted)]">
                                    {t('reader.notesPrivacyWarning')}
                                  </p>
                                  <textarea
                                    rows={3}
                                    aria-label={t('library.editNote')}
                                    value={editingNoteBody}
                                    onChange={(event) => setEditingNoteBody(event.target.value)}
                                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-primary)]"
                                  />
                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleSaveEditedNote(entry.id, entry.resourceId)
                                      }
                                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                                    >
                                      <Check className="h-3.5 w-3.5" aria-hidden={true} />
                                      <span>{t('library.saveEdit')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingNoteId(null);
                                        setEditingNoteBody('');
                                      }}
                                      className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)]"
                                    >
                                      {t('library.cancelEdit')}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                                  {entry.body}
                                </p>
                              )}
                            </Card>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </section>
          ) : null}

          {/* TAB 3: Sauvegarde & Import / النسخ الاحتياطي */}
          {activeTab === 'backup' ? (
            <section
              id="library-panel-backup"
              role="tabpanel"
              aria-labelledby="library-tab-backup"
              className="space-y-4"
            >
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

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] rtl:tracking-normal">
                    {t('library.countsSummary')}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {(
                      [
                        { value: overview.counts.paths, label: t('library.pathsCount') },
                        { value: overview.counts.resources, label: t('library.resourcesCount') },
                        { value: overview.counts.assessments, label: t('library.assessmentsCount') },
                        {
                          value: overview.counts.assessmentAttempts,
                          label: t('library.attemptsCount'),
                        },
                        { value: overview.counts.favorites, label: t('library.favoritesCount') },
                        { value: overview.counts.notes, label: t('library.notesCount') },
                        {
                          value: overview.counts.weeklyPlanItems,
                          label: t('library.plansCount'),
                        },
                        { value: overview.counts.learningEvents, label: t('library.eventsCount') },
                      ] as const
                    ).map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5"
                      >
                        <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                          {tile.value}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{tile.label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => void handleExportJson()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  >
                    <Download
                      className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                      aria-hidden={true}
                    />
                    <span>{t('library.exportButton')}</span>
                  </button>
                </div>

                <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                  <div className="space-y-2">
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">
                      {t('library.importModeLabel')}
                    </span>
                    <div
                      role="group"
                      aria-label={t('library.importModeLabel')}
                      className="flex flex-wrap gap-2"
                    >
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
                    <p className="text-xs text-[var(--text-muted)]">
                      {importMode === 'REPLACE'
                        ? t('library.importModeReplaceHint')
                        : t('library.importModeMergeHint')}
                    </p>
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

                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      aria-expanded={isAdvancedJsonOpen}
                      aria-controls="library-advanced-json-panel"
                      onClick={() => setIsAdvancedJsonOpen((prev) => !prev)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                    >
                      <span>{t('library.advancedJsonToggle')}</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          isAdvancedJsonOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden={true}
                      />
                    </button>

                    {isAdvancedJsonOpen ? (
                      <form
                        id="library-advanced-json-panel"
                        onSubmit={(event) => void handlePasteImport(event)}
                        className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 p-4"
                      >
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
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                        <button
                          type="submit"
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
                        >
                          <Upload className="h-4 w-4 shrink-0" aria-hidden={true} />
                          <span>{t('library.importPasteButton')}</span>
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </Card>
            </section>
          ) : null}
        </div>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
