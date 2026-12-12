import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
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
import { Card } from '../../shared/ui/Card';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

interface AssessmentRunnerProps {
  assessment: AssessmentDefinition;
  onSubmitAttempt: (answers: readonly AssessmentAnswer[]) => Promise<FormativeAssessmentEvaluation>;
  onResetFeedback?: () => void;
}

export function AssessmentRunner({
  assessment,
  onSubmitAttempt,
  onResetFeedback,
}: AssessmentRunnerProps) {
  const { t, i18n } = useTranslation();

  const [selectedByQuestion, setSelectedByQuestion] = useState<Record<string, string[]>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});
  const [evaluation, setEvaluation] = useState<FormativeAssessmentEvaluation | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<FormattedUiError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const questions = assessment.questions;
  const boundedIndex = Math.min(activeIndex, Math.max(0, questions.length - 1));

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

    return (
      <fieldset
        key={question.id}
        className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start"
      >
        <legend className="px-1 text-sm font-semibold text-[var(--text-primary)]">
          {index + 1}. {resolveLocalizedText(question.prompt, i18n.language)}
        </legend>

        <p className="text-xs text-[var(--text-muted)]">
          {isMulti ? t('assessments.multipleChoiceHint') : t('assessments.singleChoiceHint')}
        </p>

        <div className="space-y-2">
          {question.options.map((option) => {
            const isChecked = selected.includes(option.id);
            const inputId = `${assessment.id}-${question.id}-${option.id}`;
            return (
              <label
                key={option.id}
                htmlFor={inputId}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                  isChecked
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-medium text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <input
                  id={inputId}
                  type={isMulti ? 'checkbox' : 'radio'}
                  name={`${assessment.id}-${question.id}`}
                  checked={isChecked}
                  onChange={() => toggleOption(question, option.id)}
                  className="h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                />
                <span className="min-w-0 flex-1">
                  {resolveLocalizedText(option.label, i18n.language)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  }

  function renderEvaluationResults(result: FormativeAssessmentEvaluation) {
    return (
      <div className="space-y-4 text-start">
        <StatusAlert variant="success" message={t('assessments.savedAttemptStatus')} />

        <Card className="space-y-3 border-[var(--brand-primary)] bg-[var(--brand-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {t('assessments.resultTitle')}
            </h3>
            <span className="rounded-full bg-[var(--surface-card)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--brand-text)]">
              {t('assessments.scoreLabel')} : {result.attempt.scorePercent}% ({result.correctCount}/
              {result.totalQuestions})
            </span>
          </div>

          <p className="text-sm font-medium text-[var(--text-primary)]">
            {result.attempt.passedFormativeThreshold
              ? t('assessments.thresholdMet')
              : t('assessments.thresholdNotMet')}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('assessments.nonCertifyingResultNote')}
          </p>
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
              <Card key={question.id} className="space-y-2 text-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {index + 1}. {resolveLocalizedText(question.prompt, i18n.language)}
                  </h4>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      qResult.isCorrect
                        ? 'bg-[var(--success-bg)] text-[var(--success-text)]'
                        : 'bg-[var(--notice-bg)] text-[var(--notice-text)]'
                    }`}
                  >
                    {qResult.isCorrect
                      ? t('assessments.thresholdMet')
                      : t('assessments.thresholdNotMet')}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)]">
                  <strong>{t('assessments.yourAnswerLabel')} :</strong> {selectedLabels}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  <strong>{t('assessments.correctAnswerLabel')} :</strong> {expectedLabels}
                </p>
                <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]">
                  <strong>{t('assessments.rationaleLabel')} :</strong>{' '}
                  {resolveLocalizedText(qResult.rationale, i18n.language)}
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

  return (
    <Card className="space-y-5 text-start">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 font-semibold text-[var(--brand-text)]">
            {t(`assessments.formats.${assessment.format}`)}
          </span>
          <span className="tabular-nums text-[var(--text-muted)]">
            {t('assessments.passingThresholdLabel')} : {assessment.passingScorePercent}% ·{' '}
            {questions.length}{' '}
            {questions.length > 1
              ? t('assessments.questionsWord')
              : t('assessments.questionWord')}
          </span>
        </div>

        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          {resolveLocalizedText(assessment.title, i18n.language)}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          {resolveLocalizedText(assessment.instructions, i18n.language)}
        </p>
      </div>

      {(assessment.format === 'CASE_VIGNETTE' ||
        assessment.format === 'CLINICAL_REASONING_SCENARIO') ? (
        <div className="rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3 text-xs font-medium text-[var(--notice-text)]">
          {t('assessments.fictionalCaseNotice')}
        </div>
      ) : null}

      {submitError ? (
        <StatusAlert variant="error" message={submitError.message} details={submitError.details} />
      ) : null}

      {validationError ? <StatusAlert variant="error" message={validationError} /> : null}

      {evaluation ? (
        renderEvaluationResults(evaluation)
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {assessment.format === 'FLASHCARD_SELF_CHECK' && currentQuestion ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                <span>
                  {t('assessments.flashcardProgress')} {boundedIndex + 1} / {questions.length}
                </span>
              </div>

              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <p className="text-base font-semibold text-[var(--text-primary)]">
                  {resolveLocalizedText(currentQuestion.prompt, i18n.language)}
                </p>

                <button
                  type="button"
                  aria-expanded={isFlashcardRevealed}
                  onClick={() => toggleFlashcardReveal(currentQuestion.id)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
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

                {isFlashcardRevealed ? (
                  <div className="space-y-2 rounded-xl border border-[var(--brand-primary)] bg-[var(--brand-soft)] p-3 text-xs text-[var(--text-primary)]">
                    <p>
                      <strong>{t('assessments.correctAnswerLabel')} :</strong>{' '}
                      {currentQuestion.correctOptionIds
                        .map((id) => {
                          const found = currentQuestion.options.find((opt) => opt.id === id);
                          return found ? resolveLocalizedText(found.label, i18n.language) : id;
                        })
                        .join(', ')}
                    </p>
                    <p>
                      <strong>{t('assessments.rationaleLabel')} :</strong>{' '}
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={boundedIndex === 0}
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
                  <span>{t('assessments.previousCard')}</span>
                </button>

                <button
                  type="button"
                  disabled={boundedIndex >= questions.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <span>{t('assessments.nextCard')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
                </button>
              </div>
            </div>
          ) : assessment.format === 'CLINICAL_REASONING_SCENARIO' && currentQuestion ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                <HelpCircle className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
                <span>
                  {t('assessments.scenarioProgress')} {boundedIndex + 1} / {questions.length}
                </span>
              </div>

              {renderQuestionFieldset(currentQuestion, boundedIndex)}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={boundedIndex === 0}
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
                  <span>{t('assessments.previousStep')}</span>
                </button>

                <button
                  type="button"
                  disabled={boundedIndex >= questions.length - 1}
                  onClick={() =>
                    setActiveIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <span>{t('assessments.nextStep')}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((question, index) => renderQuestionFieldset(question, index))}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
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
