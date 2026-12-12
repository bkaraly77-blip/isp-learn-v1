import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  ListTree,
  Play,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { ResourceReaderData } from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import {
  resolveLocalizedResourceContent,
  resolveLocalizedText,
} from '../../shared/utils/localized-text';
import { StructuredContentRenderer } from './StructuredContentRenderer';

function isSafeHttpUrl(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ContentReaderPage() {
  const { t, i18n } = useTranslation();
  const { params, navigate, openAssessment, openAiAssistant } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();

  const [data, setData] = useState<ResourceReaderData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [noteBody, setNoteBody] = useState('');
  const [scrollPercentInput, setScrollPercentInput] = useState<number>(25);

  const resourceId = params.resourceId ?? '';
  const learningPathId = params.learningPathId;
  const targetSectionId = params.sectionId;

  useEffect(() => {
    let active = true;
    if (!resourceId) {
      return undefined;
    }

    void service
      .getResourceReaderData(resourceId, learningPathId)
      .then((result) => {
        if (!active) {
          return;
        }
        setError(null);
        setData(result);
        if (result?.readingPosition) {
          setScrollPercentInput(result.readingPosition.scrollPercent);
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
  }, [service, resourceId, learningPathId, revision, t]);

  useEffect(() => {
    if (!targetSectionId || !data || typeof document === 'undefined') {
      return;
    }
    const element = document.getElementById(`section-${targetSectionId}`);
    if (!element || typeof element.scrollIntoView !== 'function') {
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  }, [targetSectionId, data]);

  async function handleProgressAction(action: 'START' | 'COMPLETE' | 'RESET') {
    if (!data) {
      return;
    }
    setError(null);
    setStatusMessage(null);
    try {
      await service.markResourceStatus({
        resourceId: data.resource.id,
        ...(learningPathId ? { learningPathId } : {}),
        action,
      });
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleToggleFavorite() {
    if (!data) {
      return;
    }
    setError(null);
    setStatusMessage(null);
    try {
      await service.toggleFavorite(data.resource.id);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleSaveReadingPosition(percent: number, sectionId?: string) {
    if (!data) {
      return;
    }
    setError(null);
    setStatusMessage(null);
    try {
      await service.updateReadingPosition({
        resourceId: data.resource.id,
        ...(sectionId ? { sectionId } : {}),
        scrollPercent: percent,
      });
      setScrollPercentInput(percent);
      setStatusMessage(t('reader.positionSavedStatus'));
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleSaveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) {
      return;
    }
    setError(null);
    setStatusMessage(null);
    try {
      await service.savePersonalNote({
        resourceId: data.resource.id,
        body: noteBody,
      });
      setNoteBody('');
      setStatusMessage(t('reader.noteSavedStatus'));
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleDeleteNote(noteId: string) {
    setError(null);
    setStatusMessage(null);
    try {
      await service.deleteWorkspaceEntry(noteId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  if (resourceId && isLoading && !data) {
    return (
      <div className="space-y-6">
        <h1 className="text-start text-2xl font-bold text-[var(--text-primary)]">
          {t('status.loading')}
        </h1>
      </div>
    );
  }

  if (!resourceId || !data) {
    return (
      <div className="space-y-6">
        <h1 className="text-start text-2xl font-bold text-[var(--text-primary)]">
          {t('reader.notFoundTitle')}
        </h1>
        {error ? (
          <StatusAlert variant="error" message={error.message} details={error.details} />
        ) : null}
        <HonestStateCard
          icon={FileText}
          badge={t('status.localActiveBadge')}
          title={t('reader.notFoundTitle')}
          description={t('reader.notFoundDescription')}
          variant="local"
        >
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
            <span>{t('reader.backToCatalog')}</span>
          </button>
        </HonestStateCard>
      </div>
    );
  }

  const {
    resource,
    content,
    readingPosition,
    progress,
    isFavorite,
    notes,
    learningPath,
    linkedAssessments,
  } = data;
  const resolvedContent = content
    ? resolveLocalizedResourceContent(content, i18n.language)
    : null;
  const sortedSections = resolvedContent
    ? [...resolvedContent.sections].sort((a, b) => a.order - b.order)
    : [];

  function scrollToSection(sectionId: string) {
    if (typeof document === 'undefined') {
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const element = document.getElementById(`section-${sectionId}`);
    element?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 font-semibold text-[var(--brand-text)]">
            {t(`resourceKind.${resource.kind}`)}
          </span>
          <span>
            {resource.estimatedMinutes} min · {t('reader.versionLabel')} {resource.version}
          </span>
          {resource.status === 'UPDATE_NEEDED' ? (
            <span className="rounded-full border border-[var(--notice-border)] bg-[var(--notice-bg)] px-2.5 py-0.5 font-semibold text-[var(--notice-text)]">
              {t('status.updateNeededBadge')}
            </span>
          ) : null}
          {learningPath ? (
            <span>· {resolveLocalizedText(learningPath.title, i18n.language)}</span>
          ) : null}
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {resolveLocalizedText(resource.title, i18n.language)}
        </h1>

        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {resolveLocalizedText(resource.summary, i18n.language)}
        </p>
      </div>

      <NonClinicalNotice compact={true} />

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-start">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('reader.progressSectionTitle')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t('reader.progressSeparateHint')}
            </p>
          </div>
          <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
            {t(`progressStatus.${progress.status}`)} ({progress.completionPercent}%)
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleProgressAction('START')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('reader.markStarted')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleProgressAction('COMPLETE')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('reader.markCompleted')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleProgressAction('RESET')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('reader.resetProgress')}</span>
          </button>

          <button
            type="button"
            aria-pressed={isFavorite}
            onClick={() => void handleToggleFavorite()}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium ${
              isFavorite
                ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
            }`}
          >
            <Star className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>
              {isFavorite ? t('reader.removeFavorite') : t('reader.addFavorite')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openAiAssistant(data.resource.id)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <Bot className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
            <span>{t('reader.askAiAboutResource')}</span>
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-start">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('reader.readingPositionTitle')}
            </h2>
          </div>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {readingPosition
              ? `${t('reader.readingPositionCurrent')} ${readingPosition.scrollPercent}%${
                  readingPosition.sectionId ? ` (${readingPosition.sectionId})` : ''
                }`
              : t('reader.readingPositionEmpty')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="reading-position-range"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            {scrollPercentInput}%
          </label>
          <input
            id="reading-position-range"
            type="range"
            min={0}
            max={100}
            step={5}
            value={scrollPercentInput}
            onChange={(event) => setScrollPercentInput(Number(event.target.value))}
            className="min-h-11 min-w-40 flex-1 accent-[var(--brand-primary)]"
          />
          <button
            type="button"
            onClick={() =>
              void handleSaveReadingPosition(scrollPercentInput, readingPosition?.sectionId)
            }
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden={true} />
            <span>{t('reader.savePositionHere')}</span>
          </button>
        </div>
      </Card>

      {resource.learningObjectives.length > 0 ? (
        <Card className="space-y-2 text-start">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('reader.objectivesTitle')}
          </h2>
          <ul className="list-disc space-y-1 ps-5 text-sm text-[var(--text-secondary)]">
            {resource.learningObjectives.map((objective, idx) => (
              <li key={`obj-${idx}`}>{resolveLocalizedText(objective, i18n.language)}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-4 text-start">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {t('reader.contentSectionTitle')}
        </h2>

        {sortedSections.length > 1 ? (
          <nav
            aria-label={t('reader.tocLabel')}
            className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <ListTree className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>{t('reader.tocLabel')}</span>
            </div>
            <ol className="flex flex-wrap gap-2">
              {sortedSections.map((section, idx) => (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(section.id)}
                    className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  >
                    {idx + 1}. {section.heading}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        {!resolvedContent || sortedSections.length === 0 ? (
          <p className="rounded-xl bg-[var(--surface-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            {t('reader.contentMissingNotice')}
          </p>
        ) : (
          <div className="space-y-5">
            {sortedSections.map((section, index) => {
              const sectionPercent = Math.min(
                100,
                Math.round(((index + 1) / sortedSections.length) * 100),
              );
              return (
                <article
                  id={`section-${section.id}`}
                  key={section.id}
                  className="space-y-3 border-b border-[var(--border-subtle)] pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {section.heading}
                    </h3>
                    <button
                      type="button"
                      onClick={() => void handleSaveReadingPosition(sectionPercent, section.id)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)]"
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden={true} />
                      <span>{t('reader.saveSectionMarker')}</span>
                    </button>
                  </div>
                  <StructuredContentRenderer markdown={section.bodyMarkdown} />
                </article>
              );
            })}
          </div>
        )}

        {resolvedContent && resolvedContent.keyTakeaways.length > 0 ? (
          <div className="space-y-2 rounded-xl bg-[var(--surface-subtle)] p-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('reader.keyTakeawaysTitle')}
            </h3>
            <ul className="list-disc space-y-1 ps-5 text-sm text-[var(--text-secondary)]">
              {resolvedContent.keyTakeaways.map((takeaway, idx) => (
                <li key={`takeaway-${idx}`}>{takeaway}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {resolvedContent && resolvedContent.references.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('reader.referencesTitle')}
            </h3>
            <ul className="list-disc space-y-1.5 ps-5 text-xs text-[var(--text-muted)]">
              {resolvedContent.references.map((ref) => (
                <li key={ref.id}>
                  <span>
                    {ref.citation}
                    {ref.year ? ` (${ref.year})` : ''}
                  </span>
                  {isSafeHttpUrl(ref.url) ? (
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ms-2 inline-flex items-center gap-1 font-medium text-[var(--brand-text)] underline"
                    >
                      <span>{t('reader.externalReferenceLabel')}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden={true} />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      {linkedAssessments.length > 0 ? (
        <Card className="space-y-3 text-start">
          <div className="flex items-center gap-2">
            <ClipboardCheck
              className="h-5 w-5 shrink-0 text-[var(--brand-text)]"
              aria-hidden={true}
            />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('reader.linkedAssessmentsTitle')}
            </h2>
          </div>
          <ul className="space-y-2">
            {linkedAssessments.map((assessment) => (
              <li
                key={assessment.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {resolveLocalizedText(assessment.title, i18n.language)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t(`assessments.formats.${assessment.format}`)} · {assessment.questions.length}{' '}
                    {assessment.questions.length > 1
                      ? t('assessments.questionsWord')
                      : t('assessments.questionWord')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openAssessment(assessment.id, { returnTo: 'content-reader' })
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                >
                  <span>{t('reader.openAssessment')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-4 text-start">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('reader.notesTitle')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{t('reader.notesPrivacyWarning')}</p>
        </div>

        <form onSubmit={(event) => void handleSaveNote(event)} className="space-y-3">
          <label
            htmlFor="reader-note-input"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            {t('reader.noteLabel')}
          </label>
          <textarea
            id="reader-note-input"
            rows={3}
            value={noteBody}
            onChange={(event) => setNoteBody(event.target.value)}
            placeholder={t('reader.notePlaceholder')}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <span>{t('reader.saveNote')}</span>
          </button>
        </form>

        {notes.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">{t('reader.emptyNotes')}</p>
        ) : (
          <ul className="space-y-2">
            {notes.map((note) => (
              <li
                key={note.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
              >
                <p className="min-w-0 flex-1 whitespace-pre-line text-sm text-[var(--text-primary)]">
                  {note.body}
                </p>
                <button
                  type="button"
                  aria-label={t('reader.deleteNote')}
                  onClick={() => void handleDeleteNote(note.id)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--danger-text)]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden={true} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
