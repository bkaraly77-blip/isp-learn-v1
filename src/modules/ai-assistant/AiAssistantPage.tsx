import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Mic,
  MicOff,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import {
  AI_QUESTION_MAX_LENGTH,
  type AiExchangeEntry,
} from '../../core/application';
import { HOSPITAL_SERVICES } from '../../core/domain/hospital-services';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { usePinnedHospitalService } from '../../shared/hooks/usePinnedHospitalService';
import { useVoiceDictation } from '../../shared/hooks/useVoiceDictation';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { useToast } from '../../shared/ui/toast-context';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { StructuredContentRenderer } from '../content-reader/StructuredContentRenderer';
import { getServiceAwarePromptSuggestions } from './service-prompts';

const KNOWN_PATIENT_RULE_KEYS = new Set([
  'ALGERIAN_NIN_18_DIGITS',
  'SOCIAL_SECURITY_OR_LONG_ID',
  'EXPLICIT_PATIENT_IDENTITY_MARKER_FR',
  'EXPLICIT_PATIENT_IDENTITY_MARKER_AR',
  'PHONE_NUMBER',
  'EMAIL_ADDRESS',
  'PATIENT_BIRTHDATE_CONTEXT_COMBINATION',
  'PATIENT_DATA_DETECTED',
  'SERVER_PATIENT_DATA_DETECTED',
]);

export function AiAssistantPage() {
  const { t, i18n } = useTranslation();
  const { params, navigate, openResource } = useRouter();
  const { aiService, service } = useAppServices();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [question, setQuestion] = useState('');
  const [dismissedContextFor, setDismissedContextFor] = useState<string | undefined>(undefined);
  const contextResourceId =
    params.resourceId && params.resourceId !== dismissedContextFor
      ? params.resourceId
      : undefined;
  const [resolvedContext, setResolvedContext] = useState<{
    resourceId: string;
    title: string;
  } | null>(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSafetyDetailsOpen, setIsSafetyDetailsOpen] = useState(false);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedExchangeId, setCopiedExchangeId] = useState<string | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const latestExchangeRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const exchanges: readonly AiExchangeEntry[] = (() => {
    void historyRevision;
    return aiService.getHistory();
  })();

  const contextTitle =
    contextResourceId && resolvedContext?.resourceId === contextResourceId
      ? resolvedContext.title
      : contextResourceId ?? null;

  useEffect(() => {
    let active = true;
    if (!contextResourceId) {
      return undefined;
    }

    void service
      .getResourceReaderData(contextResourceId)
      .then((result) => {
        if (!active) {
          return;
        }
        setResolvedContext({
          resourceId: contextResourceId,
          title: result
            ? resolveLocalizedText(result.resource.title, i18n.language)
            : contextResourceId,
        });
      })
      .catch(() => {
        if (active) {
          setResolvedContext({
            resourceId: contextResourceId,
            title: contextResourceId,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [contextResourceId, service, i18n.language]);

  useEffect(() => {
    if (historyRevision <= 0 || exchanges.length === 0 || !latestExchangeRef.current) {
      return;
    }
    if (typeof latestExchangeRef.current.scrollIntoView !== 'function') {
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    latestExchangeRef.current.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [historyRevision, exchanges.length]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isLocalOnlyMode = aiService.mode === 'LOCAL_NOOP';
  const locale = i18n.language === 'ar' ? 'ar' : 'fr';
  const { pinnedServiceId } = usePinnedHospitalService();
  const pinnedService = pinnedServiceId
    ? HOSPITAL_SERVICES.find((entry) => entry.id === pinnedServiceId) ?? null
    : null;
  const promptSuggestions = getServiceAwarePromptSuggestions(pinnedServiceId, locale);
  const promptSectionLabel = pinnedService
    ? `${t('aiAssistant.quickPromptsServicePrefix')} · ${resolveLocalizedText(pinnedService.title, i18n.language)}`
    : t('aiAssistant.starterPromptsLabel');

  const dictationBaseRef = useRef('');
  const voiceDictation = useVoiceDictation({
    locale,
    onTranscript: (transcript) => {
      const base = dictationBaseRef.current;
      const combined = base.length > 0 ? `${base} ${transcript}` : transcript;
      setQuestion(combined.slice(0, AI_QUESTION_MAX_LENGTH));
    },
    onError: (code) => {
      if (code === 'aborted') {
        return;
      }
      if (code === 'not-allowed') {
        showToast({ message: t('aiAssistant.voiceErrorPermission'), variant: 'error' });
      } else if (code === 'no-speech') {
        showToast({ message: t('aiAssistant.voiceErrorNoSpeech'), variant: 'notice' });
      } else if (code === 'network') {
        showToast({ message: t('aiAssistant.voiceErrorNetwork'), variant: 'error' });
      } else {
        showToast({ message: t('aiAssistant.voiceErrorGeneric'), variant: 'error' });
      }
    },
  });

  function handleToggleVoiceDictation() {
    if (voiceDictation.isListening) {
      voiceDictation.stop();
      questionInputRef.current?.focus();
      return;
    }
    dictationBaseRef.current = question.trim();
    if (voiceDictation.start()) {
      questionInputRef.current?.focus();
    }
  }

  function resolvePatientRuleLabels(reasonCode?: string): string[] {
    if (!reasonCode) {
      return [t('aiAssistant.patientDataRules.PATIENT_DATA_DETECTED')];
    }
    const codes = reasonCode
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    if (codes.length === 0) {
      return [t('aiAssistant.patientDataRules.PATIENT_DATA_DETECTED')];
    }

    return codes.map((code) =>
      KNOWN_PATIENT_RULE_KEYS.has(code)
        ? t(`aiAssistant.patientDataRules.${code}`)
        : t('aiAssistant.patientDataRules.PATIENT_DATA_DETECTED'),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isLocalOnlyMode || !isOnline) {
      return;
    }

    if (voiceDictation.isListening) {
      voiceDictation.stop();
    }

    setIsSubmitting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const outcome = await aiService.ask({
        question,
        locale,
        ...(contextResourceId ? { contextResourceId } : {}),
      });

      setHistoryRevision((prev) => prev + 1);

      if (outcome.kind === 'EXCHANGE') {
        setQuestion('');
      } else if (outcome.kind === 'AUTH_REQUIRED') {
        setError({
          message: t('aiAssistant.authRequiredError'),
          code: 'AUTH_REQUIRED',
          details: [],
        });
      } else if (outcome.kind === 'OFFLINE') {
        setError({
          message: t('aiAssistant.offlineDescription'),
          code: 'OFFLINE',
          details: [],
        });
      } else if (outcome.kind === 'NOT_CONFIGURED') {
        setError({
          message: t('aiAssistant.connectedDescription'),
          code: 'AI_ASSISTANT_NOT_CONFIGURED',
          details: [],
        });
      } else if (outcome.kind === 'ERROR') {
        setError({
          message: outcome.message || t('aiAssistant.genericError'),
          code: outcome.code,
          details: [],
        });
      }
    } catch (err: unknown) {
      setError(formatUiError(err, t('aiAssistant.genericError')));
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSelectStarterPrompt(promptText: string) {
    setQuestion(promptText);
    questionInputRef.current?.focus();
  }

  function handleClearHistory() {
    aiService.clearHistory();
    setQuestion('');
    setHistoryRevision((prev) => prev + 1);
    setError(null);
    setCopiedExchangeId(null);
    setStatusMessage(t('aiAssistant.historyClearedStatus'));
  }

  async function handleCopyAnswer(exchangeId: string, markdown: string) {
    let copied = false;
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(markdown);
        copied = true;
      } else if (typeof document !== 'undefined') {
        const helper = document.createElement('textarea');
        helper.value = markdown;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand('copy');
        document.body.removeChild(helper);
      }
    } catch {
      copied = false;
    }

    if (copied) {
      setCopiedExchangeId(exchangeId);
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
      if (typeof window !== 'undefined') {
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedExchangeId(null);
        }, 2000);
      }
      showToast({ message: t('aiAssistant.copySuccessToast'), variant: 'success' });
    } else {
      showToast({ message: t('aiAssistant.copyErrorToast'), variant: 'error' });
    }
  }

  const fallbackActions = (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={() => navigate('search')}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)]"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden={true} />
        <span>{t('aiAssistant.fallbackSearchAction')}</span>
      </button>
      <button
        type="button"
        onClick={() => navigate('library')}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
      >
        <BookOpen className="h-4 w-4 shrink-0" aria-hidden={true} />
        <span>{t('aiAssistant.fallbackLibraryAction')}</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {contextResourceId ? (
        <div>
          <button
            type="button"
            onClick={() => openResource(contextResourceId, { returnTo: 'catalog' })}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
            <span>{t('aiAssistant.backToLesson')}</span>
          </button>
        </div>
      ) : null}

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('aiAssistant.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('aiAssistant.intro')}
        </p>
      </div>

      <aside
        aria-label={t('nonClinical.title')}
        className="rounded-xl border border-[var(--notice-border)]/70 bg-[var(--notice-bg)] p-3.5 text-start text-[var(--notice-text)] sm:p-4"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden={true} />
            <div className="min-w-0 flex-1 space-y-0.5">
              <h2 className="text-sm font-semibold">{t('nonClinical.title')}</h2>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {t('aiAssistant.privacyReminderTitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={isSafetyDetailsOpen}
            aria-controls="ai-safety-details"
            onClick={() => setIsSafetyDetailsOpen((prev) => !prev)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--notice-border)]/50 bg-[var(--surface-card)]/80 px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] sm:hidden"
          >
            <span>
              {isSafetyDetailsOpen
                ? t('aiAssistant.safetyToggleHide')
                : t('aiAssistant.safetyToggleShow')}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                isSafetyDetailsOpen ? 'rotate-180' : ''
              }`}
              aria-hidden={true}
            />
          </button>
        </div>

        <div
          id="ai-safety-details"
          className={
            isSafetyDetailsOpen
              ? 'mt-3 space-y-2 border-t border-[var(--notice-border)]/40 pt-3 text-xs leading-relaxed text-[var(--text-primary)]'
              : 'hidden sm:mt-3 sm:block sm:space-y-2 sm:border-t sm:border-[var(--notice-border)]/40 sm:pt-3 sm:text-xs sm:leading-relaxed sm:text-[var(--text-primary)]'
          }
        >
          <p>{t('nonClinical.body')}</p>
          <p>{t('aiAssistant.privacyReminderBody')}</p>
          <p className="text-[var(--text-muted)]">{t('aiAssistant.volatileHistoryNotice')}</p>
        </div>
      </aside>

      {isLocalOnlyMode ? (
        <HonestStateCard
          icon={Bot}
          badge={t('status.connectedOnlyBadge')}
          title={t('status.connectedOnlyTitle')}
          description={t('aiAssistant.connectedDescription')}
          variant="connected"
        >
          {fallbackActions}
        </HonestStateCard>
      ) : (
        <>
          {!isOnline ? (
            <HonestStateCard
              icon={WifiOff}
              badge={t('aiAssistant.offlineBadge')}
              title={t('aiAssistant.offlineTitle')}
              description={t('aiAssistant.offlineDescription')}
              variant="connected"
            >
              {fallbackActions}
            </HonestStateCard>
          ) : null}

          {error ? (
            <StatusAlert variant="error" message={error.message} details={error.details} />
          ) : null}

          {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}

          <Card className="space-y-4 text-start">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant="brand">
                <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{t('aiAssistant.connectedBadge')}</span>
              </Badge>

              {exchanges.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('aiAssistant.clearHistoryButton')}</span>
                </button>
              ) : null}
            </div>

            {contextResourceId ? (
              <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0 flex-1 break-words text-[var(--text-secondary)]">
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {t('aiAssistant.contextResourceLabel')}
                  </strong>{' '}
                  {contextTitle ?? contextResourceId}
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedContextFor(contextResourceId)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 self-start rounded-lg px-2.5 py-1 font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)] sm:self-auto"
                >
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('aiAssistant.clearContextAction')}</span>
                </button>
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                <span className="min-w-0 break-words">{promptSectionLabel}</span>
              </p>
              <div
                role="group"
                aria-label={promptSectionLabel}
                className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
              >
                {promptSuggestions.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={!isOnline || isSubmitting}
                    onClick={() => handleSelectStarterPrompt(chip.prompt)}
                    className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {chip.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
              <label
                htmlFor="ai-assistant-question-input"
                className="block text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('aiAssistant.questionLabel')}
              </label>

              <textarea
                ref={questionInputRef}
                id="ai-assistant-question-input"
                rows={3}
                maxLength={AI_QUESTION_MAX_LENGTH}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                disabled={!isOnline || isSubmitting}
                aria-describedby="ai-assistant-form-hint"
                placeholder={t('aiAssistant.questionPlaceholder')}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed disabled:opacity-60"
              />

              <p id="ai-assistant-form-hint" className="text-xs text-[var(--text-muted)]">
                {!isOnline
                  ? t('aiAssistant.offlineFormDisabledHint')
                  : t('aiAssistant.emptyExchangeHint')}
              </p>

              {voiceDictation.isListening ? (
                <p
                  role="status"
                  className="text-xs font-medium text-[var(--brand-text)]"
                >
                  {t('aiAssistant.voiceListeningHint')}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="submit"
                  disabled={!isOnline || isSubmitting || question.trim().length === 0}
                  aria-busy={isSubmitting}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                >
                  <Send className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden={true} />
                  <span>
                    {isSubmitting
                      ? t('aiAssistant.submittingButton')
                      : t('aiAssistant.submitButton')}
                  </span>
                </button>

                {voiceDictation.isSupported ? (
                  <button
                    type="button"
                    onClick={handleToggleVoiceDictation}
                    disabled={!isOnline || isSubmitting}
                    aria-pressed={voiceDictation.isListening}
                    aria-label={
                      voiceDictation.isListening
                        ? t('aiAssistant.voiceStopLabel')
                        : t('aiAssistant.voiceStartLabel')
                    }
                    className={
                      voiceDictation.isListening
                        ? 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--danger-text)] transition-colors disabled:cursor-not-allowed disabled:opacity-60'
                        : 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60'
                    }
                  >
                    {voiceDictation.isListening ? (
                      <>
                        <MicOff className="h-4 w-4 shrink-0" aria-hidden={true} />
                        <span>{t('aiAssistant.voiceStopLabel')}</span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-current motion-safe:animate-pulse"
                          aria-hidden={true}
                        />
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4 shrink-0" aria-hidden={true} />
                        <span>{t('aiAssistant.voiceStartShort')}</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </form>
          </Card>

          <section
            aria-label={t('aiAssistant.exchangeListLabel')}
            aria-live="polite"
            className="space-y-4"
          >
            {exchanges.map((entry, idx) => {
              const { response } = entry;
              const isPatientBlocked = response.status === 'REFUSED_PATIENT_DATA';
              const isClinicalRefused = response.status === 'REFUSED_CLINICAL';
              const isNoSource = response.status === 'NO_VERIFIED_SOURCE';
              const isGeneralPedagogical =
                response.status === 'ANSWERED_GENERAL_PEDAGOGICAL';
              const isRateLimited = response.status === 'RATE_LIMITED';

              return (
                <div
                  key={entry.id}
                  ref={idx === exchanges.length - 1 ? latestExchangeRef : undefined}
                >
                  <Card className="space-y-4 text-start">
                    <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-3">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        {t('aiAssistant.yourQuestionLabel')}
                      </p>
                      {entry.questionRedacted ? (
                        <p className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-text)]">
                          {t('aiAssistant.redactedQuestionLabel')}
                        </p>
                      ) : (
                        <p className="break-words text-sm font-medium text-[var(--text-primary)]">
                          {entry.questionDisplay}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          {t('aiAssistant.assistantResponseLabel')}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          {(response.status === 'ANSWERED' || isGeneralPedagogical) &&
                          response.answerMarkdown ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyAnswer(entry.id, response.answerMarkdown!)
                              }
                              aria-label={t('aiAssistant.copyAnswerAriaLabel')}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
                            >
                              {copiedExchangeId === entry.id ? (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--success-text)]"
                                  aria-hidden={true}
                                />
                              ) : (
                                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                              )}
                              <span>
                                {copiedExchangeId === entry.id
                                  ? t('aiAssistant.copiedAnswerButton')
                                  : t('aiAssistant.copyAnswerButton')}
                              </span>
                            </button>
                          ) : null}

                          {response.status === 'ANSWERED' ? (
                            <Badge variant="brand" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusAnsweredBadge')}
                            </Badge>
                          ) : isGeneralPedagogical ? (
                            <Badge variant="notice" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusGeneralPedagogicalBadge')}
                            </Badge>
                          ) : isClinicalRefused ? (
                            <Badge variant="notice" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusRefusedClinicalBadge')}
                            </Badge>
                          ) : isPatientBlocked ? (
                            <Badge variant="danger" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusRefusedPatientDataBadge')}
                            </Badge>
                          ) : isNoSource ? (
                            <Badge variant="neutral" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusNoVerifiedSourceBadge')}
                            </Badge>
                          ) : (
                            <Badge variant="notice" className="rounded-xl sm:rounded-full">
                              {t('aiAssistant.statusRateLimitedBadge')}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {response.status === 'ANSWERED' && response.answerMarkdown ? (
                        <div className="space-y-4">
                          <StructuredContentRenderer markdown={response.answerMarkdown} />

                          <p className="rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--quiet-notice-text)]">
                            {t('aiAssistant.answerNonClinicalNote')}
                          </p>

                          {response.citations.length > 0 ? (
                            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                              <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                                {t('aiAssistant.citationsTitle')}
                              </h2>
                              <ul className="space-y-2">
                                {response.citations.map((citation, citeIdx) => (
                                  <li
                                    key={`${entry.id}-${citation.resourceId}-${citation.sectionId ?? citeIdx}`}
                                    className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <p className="flex items-start gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                                        <FileText
                                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-text)]"
                                          aria-hidden={true}
                                        />
                                        <span className="line-clamp-2 sm:truncate">
                                          {citation.title}
                                        </span>
                                      </p>
                                      <p className="text-xs tabular-nums text-[var(--text-muted)]">
                                        {citation.sectionHeading ? `${citation.sectionHeading} · ` : ''}
                                        {t('aiAssistant.citationVersionPrefix')}
                                        {citation.version}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        citation.sourceKind === 'SCIENTIFIC_WATCH'
                                          ? navigate('scientific-watch')
                                          : openResource(citation.resourceId, {
                                              ...(citation.sectionId
                                                ? { sectionId: citation.sectionId }
                                                : {}),
                                              returnTo: 'ai-assistant',
                                            })
                                      }
                                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] sm:self-auto"
                                    >
                                      <span>
                                        {citation.sourceKind === 'SCIENTIFIC_WATCH'
                                          ? t('aiAssistant.openWatchCitationAction')
                                          : t('aiAssistant.openCitationAction')}
                                      </span>
                                      <ArrowRight
                                        className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
                                        aria-hidden={true}
                                      />
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                    {isGeneralPedagogical && response.answerMarkdown ? (
                      <div className="space-y-4">
                        <div className="space-y-1 rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3.5 text-[var(--notice-text)]">
                          <p className="text-xs font-semibold">
                            {t('aiAssistant.generalPedagogicalNoticeTitle')}
                          </p>
                          <p className="text-xs leading-relaxed">
                            {t('aiAssistant.generalPedagogicalNoticeBody')}
                          </p>
                        </div>

                        <StructuredContentRenderer markdown={response.answerMarkdown} />

                        <p className="rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--quiet-notice-text)]">
                          {t('aiAssistant.answerNonClinicalNote')}
                        </p>

                        {fallbackActions}
                      </div>
                    ) : null}

                    {isClinicalRefused ? (
                      <div className="space-y-2 rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-4 text-[var(--notice-text)]">
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold">
                              {t('aiAssistant.refusedClinicalTitle')}
                            </p>
                            <p className="text-sm leading-relaxed">
                              {t('aiAssistant.refusedClinicalBody')}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {isPatientBlocked ? (
                      <div className="space-y-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-[var(--danger-text)]">
                        <p className="text-sm font-semibold">
                          {entry.source === 'CLIENT_GUARD'
                            ? t('aiAssistant.refusedPatientDataClientTitle')
                            : t('aiAssistant.refusedPatientDataServerTitle')}
                        </p>
                        <p className="text-sm leading-relaxed">
                          {t('aiAssistant.refusedPatientDataBody')}
                        </p>
                        <p className="text-xs font-semibold">
                          {t('aiAssistant.refusedPatientDataRulesLabel')}
                        </p>
                        <ul className="list-disc space-y-1 ps-5 text-xs">
                          {resolvePatientRuleLabels(response.refusalReasonCode).map(
                            (label, idx) => (
                              <li key={`${entry.id}-rule-${idx}`}>{label}</li>
                            ),
                          )}
                        </ul>
                      </div>
                    ) : null}

                    {isNoSource ? (
                      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {t('aiAssistant.noVerifiedSourceTitle')}
                        </p>
                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                          {t('aiAssistant.noVerifiedSourceBody')}
                        </p>
                        {fallbackActions}
                      </div>
                    ) : null}

                    {isRateLimited ? (
                      <div className="space-y-2 rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-4 text-[var(--notice-text)]">
                        <p className="text-sm font-semibold">
                          {t('aiAssistant.rateLimitedTitle')}
                        </p>
                        <p className="text-sm leading-relaxed">
                          {t('aiAssistant.rateLimitedBody')}
                        </p>
                      </div>
                    ) : null}
                    </div>
                  </Card>
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
