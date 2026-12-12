import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FolderInput,
  History,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import {
  ASSESSMENT_FORMATS,
  type AssessmentFormat,
  type AssessmentsOverview,
} from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { AssessmentRunner } from './AssessmentRunner';

function formatAttemptDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso.slice(0, 16).replace('T', ' ');
  }
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-DZ' : 'fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function AssessmentsPage() {
  const { t, i18n } = useTranslation();
  const { params, navigate, openAssessment, returnFromAssessment } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();

  const [overview, setOverview] = useState<AssessmentsOverview | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<AssessmentFormat | 'ALL'>('ALL');
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const selectedId = params.assessmentId ?? null;

  useEffect(() => {
    let active = true;

    void service
      .getAssessmentsOverview()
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

  const filteredAssessments = useMemo(() => {
    if (!overview) {
      return [];
    }
    if (selectedFormat === 'ALL') {
      return overview.assessments;
    }
    return overview.assessments.filter((item) => item.assessment.format === selectedFormat);
  }, [overview, selectedFormat]);

  const activeItem = useMemo(() => {
    if (!overview || !selectedId) {
      return null;
    }
    return overview.assessments.find((item) => item.assessment.id === selectedId) ?? null;
  }, [overview, selectedId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={returnFromAssessment}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
          <span>{t('a11y.backToPrevious')}</span>
        </button>

        {activeItem ? (
          <button
            type="button"
            onClick={() => openAssessment(undefined)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <span>{t('assessments.backToList')}</span>
          </button>
        ) : null}
      </div>

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('assessments.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('assessments.intro')}
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--quiet-notice-border)] bg-[var(--quiet-notice-bg)] px-4 py-3 text-start text-sm text-[var(--quiet-notice-text)]">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--quiet-notice-icon)]"
          aria-hidden={true}
        />
        <p className="font-medium">{t('assessments.nonCertifyingBanner')}</p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && !overview.hasAssessments ? (
        <HonestStateCard
          icon={ClipboardCheck}
          badge={t('status.localActiveBadge')}
          title={t('assessments.emptyTitle')}
          description={t('assessments.emptyDescription')}
          variant="local"
        >
          <button
            type="button"
            onClick={() => navigate('library')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
          >
            <FolderInput className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{t('assessments.goToImport')}</span>
          </button>
        </HonestStateCard>
      ) : null}

      {overview && overview.hasAssessments && activeItem ? (
        <div className="space-y-5">
          <AssessmentRunner
            key={activeItem.assessment.id}
            assessment={activeItem.assessment}
            onSubmitAttempt={async (answers) => {
              const evaluation = await service.submitAssessmentAttempt({
                assessmentId: activeItem.assessment.id,
                answers,
              });
              notifyDataChanged();
              return evaluation;
            }}
          />

          <Card className="space-y-3 text-start">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--brand-text)]" aria-hidden={true} />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {t('assessments.historyTitle')} ({activeItem.attempts.length})
              </h2>
            </div>

            {activeItem.attempts.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t('assessments.emptyHistory')}</p>
            ) : (
              <ul className="space-y-2">
                {activeItem.attempts.map((attempt) => (
                  <li
                    key={attempt.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                        {t('assessments.scoreLabel')} : {attempt.scorePercent}%
                      </span>
                      <Badge variant={attempt.passedFormativeThreshold ? 'success' : 'notice'}>
                        {attempt.passedFormativeThreshold ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                        )}
                        <span>
                          {attempt.passedFormativeThreshold
                            ? t('assessments.thresholdMet')
                            : t('assessments.thresholdNotMet')}
                        </span>
                      </Badge>
                    </div>
                    <time
                      dateTime={attempt.completedAt}
                      className="text-[var(--text-muted)] tabular-nums"
                    >
                      {formatAttemptDate(attempt.completedAt, i18n.language)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {overview && overview.hasAssessments && !activeItem ? (
        <div className="space-y-4">
          <Card className="space-y-3 text-start">
            <div
              role="group"
              aria-label={t('assessments.filterAll')}
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={selectedFormat === 'ALL'}
                onClick={() => setSelectedFormat('ALL')}
                className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selectedFormat === 'ALL'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {t('assessments.filterAll')}
              </button>
              {ASSESSMENT_FORMATS.map((format) => {
                const isSelected = selectedFormat === format;
                return (
                  <button
                    key={format}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedFormat(format)}
                    className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t(`assessments.formats.${format}`)}
                  </button>
                );
              })}
            </div>
          </Card>

          <ul className="space-y-3">
            {filteredAssessments.map(({ assessment, resource, attempts, latestAttempt }) => (
              <li key={assessment.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3 text-start">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="brand">
                        {t(`assessments.formats.${assessment.format}`)}
                      </Badge>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        {assessment.questions.length}{' '}
                        {assessment.questions.length > 1
                          ? t('assessments.questionsWord')
                          : t('assessments.questionWord')}
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {resolveLocalizedText(assessment.title, i18n.language)}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {resolveLocalizedText(assessment.instructions, i18n.language)}
                    </p>
                    <p className="text-xs tabular-nums text-[var(--text-muted)]">
                      {resource
                        ? `${resolveLocalizedText(resource.title, i18n.language)} · `
                        : ''}
                      {attempts.length} {t('assessments.attemptsCountLabel')}
                      {latestAttempt
                        ? ` · ${t('assessments.lastScoreLabel')} : ${latestAttempt.scorePercent}%`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAssessment(assessment.id)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                  >
                    <span>{t('assessments.startOrResume')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                  </button>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
