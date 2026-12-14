import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Bot,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Lightbulb,
  ListTree,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  Star,
  StickyNote,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { ResourceReaderData } from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { useToast } from '../../shared/ui/toast-context';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { getCurrentIsoWeek } from '../../shared/utils/iso-week';
import {
  resolveLocalizedResourceContent,
  resolveLocalizedText,
} from '../../shared/utils/localized-text';
import { extractExpressSummary } from './markdown-blocks';
import {
  StructuredContentRenderer,
  type ReaderFontSize,
} from './StructuredContentRenderer';

export const READER_FONT_SIZE_STORAGE_KEY = 'isp-learn:reader-font-size';

function readStoredFontSize(): ReaderFontSize {
  try {
    const stored = window.localStorage.getItem(READER_FONT_SIZE_STORAGE_KEY);
    if (stored === 'sm' || stored === 'md' || stored === 'lg') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'md';
}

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
  const { showToast } = useToast();

  const [data, setData] = useState<ResourceReaderData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<ReaderFontSize>(() => readStoredFontSize());

  const [isTocOpen, setIsTocOpen] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteBody, setEditingNoteBody] = useState('');

  const [liveScrollPercent, setLiveScrollPercent] = useState<number | null>(null);
  const [isScheduledThisWeek, setIsScheduledThisWeek] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const lastSavedPercentRef = useRef<number>(0);

  const resourceId = params.resourceId ?? '';
  const learningPathId = params.learningPathId;
  const targetSectionId = params.sectionId;
  const currentWeekIso = getCurrentIsoWeek();

  useEffect(() => {
    let active = true;
    if (!resourceId) {
      return undefined;
    }

    void Promise.all([
      service.getResourceReaderData(resourceId, learningPathId),
      service.getWeeklyPlanOverview(currentWeekIso).catch(() => null),
    ])
      .then(([result, weeklyOverview]) => {
        if (!active) {
          return;
        }
        setError(null);
        setData(result);
        setIsSummaryOpen(false);
        setIsScheduledThisWeek(
          weeklyOverview ? weeklyOverview.items.some((item) => item.resourceId === resourceId) : false,
        );
        lastSavedPercentRef.current = result?.readingPosition?.scrollPercent ?? 0;
        setLiveScrollPercent(null);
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
  }, [service, resourceId, learningPathId, currentWeekIso, revision, t]);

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

  // Passive scroll progress tracking — strictly separated from pedagogical validation (BR-04)
  useEffect(() => {
    if (!data || typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    const activeResourceId = data.resource.id;
    const resolved = data.content
      ? resolveLocalizedResourceContent(data.content, i18n.language)
      : null;
    const sectionIds = resolved
      ? [...resolved.sections].sort((a, b) => a.order - b.order).map((s) => s.id)
      : [];

    let saveTimer: number | undefined;

    function detectActiveSectionId(): string | undefined {
      let currentId: string | undefined;
      for (const id of sectionIds) {
        const el = document.getElementById(`section-${id}`);
        if (!el) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.top <= 160) {
          currentId = id;
        }
      }
      return currentId;
    }

    function handleScroll() {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) {
        return;
      }
      const percent = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      setLiveScrollPercent(percent);

      if (saveTimer !== undefined) {
        window.clearTimeout(saveTimer);
      }
      saveTimer = window.setTimeout(() => {
        if (percent > 0 && Math.abs(percent - lastSavedPercentRef.current) >= 5) {
          const activeSectionId = detectActiveSectionId();
          lastSavedPercentRef.current = percent;
          void service
            .updateReadingPosition({
              resourceId: activeResourceId,
              ...(activeSectionId ? { sectionId: activeSectionId } : {}),
              scrollPercent: percent,
            })
            .catch(() => {
              // Passive reading position updates stay silent on transient errors
            });
        }
      }, 1500);
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (saveTimer !== undefined) {
        window.clearTimeout(saveTimer);
      }
    };
  }, [data, i18n.language, service]);

  useEffect(() => {
    if ((!isTocOpen && !isNotesOpen) || typeof window === 'undefined') {
      return undefined;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsTocOpen(false);
        setIsNotesOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTocOpen, isNotesOpen]);

  function handleChangeFontSize(nextSize: ReaderFontSize) {
    setFontSize(nextSize);
    try {
      window.localStorage.setItem(READER_FONT_SIZE_STORAGE_KEY, nextSize);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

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
      const result = await service.toggleFavorite(data.resource.id);
      showToast({
        message: result.isFavorite ? t('toast.favoriteAdded') : t('toast.favoriteRemoved'),
        variant: result.isFavorite ? 'success' : 'info',
      });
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
      lastSavedPercentRef.current = percent;
      setLiveScrollPercent(percent);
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
      showToast({ message: t('reader.noteSavedStatus'), variant: 'success' });
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleUpdateNote(noteId: string) {
    if (!data) {
      return;
    }
    setError(null);
    setStatusMessage(null);
    try {
      await service.savePersonalNote({
        id: noteId,
        resourceId: data.resource.id,
        body: editingNoteBody,
      });
      setEditingNoteId(null);
      setEditingNoteBody('');
      showToast({ message: t('reader.noteUpdatedStatus'), variant: 'success' });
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
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setEditingNoteBody('');
      }
      showToast({ message: t('toast.noteDeleted'), variant: 'info' });
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleScheduleThisWeek() {
    if (!data || isScheduling) {
      return;
    }
    if (isScheduledThisWeek) {
      navigate('weekly-plan');
      return;
    }
    setError(null);
    setStatusMessage(null);
    setIsScheduling(true);
    try {
      await service.saveWeeklyPlanItem({
        weekIso: currentWeekIso,
        label: resolveLocalizedText(data.resource.title, i18n.language),
        plannedMinutes: Math.max(5, data.resource.estimatedMinutes || 15),
        resourceId: data.resource.id,
        ...(learningPathId ? { learningPathId } : {}),
      });
      setIsScheduledThisWeek(true);
      showToast({ message: t('reader.scheduledThisWeekToast'), variant: 'success' });
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    } finally {
      setIsScheduling(false);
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
  const expressSummaryItems = extractExpressSummary(
    sortedSections.map((section) => section.bodyMarkdown).join('\n\n'),
    resource.learningObjectives,
    i18n.language,
  );
  const primaryAssessment = linkedAssessments[0] ?? null;

  const liveReadingPercent = liveScrollPercent ?? readingPosition?.scrollPercent ?? 0;

  const progressBadgeVariant =
    progress.status === 'COMPLETED'
      ? 'success'
      : progress.status === 'IN_PROGRESS'
        ? 'brand'
        : 'neutral';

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
    setIsTocOpen(false);
  }

  return (
    <div className="space-y-6">
      {/* Sticky Reader Sub-Toolbar & 2px Passive Progress Bar */}
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-4 -mt-6 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 backdrop-blur-sm md:-mx-8 md:-mt-8">
        <div className="relative flex flex-wrap items-center justify-between gap-2 px-4 py-2 md:px-8">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {sortedSections.length > 1 ? (
              <button
                type="button"
                aria-expanded={isTocOpen}
                aria-controls="reader-toc-popover"
                onClick={() => setIsTocOpen((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isTocOpen
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
              >
                <ListTree className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                <span>{t('reader.tocShortLabel')}</span>
                <span className="rounded-full bg-[var(--surface-card)] px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {sortedSections.length}
                </span>
              </button>
            ) : null}

            {readingPosition ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                <Bookmark
                  className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--brand-text)]"
                  aria-hidden={true}
                />
                <span aria-hidden={true} className="sm:hidden">
                  {readingPosition.scrollPercent}%
                </span>
                <span className="sr-only sm:not-sr-only">
                  {`${t('reader.readingPositionCurrent')} ${readingPosition.scrollPercent}%${
                    readingPosition.sectionId ? ` (${readingPosition.sectionId})` : ''
                  }`}
                </span>
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => openAiAssistant(data.resource.id)}
              aria-label={t('reader.askAiContextAction')}
              title={t('reader.askAiContextAction')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-2.5 py-2 text-xs font-semibold text-[var(--brand-text)] transition-colors hover:border-[var(--brand-primary)] sm:px-3"
            >
              <Bot className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span aria-hidden={true} className="sm:hidden">
                {t('reader.aiShortLabel')}
              </span>
              <span className="hidden sm:inline">{t('reader.aiAssistantShortAction')}</span>
            </button>

            <button
              type="button"
              aria-expanded={isNotesOpen}
              aria-controls="reader-notes-drawer"
              onClick={() => {
                setIsTocOpen(false);
                setIsNotesOpen(true);
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
            >
              <StickyNote className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span>
                {t('reader.notesDrawerTrigger')} ({notes.length})
              </span>
            </button>
          </div>

          {isTocOpen && sortedSections.length > 1 ? (
            <nav
              id="reader-toc-popover"
              aria-label={t('reader.tocLabel')}
              className="absolute inset-x-4 top-full z-20 mt-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-start shadow-[var(--shadow-elevated)] sm:end-auto sm:min-w-72 sm:max-w-md md:start-8"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('reader.tocLabel')}
                </span>
                <button
                  type="button"
                  aria-label={t('reader.closeDrawer')}
                  onClick={() => setIsTocOpen(false)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden={true} />
                </button>
              </div>
              <ol className="max-h-72 space-y-1 overflow-y-auto">
                {sortedSections.map((section, idx) => {
                  const isActiveMarker = readingPosition?.sectionId === section.id;
                  return (
                    <li key={section.id}>
                      <button
                        type="button"
                        onClick={() => scrollToSection(section.id)}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs font-medium transition-colors ${
                          isActiveMarker
                            ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          {idx + 1}. {section.heading}
                        </span>
                        {isActiveMarker ? (
                          <Bookmark
                            className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--brand-text)]"
                            aria-hidden={true}
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          ) : null}
        </div>

        <div
          role="progressbar"
          aria-label={t('reader.readingProgressBarLabel')}
          aria-valuenow={liveReadingPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-0.5 w-full overflow-hidden bg-[var(--border-subtle)]"
        >
          <div
            className="h-full bg-[var(--brand-primary)] transition-[width] duration-150"
            style={{ width: `${liveReadingPercent}%` }}
          />
        </div>
      </div>

      {/* Compact Metadata Header */}
      <header className="space-y-3 text-start">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <Badge variant="brand">{t(`resourceKind.${resource.kind}`)}</Badge>
            {resource.status === 'PUBLISHED' ? (
              <Badge variant="success">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{t('reader.humanValidatedBadge')}</span>
              </Badge>
            ) : null}
            <span className="tabular-nums">
              {resource.estimatedMinutes} min · {t('reader.versionLabel')} {resource.version}
            </span>
            {resource.status === 'UPDATE_NEEDED' ? (
              <Badge variant="notice">{t('status.updateNeededBadge')}</Badge>
            ) : null}
            {learningPath ? (
              <span className="text-[var(--text-secondary)]">
                · {resolveLocalizedText(learningPath.title, i18n.language)}
              </span>
            ) : null}
            <Badge variant={progressBadgeVariant}>
              {t(`progressStatus.${progress.status}`)} ({progress.completionPercent}%)
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={isFavorite}
              aria-label={isFavorite ? t('reader.removeFavorite') : t('reader.addFavorite')}
              title={isFavorite ? t('reader.removeFavorite') : t('reader.addFavorite')}
              onClick={() => void handleToggleFavorite()}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                isFavorite
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Star
                className={`h-4 w-4 shrink-0 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden={true}
              />
              <span className="hidden sm:inline">
                {isFavorite ? t('reader.removeFavorite') : t('reader.addFavorite')}
              </span>
            </button>

            <div
              role="group"
              aria-label={t('reader.fontSizeGroupLabel')}
              className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5"
            >
              {(
                [
                  { id: 'sm', display: 'A−', label: t('reader.fontSizeSmallLabel') },
                  { id: 'md', display: 'A', label: t('reader.fontSizeMediumLabel') },
                  { id: 'lg', display: 'A+', label: t('reader.fontSizeLargeLabel') },
                ] as const
              ).map((item) => {
                const isActive = fontSize === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={item.label}
                    onClick={() => handleChangeFontSize(item.id)}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-xs font-bold transition-colors ${
                      isActive
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.display}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {resolveLocalizedText(resource.title, i18n.language)}
        </h1>

        <p className="max-w-[65ch] text-base leading-relaxed text-[var(--text-secondary)]">
          {resolveLocalizedText(resource.summary, i18n.language)}
        </p>
      </header>

      {!isNotesOpen && error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {!isNotesOpen && statusMessage ? (
        <StatusAlert variant="success" message={statusMessage} />
      ) : null}

      {/* Medical Lesson Content First */}
      {resource.learningObjectives.length > 0 ? (
        <div className="max-w-[65ch] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('reader.objectivesTitle')}
          </h2>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {resource.learningObjectives.map((objective, idx) => (
              <li key={`obj-${idx}`}>{resolveLocalizedText(objective, i18n.language)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {expressSummaryItems.length > 0 ? (
        <section
          aria-label={t('reader.expressSummaryTitle')}
          className="max-w-[65ch] overflow-hidden rounded-2xl border border-[var(--brand-soft-border)] bg-[var(--surface-card)] text-start shadow-[var(--shadow-card)]"
        >
          <button
            type="button"
            aria-expanded={isSummaryOpen}
            aria-controls="reader-express-summary-panel"
            onClick={() => setIsSummaryOpen((prev) => !prev)}
            className="flex min-h-11 w-full items-center justify-between gap-2.5 bg-[var(--brand-soft)]/55 px-4 py-3 text-start transition-colors hover:bg-[var(--brand-soft)]"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {t('reader.expressSummaryTitle')}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--brand-soft-border)] bg-[var(--surface-card)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--brand-text)]">
                {expressSummaryItems.length === 1
                  ? t('reader.expressSummaryCountOne')
                  : t('reader.expressSummaryCountMany', { count: expressSummaryItems.length })}
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[var(--brand-text)] transition-transform duration-200 ${
                isSummaryOpen ? 'rotate-180' : ''
              }`}
              aria-hidden={true}
            />
          </button>

          {isSummaryOpen ? (
            <div
              id="reader-express-summary-panel"
              className="space-y-2.5 border-t border-[var(--brand-soft-border)] p-4"
            >
              {expressSummaryItems.map((item) => {
                const isWarning = item.kind === 'warning';
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-2.5 rounded-e-xl rounded-s-sm border border-s-4 p-3 text-start ${
                      isWarning
                        ? 'border-[var(--notice-border)]/70 border-s-[var(--notice-border)] bg-[var(--notice-bg)] text-[var(--notice-text)]'
                        : 'border-[var(--brand-soft-border)] border-s-[var(--brand-primary)] bg-[var(--brand-soft)]/50 text-[var(--text-primary)]'
                    }`}
                  >
                    {isWarning ? (
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--notice-text)]"
                        aria-hidden={true}
                      />
                    ) : (
                      <Lightbulb
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-text)]"
                        aria-hidden={true}
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`text-[11px] font-bold uppercase tracking-wide rtl:tracking-normal ${
                          isWarning ? 'text-[var(--notice-text)]' : 'text-[var(--brand-text)]'
                        }`}
                      >
                        {isWarning
                          ? t('reader.expressSummaryVigilanceLabel')
                          : t('reader.expressSummaryTakeawayLabel')}
                      </p>
                      <p className="text-sm leading-relaxed">{item.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      <Card padding="none" className="space-y-8 p-5 text-start sm:p-8">
        <h2 className="sr-only">{t('reader.contentSectionTitle')}</h2>

        {!resolvedContent || sortedSections.length === 0 ? (
          <p className="rounded-xl bg-[var(--surface-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            {t('reader.contentMissingNotice')}
          </p>
        ) : (
          <div className="space-y-8">
            {sortedSections.map((section, index) => {
              const sectionPercent = Math.min(
                100,
                Math.round(((index + 1) / sortedSections.length) * 100),
              );
              const isBookmarked = readingPosition?.sectionId === section.id;

              return (
                <article
                  id={`section-${section.id}`}
                  key={section.id}
                  className="scroll-mt-36 space-y-4 border-b border-[var(--border-subtle)] pb-8 last:border-b-0 last:pb-0 sm:scroll-mt-32"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="scroll-mt-36 text-lg font-bold tracking-tight text-[var(--text-primary)] sm:scroll-mt-32 sm:text-xl">
                      {section.heading}
                    </h3>
                    <button
                      type="button"
                      aria-pressed={isBookmarked}
                      aria-label={t('reader.saveSectionMarker')}
                      title={
                        isBookmarked
                          ? t('reader.sectionBookmarked')
                          : t('reader.saveSectionMarker')
                      }
                      onClick={() => void handleSaveReadingPosition(sectionPercent, section.id)}
                      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        isBookmarked
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-text)]'
                      }`}
                    >
                      <Bookmark
                        className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`}
                        aria-hidden={true}
                      />
                    </button>
                  </div>
                  <StructuredContentRenderer markdown={section.bodyMarkdown} fontSize={fontSize} />
                </article>
              );
            })}
          </div>
        )}

        {resolvedContent && resolvedContent.keyTakeaways.length > 0 ? (
          <div className="max-w-[65ch] space-y-2.5 rounded-e-2xl rounded-s-sm border border-[var(--brand-soft-border)] border-s-4 border-s-[var(--brand-primary)] bg-[var(--brand-soft)]/70 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--brand-text)]">
              <Lightbulb className="h-4 w-4 shrink-0" aria-hidden={true} />
              <h3>{t('reader.keyTakeawaysTitle')}</h3>
            </div>
            <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-[var(--text-primary)]">
              {resolvedContent.keyTakeaways.map((takeaway, idx) => (
                <li key={`takeaway-${idx}`}>{takeaway}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {resolvedContent && resolvedContent.references.length > 0 ? (
          <div className="max-w-[65ch] space-y-2 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('reader.referencesTitle')}
            </h3>
            <ul className="list-disc space-y-1.5 ps-5 text-xs leading-relaxed text-[var(--text-muted)]">
              {resolvedContent.references.map((ref) => (
                <li key={ref.id} className="break-words">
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

      {/* Bottom Explicit Pedagogical Validation Bar (BR-04 separated from reading marker) */}
      <Card className="space-y-4 text-start">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('reader.progressSectionTitle')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{t('reader.progressSeparateHint')}</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleProgressAction('START')}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
              progress.status === 'IN_PROGRESS'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
            }`}
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('reader.markInProgress')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleProgressAction('COMPLETE')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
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
            onClick={() => openAiAssistant(data.resource.id)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <Bot className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
            <span>{t('reader.aiAssistantShortAction')}</span>
          </button>

          <button
            type="button"
            disabled={isScheduling}
            onClick={() => void handleScheduleThisWeek()}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
              isScheduledThisWeek
                ? 'border-[var(--brand-soft-border)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)] hover:border-[var(--brand-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
            }`}
          >
            {isScheduledThisWeek ? (
              <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden={true} />
            ) : (
              <CalendarPlus
                className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                aria-hidden={true}
              />
            )}
            <span>
              {isScheduledThisWeek
                ? t('reader.scheduledThisWeekAction')
                : t('reader.scheduleThisWeekAction')}
            </span>
          </button>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-3">
          {primaryAssessment ? (
            <button
              type="button"
              onClick={() =>
                openAssessment(primaryAssessment.id, { returnTo: 'content-reader' })
              }
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-[var(--brand-primary)] px-4 py-3 text-start text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <ClipboardCheck className="h-5 w-5 shrink-0" aria-hidden={true} />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-snug">
                    {t('reader.testKnowledgeCta')}
                  </span>
                  <span className="block text-xs tabular-nums opacity-90">
                    {t(`reader.shortAssessmentFormat.${primaryAssessment.format}`)} ·{' '}
                    {primaryAssessment.questions.length}{' '}
                    {primaryAssessment.questions.length > 1
                      ? t('assessments.questionsWord')
                      : t('assessments.questionWord')}
                  </span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                openAssessment(undefined, { mode: 'express', returnTo: 'content-reader' })
              }
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-4 py-3 text-start text-[var(--brand-text)] transition-colors hover:border-[var(--brand-primary)]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Zap className="h-5 w-5 shrink-0" aria-hidden={true} />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-snug">
                    {t('reader.expressFallbackCta')}
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    {t('reader.expressFallbackMeta')}
                  </span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
            </button>
          )}
        </div>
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
                className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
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
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] sm:self-auto"
                >
                  <span>{t('reader.openAssessment')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <NonClinicalNotice compact={true} />

      {/* Slide-Over / Bottom-Sheet Notes Drawer */}
      {isNotesOpen ? (
        <div className="fixed inset-0 z-40">
          <div
            aria-hidden={true}
            onClick={() => setIsNotesOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <aside
            id="reader-notes-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reader-notes-drawer-title"
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-start shadow-[var(--shadow-elevated)] md:inset-y-0 md:end-0 md:start-auto md:max-h-none md:w-full md:max-w-md md:rounded-none md:rounded-s-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2">
                <StickyNote
                  className="h-5 w-5 shrink-0 text-[var(--brand-text)]"
                  aria-hidden={true}
                />
                <h2
                  id="reader-notes-drawer-title"
                  className="text-base font-bold text-[var(--text-primary)]"
                >
                  {t('reader.notesTitle')} ({notes.length})
                </h2>
              </div>
              <button
                type="button"
                aria-label={t('reader.closeDrawer')}
                onClick={() => setIsNotesOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5">
              <p className="rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--quiet-notice-text)]">
                {t('reader.notesPrivacyWarning')}
              </p>

              {error ? (
                <StatusAlert variant="error" message={error.message} details={error.details} />
              ) : null}

              {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}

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
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  <span>{t('reader.saveNote')}</span>
                </button>
              </form>

              {notes.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">{t('reader.emptyNotes')}</p>
              ) : (
                <ul className="space-y-2.5">
                  {notes.map((note) => {
                    const isEditing = editingNoteId === note.id;
                    return (
                      <li
                        key={note.id}
                        className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <textarea
                              rows={3}
                              aria-label={t('reader.editNote')}
                              value={editingNoteBody}
                              onChange={(event) => setEditingNoteBody(event.target.value)}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-sm text-[var(--text-primary)]"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void handleUpdateNote(note.id)}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden={true} />
                                <span>{t('reader.saveNoteChanges')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(null);
                                  setEditingNoteBody('');
                                }}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)]"
                              >
                                <span>{t('reader.cancelEdit')}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2.5">
                            <p className="min-w-0 flex-1 break-words whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                              {note.body}
                            </p>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={t('reader.editNote')}
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteBody(note.body);
                                }}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-text)]"
                              >
                                <Pencil className="h-4 w-4" aria-hidden={true} />
                              </button>
                              <button
                                type="button"
                                aria-label={t('reader.deleteNote')}
                                onClick={() => void handleDeleteNote(note.id)}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden={true} />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
