import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FolderInput,
  History,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import {
  ASSESSMENT_FORMATS,
  HOSPITAL_SERVICES,
  buildExpressReviewQuestions,
  type AssessmentFormat,
  type AssessmentsOverview,
} from '../../core/application';
import type { CanonicalResource, LearningPath } from '../../core/domain';
import { usePinnedHospitalService } from '../../shared/hooks/usePinnedHospitalService';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { formatColonLabel, formatLocaleDateTime } from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { AssessmentRunner } from './AssessmentRunner';
import {
  EXPRESS_REVIEW_ROUTE_ID,
  ExpressReviewRunner,
} from './ExpressReviewRunner';

export function AssessmentsPage() {
  const { t, i18n } = useTranslation();
  const { params, navigate, openAssessment, returnFromAssessment } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();
  const { pinnedServiceId } = usePinnedHospitalService();

  const [overview, setOverview] = useState<AssessmentsOverview | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<AssessmentFormat | 'ALL'>('ALL');
  const [expressRound, setExpressRound] = useState(0);
  const [seenExpressIds, setSeenExpressIds] = useState<string[]>([]);
  const [launchedExpressFromList, setLaunchedExpressFromList] = useState(false);
  const [error, setError] = useState<FormattedUiError | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const selectedId = params.assessmentId ?? null;
  const isExpressMode = params.mode === 'express' || selectedId === EXPRESS_REVIEW_ROUTE_ID;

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
    if (!overview || !selectedId || isExpressMode) {
      return null;
    }
    return overview.assessments.find((item) => item.assessment.id === selectedId) ?? null;
  }, [overview, selectedId, isExpressMode]);

  const expressItems = useMemo(() => {
    if (!overview) {
      return [];
    }
    const allAssessments = overview.assessments.map((item) => item.assessment);
    const resourcesById = new Map<string, CanonicalResource>();
    const pathsById = new Map<string, LearningPath>();
    for (const item of overview.assessments) {
      if (item.resource) {
        resourcesById.set(item.resource.id, item.resource);
      }
      if (item.learningPath) {
        pathsById.set(item.learningPath.id, item.learningPath);
      }
    }
    return buildExpressReviewQuestions(
      allAssessments,
      pinnedServiceId,
      Array.from(resourcesById.values()),
      3,
      {
        excludeItemIds: seenExpressIds,
        seed: expressRound + 1,
        learningPaths: Array.from(pathsById.values()),
      },
    );
  }, [overview, pinnedServiceId, seenExpressIds, expressRound]);

  const pinnedServiceDef = useMemo(
    () =>
      pinnedServiceId
        ? (HOSPITAL_SERVICES.find((item) => item.id === pinnedServiceId) ?? null)
        : null,
    [pinnedServiceId],
  );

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

        {activeItem || isExpressMode ? (
          <button
            type="button"
            onClick={() => {
              setLaunchedExpressFromList(false);
              openAssessment(undefined);
            }}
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

      {overview && overview.hasAssessments && isExpressMode ? (
        <ExpressReviewRunner
          key={expressRound}
          items={expressItems}
          onCompleteSession={async (answers) => {
            await service.recordExpressReviewAttempt({ answers });
            notifyDataChanged();
          }}
          onNewRound={() => {
            setSeenExpressIds((prev) =>
              Array.from(new Set([...prev, ...expressItems.map((item) => item.id)])),
            );
            setExpressRound((prev) => prev + 1);
          }}
          onExit={() => {
            if (launchedExpressFromList) {
              setLaunchedExpressFromList(false);
              openAssessment(undefined);
            } else {
              returnFromAssessment();
            }
          }}
        />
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
                        {formatColonLabel(t('assessments.scoreLabel'), i18n.language)}{' '}
                        {attempt.scorePercent}%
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
                      {formatLocaleDateTime(attempt.completedAt, i18n.language)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {overview && overview.hasAssessments && !activeItem && !isExpressMode ? (
        <div className="space-y-4">
          {expressItems.length > 0 ? (
            <Card
              variant="elevated"
              className="flex flex-col gap-3 border-[var(--brand-soft-border)] bg-[var(--brand-soft)]/30 text-start sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                  <Zap className="h-5 w-5" aria-hidden={true} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {t('assessments.expressBannerTitle')}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('assessments.expressBannerDescription')}
                  </p>
                  {pinnedServiceDef ? (
                    <p className="text-xs font-semibold text-[var(--brand-text)]">
                      {t('assessments.expressBannerPinnedHint', {
                        service: resolveLocalizedText(pinnedServiceDef.title, i18n.language),
                      })}
                    </p>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLaunchedExpressFromList(true);
                  openAssessment(undefined, { mode: 'express' });
                }}
                className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] sm:w-auto sm:text-sm"
              >
                <span>{t('assessments.expressStartButton')}</span>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
              </button>
            </Card>
          ) : null}

          <Card className="space-y-3 text-start">
            <div
              role="group"
              aria-label={t('assessments.filterAll')}
              className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            >
              <button
                type="button"
                aria-pressed={selectedFormat === 'ALL'}
                onClick={() => setSelectedFormat('ALL')}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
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
                    className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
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
                <Card className="flex flex-col gap-3 text-start sm:flex-row sm:items-center sm:justify-between">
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
                        ? ` · ${formatColonLabel(t('assessments.lastScoreLabel'), i18n.language)} ${latestAttempt.scorePercent}%`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAssessment(assessment.id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] sm:self-auto"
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
