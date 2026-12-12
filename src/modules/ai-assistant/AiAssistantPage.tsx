import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  FileText,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import {
  AI_QUESTION_MAX_LENGTH,
  type AiExchangeEntry,
} from '../../core/application';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { StructuredContentRenderer } from '../content-reader/StructuredContentRenderer';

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
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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

  const isLocalOnlyMode = aiService.mode === 'LOCAL_NOOP';
  const locale = i18n.language === 'ar' ? 'ar' : 'fr';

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

  function handleClearHistory() {
    aiService.clearHistory();
    setHistoryRevision((prev) => prev + 1);
    setError(null);
    setStatusMessage(t('aiAssistant.historyClearedStatus'));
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
          {t('aiAssistant.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('aiAssistant.intro')}
        </p>
      </div>

      <NonClinicalNotice />

      <aside
        aria-label={t('aiAssistant.privacyReminderTitle')}
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-start"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-text)]"
            aria-hidden={true}
          />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('aiAssistant.privacyReminderTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('aiAssistant.privacyReminderBody')}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {t('aiAssistant.volatileHistoryNotice')}
            </p>
          </div>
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
                <span className="min-w-0 flex-1 text-[var(--text-secondary)]">
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {t('aiAssistant.contextResourceLabel')}
                  </strong>{' '}
                  {contextTitle ?? contextResourceId}
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedContextFor(contextResourceId)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('aiAssistant.clearContextAction')}</span>
                </button>
              </div>
            ) : null}

            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
              <label
                htmlFor="ai-assistant-question-input"
                className="block text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('aiAssistant.questionLabel')}
              </label>

              <textarea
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

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={!isOnline || isSubmitting || question.trim().length === 0}
                  aria-busy={isSubmitting}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden={true} />
                  <span>
                    {isSubmitting
                      ? t('aiAssistant.submittingButton')
                      : t('aiAssistant.submitButton')}
                  </span>
                </button>
              </div>
            </form>
          </Card>

          <section
            aria-label={t('aiAssistant.exchangeListLabel')}
            aria-live="polite"
            className="space-y-4"
          >
            {exchanges.map((entry) => {
              const { response } = entry;
              const isPatientBlocked = response.status === 'REFUSED_PATIENT_DATA';
              const isClinicalRefused = response.status === 'REFUSED_CLINICAL';
              const isNoSource = response.status === 'NO_VERIFIED_SOURCE';
              const isGeneralPedagogical =
                response.status === 'ANSWERED_GENERAL_PEDAGOGICAL';
              const isRateLimited = response.status === 'RATE_LIMITED';

              return (
                <Card key={entry.id} className="space-y-4 text-start">
                  <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-3">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                      {t('aiAssistant.yourQuestionLabel')}
                    </p>
                    {entry.questionRedacted ? (
                      <p className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-text)]">
                        {t('aiAssistant.redactedQuestionLabel')}
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {entry.questionDisplay}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {t('aiAssistant.assistantResponseLabel')}
                      </span>

                      {response.status === 'ANSWERED' ? (
                        <Badge variant="brand">{t('aiAssistant.statusAnsweredBadge')}</Badge>
                      ) : isGeneralPedagogical ? (
                        <Badge variant="notice">
                          {t('aiAssistant.statusGeneralPedagogicalBadge')}
                        </Badge>
                      ) : isClinicalRefused ? (
                        <Badge variant="notice">
                          {t('aiAssistant.statusRefusedClinicalBadge')}
                        </Badge>
                      ) : isPatientBlocked ? (
                        <Badge variant="danger">
                          {t('aiAssistant.statusRefusedPatientDataBadge')}
                        </Badge>
                      ) : isNoSource ? (
                        <Badge variant="neutral">
                          {t('aiAssistant.statusNoVerifiedSourceBadge')}
                        </Badge>
                      ) : (
                        <Badge variant="notice">{t('aiAssistant.statusRateLimitedBadge')}</Badge>
                      )}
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
                              {response.citations.map((citation, idx) => (
                                <li
                                  key={`${entry.id}-${citation.resourceId}-${citation.sectionId ?? idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                                      <FileText
                                        className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                                        aria-hidden={true}
                                      />
                                      <span className="truncate">{citation.title}</span>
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
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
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
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
