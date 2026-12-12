import { ArrowRight, EyeOff, Info, RotateCcw, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ResolvedRecommendation } from '../../core/application';
import { Card } from '../../shared/ui/Card';
import { formatColonLabel } from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

interface RecommendationsPanelProps {
  hasCatalogContent: boolean;
  totalResources: number;
  recommendations: readonly ResolvedRecommendation[];
  dismissedRecommendations: readonly ResolvedRecommendation[];
  onOpenResource: (resourceId: string, learningPathId?: string) => void;
  onOpenAssessment: (assessmentId: string) => void;
  onDismiss: (recommendationId: string) => void;
  onRestore: (recommendationId: string) => void;
  onRestoreAll: () => void;
}

export function RecommendationsPanel({
  hasCatalogContent,
  totalResources,
  recommendations,
  dismissedRecommendations,
  onOpenResource,
  onOpenAssessment,
  onDismiss,
  onRestore,
  onRestoreAll,
}: RecommendationsPanelProps) {
  const { t, i18n } = useTranslation();

  if (!hasCatalogContent || totalResources === 0) {
    return null;
  }

  return (
    <Card className="space-y-4 text-start">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('recommendations.title')}
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">{t('recommendations.subtitle')}</p>
        </div>
        <span className="inline-flex items-center rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
          {t('status.localActiveBadge')}
        </span>
      </div>

      {recommendations.length === 0 && dismissedRecommendations.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {t('recommendations.allCompletedTitle')}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t('recommendations.allCompletedDescription')}
          </p>
        </div>
      ) : null}

      {recommendations.length === 0 && dismissedRecommendations.length > 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {t('recommendations.allDismissedTitle')}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t('recommendations.allDismissedDescription')}
          </p>
        </div>
      ) : null}

      {recommendations.length > 0 ? (
        <ul className="space-y-3">
          {recommendations.map(({ recommendation, resource, learningPath, assessment }) => (
            <li
              key={recommendation.id}
              className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex rounded-full bg-[var(--surface-card)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-text)]">
                    {t(`recommendations.reasons.${recommendation.reasonCode}`)}
                  </span>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {resolveLocalizedText(resource.title, i18n.language)}
                  </h3>
                  {learningPath ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {resolveLocalizedText(learningPath.title, i18n.language)}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => onDismiss(recommendation.id)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>{t('recommendations.dismissButton')}</span>
                </button>
              </div>

              <div className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                  <span>{t('recommendations.whyLabel')}</span>
                </div>
                <p className="text-[var(--text-secondary)]">
                  {resolveLocalizedText(recommendation.explanation, i18n.language)}
                </p>
                <p className="text-[var(--text-muted)]">
                  <strong>{formatColonLabel(t('recommendations.evidenceLabel'), i18n.language)}</strong>{' '}
                  {resolveLocalizedText(recommendation.evidence, i18n.language)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenResource(resource.id, recommendation.learningPathId)
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)]"
                >
                  <span>{t('recommendations.openResourceAction')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                </button>

                {assessment ? (
                  <button
                    type="button"
                    onClick={() => onOpenAssessment(assessment.id)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  >
                    <span>{t('recommendations.openAssessmentAction')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {dismissedRecommendations.length > 0 ? (
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('recommendations.dismissedTitle')} ({dismissedRecommendations.length}{' '}
              {t('recommendations.dismissedCount')})
            </h3>
            <button
              type="button"
              onClick={onRestoreAll}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
              <span>{t('recommendations.restoreAllButton')}</span>
            </button>
          </div>

          <ul className="space-y-2">
            {dismissedRecommendations.map(({ recommendation, resource }) => (
              <li
                key={recommendation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs"
              >
                <span className="font-medium text-[var(--text-secondary)]">
                  {resolveLocalizedText(resource.title, i18n.language)}
                </span>
                <button
                  type="button"
                  onClick={() => onRestore(recommendation.id)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-text)] hover:border-[var(--brand-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                  <span>{t('recommendations.restoreButton')}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
