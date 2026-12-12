import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  RotateCcw,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AssessmentAnswer,
  AssessmentDefinition,
  AssessmentQuestion,
  FormativeAssessmentEvaluation,
} from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { formatColonLabel } from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

interface AssessmentRunnerProps {
  assessment: AssessmentDefinition;
  onSubmitAttempt: (answers: readonly AssessmentAnswer[]) => Promise<FormativeAssessmentEvaluation>;
  onResetFeedback?: () => void;
}

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function AssessmentRunner({
  assessment,
  onSubmitAttempt,
  onResetFeedback,
}: AssessmentRunnerProps) {
  const { t, i18n } = useTranslation();

  const questions = assessment.questions;
  const supportsFocusToggle =
    (assessment.format === 'MCQ' || assessment.format === 'CASE_VIGNETTE') &&
    questions.length > 1;

  const [selectedByQuestion, setSelectedByQuestion] = useState<Record<string, string[]>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'focus' | 'list'>(
    supportsFocusToggle ? 'focus' : 'list',
  );
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});
  const [evaluation, setEvaluation] = useState<FormativeAssessmentEvaluation | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<FormattedUiError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const boundedIndex = Math.min(activeIndex, Math.max(0, questions.length - 1));
  const answeredCount = questions.filter(
    (question) => (selectedByQuestion[question.id]?.length ?? 0) > 0,
  ).length;
  const progressPercent =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  function toggleOption(question: AssessmentQuestion, optionId: string) {
    setValidationError(null);
    setSelectedByQuestion((prev) => {
      const current = prev[question.id] ?? [];
      if (question.correctOptionIds.length <= 1) {
        return { ...prev, [question.id]: [optionId] };
      }
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
      return { ...prev, [question.id]: next };
    });
  }

  function toggleFlashcardReveal(questionId: string) {
    setRevealedCardIds((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  }

  function handleRetry() {
    setSelectedByQuestion({});
    setActiveIndex(0);
    setRevealedCardIds({});
    setEvaluation(null);
    setValidationError(null);
    setSubmitError(null);
    onResetFeedback?.();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    const hasAnySelection = questions.some(
      (question) => (selectedByQuestion[question.id]?.length ?? 0) > 0,
    );
    if (!hasAnySelection) {
      setValidationError(t('assessments.selectAnswerPrompt'));
      return;
    }

    const answers: AssessmentAnswer[] = questions.map((question) => ({
      questionId: question.id,
      selectedOptionIds: selectedByQuestion[question.id] ?? [],
    }));

    setIsSubmitting(true);
    try {
      const result = await onSubmitAttempt(answers);
      setEvaluation(result);
    } catch (err: unknown) {
      setSubmitError(formatUiError(err, t('errors.genericWrite')));
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderQuestionFieldset(question: AssessmentQuestion, index: number) {
    const isMulti = question.correctOptionIds.length > 1;
    const selected = selectedByQuestion[question.id] ?? [];
    const promptId = `${assessment.id}-${question.id}-prompt`;
    const isCaseVignette = assessment.format === 'CASE_VIGNETTE';
    const isCompactFlashcardGrid =
      assessment.format === 'FLASHCARD_SELF_CHECK' && question.options.length === 2;

    const optionsMarkup = (
      <>
        <p className="text-xs text-[var(--text-muted)]">
          {isMulti ? t('assessments.multipleChoiceHint') : t('assessments.singleChoiceHint')}
        </p>

        <div className={isCompactFlashcardGrid ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2.5'}>
          {question.options.map((option, optIdx) => {
            const isChecked = selected.includes(option.id);
            const inputId = `${assessment.id}-${question.id}-${option.id}`;
            const letterBadge = OPTION_LETTERS[optIdx] ?? String(optIdx + 1);

            return (
              <div
                key={option.id}
                className={`relative flex min-h-14 items-center gap-2.5 rounded-xl border p-3 text-sm transition-colors sm:gap-3 sm:p-4 ${
                  isChecked
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-medium text-[var(--text-primary)] ring-1 ring-[var(--brand-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/60'
                }`}
              >
                <span
                  aria-hidden={true}
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                    isChecked
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {letterBadge}
                </span>

                <input
                  id={inputId}
                  type={isMulti ? 'checkbox' : 'radio'}
                  name={`${assessment.id}-${question.id}`}
                  checked={isChecked}
                  onChange={() => toggleOption(question, option.id)}
                  className="relative z-10 h-5 w-5 shrink-0 cursor-pointer accent-[var(--brand-primary)]"
                />

                <label
                  htmlFor={inputId}
                  className="min-w-0 flex-1 cursor-pointer leading-relaxed after:absolute after:inset-0 sm:text-base"
                >
                  {resolveLocalizedText(option.label, i18n.language)}
                </label>
              </div>
            );
          })}
        </div>
      </>
    );

    if (isCaseVignette) {
      return (
        <div key={question.id} className="space-y-3 text-start">
          <div className="rounded-2xl border border-[var(--info-border)]/70 bg-[var(--info-bg)]/60 p-3.5 text-start sm:p-4">
            <p
              id={promptId}
              className="text-sm font-semibold leading-relaxed text-[var(--text-primary)] sm:text-base"
            >
              {index + 1}. {resolveLocalizedText(question.prompt, i18n.language)}
            </p>
          </div>
          <fieldset
            aria-labelledby={promptId}
            className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 p-3 text-start sm:p-4"
          >
            {optionsMarkup}
          </fieldset>
        </div>
      );
    }

    return (
      <fieldset
        key={question.id}
        className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 p-3 text-start sm:p-4"
      >
        <legend className="px-1 text-base font-semibold leading-snug text-[var(--text-primary)]">
          {index + 1}. {resolveLocalizedText(question.prompt, i18n.language)}
        </legend>

        {optionsMarkup}
      </fieldset>
    );
  }

  function renderEvaluationResults(result: FormativeAssessmentEvaluation) {
    const score = result.attempt.scorePercent;
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

    return (
      <div className="space-y-5 text-start">
        <StatusAlert variant="success" message={t('assessments.savedAttemptStatus')} />

        <Card
          className={`space-y-4 ${
            result.attempt.passedFormativeThreshold
              ? 'border-[var(--success-border)]/70 bg-[var(--success-bg)]/70'
              : 'border-[var(--brand-soft-border)] bg-[var(--brand-soft)]/70'
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
              <svg
                className="h-20 w-20 -rotate-90"
                viewBox="0 0 80 80"
                aria-hidden={true}
              >
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="7"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke={
                    result.attempt.passedFormativeThreshold
                      ? 'var(--success-border)'
                      : 'var(--brand-primary)'
                  }
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute text-sm font-bold tabular-nums text-[var(--text-primary)]">
                {score}%
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {t('assessments.resultTitle')}
                </h3>
                <Badge variant={result.attempt.passedFormativeThreshold ? 'success' : 'notice'}>
                  {result.attempt.passedFormativeThreshold ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  )}
                  <span>
                    {result.attempt.passedFormativeThreshold
                      ? t('assessments.thresholdMet')
                      : t('assessments.thresholdNotMet')}
                  </span>
                </Badge>
              </div>

              <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {formatColonLabel(t('assessments.scoreLabel'), i18n.language)} {score}% (
                {result.correctCount}/{result.totalQuestions})
              </p>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('assessments.nonCertifyingResultNote')}
              </p>
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
            <div
              className={`h-full transition-[width] duration-300 ${
                result.attempt.passedFormativeThreshold
                  ? 'bg-[var(--success-border)]'
                  : 'bg-[var(--brand-primary)]'
              }`}
              style={{ width: `${score}%` }}
            />
          </div>
        </Card>

        <div className="space-y-3">
          {questions.map((question, index) => {
            const qResult = result.questionResults[index];
            if (!qResult) {
              return null;
            }
            const optionLabelById = new Map(
              question.options.map((opt) => [
                opt.id,
                resolveLocalizedText(opt.label, i18n.language),
              ]),
            );
            const selectedLabels =
              qResult.selectedOptionIds.length > 0
                ? qResult.selectedOptionIds.map((id) => optionLabelById.get(id) ?? id).join(', ')
                : '—';
            const expectedLabels = qResult.correctOptionIds
              .map((id) => optionLabelById.get(id) ?? id)
              .join(', ');

            return (
              <Card key={question.id} className="space-y-3 text-start">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h4 className="min-w-0 flex-1 text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-base">
                    {index + 1}. {resolveLocalizedText(question.prompt, i18n.language)}
                  </h4>
                  <Badge variant={qResult.isCorrect ? 'success' : 'notice'}>
                    {qResult.isCorrect ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    )}
                    <span>
                      {qResult.isCorrect
                        ? t('assessments.questionCorrect')
                        : t('assessments.questionToReview')}
                    </span>
                  </Badge>
                </div>

                <div className="space-y-1 text-sm text-[var(--text-secondary)]">
                  <p>
                    <strong className="text-[var(--text-primary)]">
                      {formatColonLabel(t('assessments.yourAnswerLabel'), i18n.language)}
                    </strong>{' '}
                    {selectedLabels}
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">
                      {formatColonLabel(t('assessments.correctAnswerLabel'), i18n.language)}
                    </strong>{' '}
                    {expectedLabels}
                  </p>
                </div>

                <div className="flex items-start gap-2.5 rounded-e-xl rounded-s-sm border border-[var(--border-subtle)] border-s-4 border-s-[var(--brand-primary)] bg-[var(--surface-subtle)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
                  <BookOpen
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-text)]"
                    aria-hidden={true}
                  />
                  <div>
                    <strong className="font-semibold">
                      {formatColonLabel(t('assessments.rationaleLabel'), i18n.language)}
                    </strong>{' '}
                    {resolveLocalizedText(qResult.rationale, i18n.language)}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{t('assessments.retryButton')}</span>
        </button>
      </div>
    );
  }

  const currentQuestion = questions[boundedIndex];
  const isFlashcardRevealed = currentQuestion ? Boolean(revealedCardIds[currentQuestion.id]) : false;

  const isStepBasedFormat =
    assessment.format === 'FLASHCARD_SELF_CHECK' ||
    assessment.format === 'CLINICAL_REASONING_SCENARIO' ||
    (supportsFocusToggle && viewMode === 'focus');

  const progressHeading =
    assessment.format === 'FLASHCARD_SELF_CHECK'
      ? `${t('assessments.flashcardProgress')} ${boundedIndex + 1} / ${questions.length}`
      : assessment.format === 'CLINICAL_REASONING_SCENARIO'
        ? `${t('assessments.scenarioProgress')} ${boundedIndex + 1} / ${questions.length}`
        : isStepBasedFormat
          ? `${t('assessments.questionProgressLabel')} ${boundedIndex + 1} / ${questions.length}`
          : `${questions.length} ${
              questions.length > 1 ? t('assessments.questionsWord') : t('assessments.questionWord')
            }`;

  return (
    <Card className="space-y-5 text-start">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="brand">{t(`assessments.formats.${assessment.format}`)}</Badge>
          <span className="tabular-nums text-[var(--text-muted)]">
            {formatColonLabel(t('assessments.passingThresholdLabel'), i18n.language)}{' '}
            {assessment.passingScorePercent}% · {questions.length}{' '}
            {questions.length > 1
              ? t('assessments.questionsWord')
              : t('assessments.questionWord')}
          </span>
        </div>

        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          {resolveLocalizedText(assessment.title, i18n.language)}
        </h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {resolveLocalizedText(assessment.instructions, i18n.language)}
        </p>
      </div>

      {assessment.format === 'CASE_VIGNETTE' ||
      assessment.format === 'CLINICAL_REASONING_SCENARIO' ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] p-3 text-xs font-medium text-[var(--info-text)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{t('assessments.fictionalCaseNotice')}</span>
        </div>
      ) : null}

      {submitError ? (
        <StatusAlert variant="error" message={submitError.message} details={submitError.details} />
      ) : null}

      {validationError ? <StatusAlert variant="error" message={validationError} /> : null}

      {evaluation ? (
        renderEvaluationResults(evaluation)
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
          {/* Progress Header + Optional Focus/List Mode Toggle */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                {assessment.format === 'CLINICAL_REASONING_SCENARIO' ? (
                  <HelpCircle className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
                ) : null}
                <span>{progressHeading}</span>
                <span className="rounded-full bg-[var(--surface-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {answeredCount} / {questions.length} {t('assessments.answeredProgressLabel')}
                </span>
              </div>

              {supportsFocusToggle ? (
                <div
                  role="group"
                  aria-label={t('assessments.viewModeGroupLabel')}
                  className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === 'focus'}
                    onClick={() => setViewMode('focus')}
                    className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      viewMode === 'focus'
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t('assessments.focusModeLabel')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                    className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      viewMode === 'list'
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t('assessments.listModeLabel')}
                  </button>
                </div>
              ) : null}
            </div>

            <div
              role="progressbar"
              aria-label={progressHeading}
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-card)]"
            >
              <div
                className="h-full bg-[var(--brand-primary)] transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {assessment.format === 'FLASHCARD_SELF_CHECK' && currentQuestion ? (
            <div className="space-y-5">
              <div
                className={`mx-auto max-w-xl space-y-4 rounded-2xl border-2 p-4 text-center shadow-[var(--shadow-card)] transition-colors sm:p-6 ${
                  isFlashcardRevealed
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]/35'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                }`}
              >
                <div className="flex justify-center">
                  <Badge variant={isFlashcardRevealed ? 'brand' : 'neutral'}>
                    {isFlashcardRevealed
                      ? t('assessments.flashcardBackLabel')
                      : t('assessments.flashcardFrontLabel')}
                  </Badge>
                </div>

                <p className="text-lg font-bold leading-relaxed text-[var(--text-primary)]">
                  {resolveLocalizedText(currentQuestion.prompt, i18n.language)}
                </p>

                <div className="flex justify-center">
                  <button
                    type="button"
                    aria-expanded={isFlashcardRevealed}
                    onClick={() => toggleFlashcardReveal(currentQuestion.id)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  >
                    {isFlashcardRevealed ? (
                      <EyeOff className="h-4 w-4 shrink-0" aria-hidden={true} />
                    ) : (
                      <Eye className="h-4 w-4 shrink-0" aria-hidden={true} />
                    )}
                    <span>
                      {isFlashcardRevealed
                        ? t('assessments.hideAnswer')
                        : t('assessments.revealAnswer')}
                    </span>
                  </button>
                </div>

                {isFlashcardRevealed ? (
                  <div className="space-y-2 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--surface-card)] p-4 text-start text-sm leading-relaxed text-[var(--text-primary)]">
                    <p>
                      <strong className="text-[var(--brand-text)]">
                        {formatColonLabel(t('assessments.correctAnswerLabel'), i18n.language)}
                      </strong>{' '}
                      {currentQuestion.correctOptionIds
                        .map((id) => {
                          const found = currentQuestion.options.find((opt) => opt.id === id);
                          return found ? resolveLocalizedText(found.label, i18n.language) : id;
                        })
                        .join(', ')}
                    </p>
                    <p>
                      <strong>
                        {formatColonLabel(t('assessments.rationaleLabel'), i18n.language)}
                      </strong>{' '}
                      {resolveLocalizedText(currentQuestion.rationale, i18n.language)}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('assessments.selfCheckPrompt')}
                </p>
                {renderQuestionFieldset(currentQuestion, boundedIndex)}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={boundedIndex === 0}
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                  <span>{t('assessments.previousCard')}</span>
                </button>

                <button
                  type="button"
                  disabled={boundedIndex >= questions.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <span>{t('assessments.nextCard')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                </button>
              </div>
            </div>
          ) : assessment.format === 'CLINICAL_REASONING_SCENARIO' && currentQuestion ? (
            <div className="space-y-4">
              {renderQuestionFieldset(currentQuestion, boundedIndex)}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={boundedIndex === 0}
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                  <span>{t('assessments.previousStep')}</span>
                </button>

                <button
                  type="button"
                  disabled={boundedIndex >= questions.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <span>{t('assessments.nextStep')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                </button>
              </div>
            </div>
          ) : supportsFocusToggle && viewMode === 'focus' && currentQuestion ? (
            <div className="space-y-4">
              {renderQuestionFieldset(currentQuestion, boundedIndex)}

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={boundedIndex === 0}
                    onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                    <span>{t('assessments.previousQuestion')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={boundedIndex >= questions.length - 1}
                    onClick={() =>
                      setActiveIndex((prev) => Math.min(questions.length - 1, prev + 1))
                    }
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                      boundedIndex < questions.length - 1
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{t('assessments.nextQuestion')}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
                  </button>
                </div>

                <div className="flex gap-1.5 overflow-x-auto py-1">
                  {questions.map((question, idx) => {
                    const isCurrent = idx === boundedIndex;
                    const isAnswered = (selectedByQuestion[question.id]?.length ?? 0) > 0;
                    return (
                      <button
                        key={question.id}
                        type="button"
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-label={`${t('assessments.questionProgressLabel')} ${idx + 1}`}
                        onClick={() => setActiveIndex(idx)}
                        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                          isCurrent
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                            : isAnswered
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((question, index) => renderQuestionFieldset(question, index))}
            </div>
          )}

          <div className="border-t border-[var(--border-subtle)] pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 sm:w-auto ${
                isStepBasedFormat && boundedIndex < questions.length - 1
                  ? 'border border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-on-primary)]'
                  : 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{t('assessments.submitButton')}</span>
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
