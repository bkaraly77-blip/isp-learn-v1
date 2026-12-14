import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  evaluateAssessmentQuestion,
  type AssessmentQuestionEvaluation,
  type ExpressReviewItem,
} from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { formatColonLabel } from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export const EXPRESS_REVIEW_ROUTE_ID = 'express';

export interface ExpressReviewAnswerRecord {
  assessmentId: string;
  questionId: string;
  selectedOptionIds: string[];
  isCorrect: boolean;
}

interface ExpressReviewRunnerProps {
  items: readonly ExpressReviewItem[];
  onCompleteSession: (answers: readonly ExpressReviewAnswerRecord[]) => Promise<void>;
  onNewRound: () => void;
  onExit: () => void;
}

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function ExpressReviewRunner({
  items,
  onCompleteSession,
  onNewRound,
  onExit,
}: ExpressReviewRunnerProps) {
  const { t, i18n } = useTranslation();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedById, setSelectedById] = useState<Record<string, string[]>>({});
  const [evaluationsById, setEvaluationsById] = useState<
    Record<string, AssessmentQuestionEvaluation>
  >({});
  const [isCompleted, setIsCompleted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<FormattedUiError | null>(null);

  if (items.length === 0) {
    return (
      <Card className="space-y-4 text-start">
        <p className="text-sm text-[var(--text-secondary)]">
          {t('assessments.expressEmptyNotice')}
        </p>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
          <span>{t('assessments.expressReturnButton')}</span>
        </button>
      </Card>
    );
  }

  const boundedIndex = Math.min(currentIndex, items.length - 1);
  const currentItem = items[boundedIndex];
  const currentEvaluation = evaluationsById[currentItem.id] ?? null;
  const currentSelected = selectedById[currentItem.id] ?? [];
  const isMulti = currentItem.question.correctOptionIds.length > 1;
  const progressPercent = Math.round(((boundedIndex + 1) / items.length) * 100);
  const stepHeading = `${t('assessments.questionProgressLabel')} ${boundedIndex + 1} / ${items.length}`;

  function handleOptionPress(optionId: string) {
    if (currentEvaluation) {
      return;
    }

    if (!isMulti) {
      const nextSelected = [optionId];
      const evaluation = evaluateAssessmentQuestion(currentItem.question, nextSelected);
      setSelectedById((prev) => ({ ...prev, [currentItem.id]: nextSelected }));
      setEvaluationsById((prev) => ({ ...prev, [currentItem.id]: evaluation }));
      return;
    }

    setSelectedById((prev) => {
      const existing = prev[currentItem.id] ?? [];
      const next = existing.includes(optionId)
        ? existing.filter((id) => id !== optionId)
        : [...existing, optionId];
      return { ...prev, [currentItem.id]: next };
    });
  }

  function handleCheckMultiAnswer() {
    if (currentEvaluation || currentSelected.length === 0) {
      return;
    }
    const evaluation = evaluateAssessmentQuestion(currentItem.question, currentSelected);
    setEvaluationsById((prev) => ({ ...prev, [currentItem.id]: evaluation }));
  }

  async function handleNextOrFinish() {
    if (!currentEvaluation) {
      return;
    }

    if (boundedIndex < items.length - 1) {
      setCurrentIndex((prev) => Math.min(items.length - 1, prev + 1));
      return;
    }

    const finalRecords: ExpressReviewAnswerRecord[] = items.map((item) => {
      const evalResult = evaluationsById[item.id];
      return {
        assessmentId: item.assessmentId,
        questionId: item.question.id,
        selectedOptionIds: evalResult?.selectedOptionIds ?? selectedById[item.id] ?? [],
        isCorrect: evalResult?.isCorrect ?? false,
      };
    });

    setSaveError(null);
    setIsSaving(true);
    try {
      await onCompleteSession(finalRecords);
    } catch (err: unknown) {
      setSaveError(formatUiError(err, t('errors.genericWrite')));
    } finally {
      setIsSaving(false);
      setIsCompleted(true);
    }
  }

  if (isCompleted) {
    const correctCount = items.filter((item) => evaluationsById[item.id]?.isCorrect).length;
    const scorePercent = Math.round((correctCount / items.length) * 100);

    return (
      <Card className="space-y-5 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="brand">
            <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{t('assessments.expressBadge')}</span>
          </Badge>
          <span className="text-sm font-bold tabular-nums text-[var(--brand-text)]">
            {scorePercent}%
          </span>
        </div>

        {saveError ? (
          <StatusAlert variant="error" message={saveError.message} details={saveError.details} />
        ) : null}

        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {t('assessments.expressSummaryTitle')}
          </h2>
          <p className="text-base font-semibold tabular-nums text-[var(--text-primary)]">
            {t('assessments.expressSummaryScore', {
              correct: correctCount,
              total: items.length,
            })}
          </p>
        </div>

        <ul className="space-y-2">
          {items.map((item, idx) => {
            const evalItem = evaluationsById[item.id];
            const isCorrect = Boolean(evalItem?.isCorrect);
            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-start"
              >
                <span className="min-w-0 flex-1 text-xs font-medium leading-relaxed text-[var(--text-primary)] sm:text-sm">
                  {idx + 1}. {resolveLocalizedText(item.question.prompt, i18n.language)}
                </span>
                <Badge variant={isCorrect ? 'success' : 'notice'} className="shrink-0">
                  {isCorrect ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  )}
                  <span>
                    {isCorrect
                      ? t('assessments.questionCorrect')
                      : t('assessments.questionToReview')}
                  </span>
                </Badge>
              </li>
            );
          })}
        </ul>

        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] p-3 text-xs leading-relaxed text-[var(--quiet-notice-text)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--quiet-notice-icon)]"
            aria-hidden={true}
          />
          <p className="font-medium">{t('assessments.expressNonCertifyingReminder')}</p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={onNewRound}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] sm:w-auto"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('assessments.expressNewRoundButton')}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
            <span>{t('assessments.expressReturnButton')}</span>
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 text-start">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="brand">
            <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{t('assessments.expressBadge')}</span>
          </Badge>
          <span className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
            {stepHeading}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={stepHeading}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
        >
          <div
            className="h-full rounded-full bg-[var(--brand-primary)] transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          {t(`assessments.formats.${currentItem.assessmentFormat}`)} ·{' '}
          {resolveLocalizedText(currentItem.assessmentTitle, i18n.language)}
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-bold leading-snug text-[var(--text-primary)] sm:text-lg">
          {resolveLocalizedText(currentItem.question.prompt, i18n.language)}
        </h2>

        <p className="text-xs text-[var(--text-muted)]">
          {isMulti ? t('assessments.multipleChoiceHint') : t('assessments.singleChoiceHint')}
        </p>

        <div className="space-y-2.5">
          {currentItem.question.options.map((option, optIdx) => {
            const isSelected = currentSelected.includes(option.id);
            const isCorrectOption = currentItem.question.correctOptionIds.includes(option.id);
            const letterBadge = OPTION_LETTERS[optIdx] ?? String(optIdx + 1);

            let containerClass =
              'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--surface-subtle)]/60';
            let badgeClass =
              'border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]';

            if (currentEvaluation) {
              if (isCorrectOption) {
                containerClass =
                  'border-[var(--success-border)] bg-[var(--success-bg)] font-medium text-[var(--success-text)]';
                badgeClass = 'bg-[var(--success-border)] text-white';
              } else if (isSelected) {
                containerClass =
                  'border-[var(--notice-border)] bg-[var(--notice-bg)] font-medium text-[var(--notice-text)]';
                badgeClass = 'bg-[var(--notice-border)] text-white';
              }
            } else if (isSelected) {
              containerClass =
                'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-medium text-[var(--text-primary)] ring-1 ring-[var(--brand-primary)]';
              badgeClass = 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]';
            }

            return (
              <button
                key={option.id}
                type="button"
                disabled={Boolean(currentEvaluation)}
                aria-pressed={isSelected}
                onClick={() => handleOptionPress(option.id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl border p-3 text-start text-sm transition-colors disabled:cursor-default sm:p-3.5 sm:text-base ${containerClass}`}
              >
                <span
                  aria-hidden={true}
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${badgeClass}`}
                >
                  {letterBadge}
                </span>
                <span className="min-w-0 flex-1 leading-relaxed">
                  {resolveLocalizedText(option.label, i18n.language)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {isMulti && !currentEvaluation ? (
        <div>
          <button
            type="button"
            disabled={currentSelected.length === 0}
            onClick={handleCheckMultiAnswer}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('assessments.expressCheckAnswerButton')}</span>
          </button>
        </div>
      ) : null}

      {currentEvaluation ? (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={currentEvaluation.isCorrect ? 'success' : 'notice'}>
              {currentEvaluation.isCorrect ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              )}
              <span>
                {currentEvaluation.isCorrect
                  ? t('assessments.questionCorrect')
                  : t('assessments.questionToReview')}
              </span>
            </Badge>
          </div>

          <div className="flex items-start gap-2.5 rounded-e-xl rounded-s-sm border border-[var(--border-subtle)] border-s-4 border-s-[var(--brand-primary)] bg-[var(--surface-subtle)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
            <BookOpen
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-text)]"
              aria-hidden={true}
            />
            <div className="min-w-0 flex-1">
              <strong className="font-semibold">
                {formatColonLabel(t('assessments.rationaleLabel'), i18n.language)}
              </strong>{' '}
              {resolveLocalizedText(currentEvaluation.rationale, i18n.language)}
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleNextOrFinish()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 sm:w-auto"
          >
            <span>
              {boundedIndex < items.length - 1
                ? t('assessments.nextQuestion')
                : t('assessments.expressFinishButton')}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
          </button>
        </div>
      ) : null}
    </Card>
  );
}
