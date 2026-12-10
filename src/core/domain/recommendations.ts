import {
  type ExplainableRecommendation,
  validateRecommendationExplainability,
} from './business-rules';
import { isVisibleToLearners } from './editorial';
import type {
  AssessmentAttempt,
  AssessmentDefinition,
  CanonicalResource,
  LearningPath,
  LearningPathItem,
  LocalizedText,
  ProgressProjection,
  WeeklyPlanItem,
} from './entities';

export type RecommendationReasonCode =
  | 'WEEKLY_PLAN_LINKED'
  | 'CONTINUE_IN_PROGRESS_RESOURCE'
  | 'ASSESSMENT_REINFORCEMENT'
  | 'NEXT_REQUIRED_IN_ACTIVE_PATH'
  | 'START_NEXT_PATH_REQUIRED'
  | 'STANDALONE_UNCOMPLETED_RESOURCE';

export interface ComputedRecommendation extends ExplainableRecommendation {
  reasonCode: RecommendationReasonCode;
  priority: number;
  learningPathId?: string;
  assessmentId?: string;
  weeklyPlanItemId?: string;
  evidence: LocalizedText;
}

export interface LocalRecommendationInput {
  weekIso: string;
  paths: readonly {
    path: LearningPath;
    progress: ProgressProjection;
    items: readonly {
      item: LearningPathItem;
      resource: CanonicalResource;
      progress: ProgressProjection;
    }[];
  }[];
  resources: readonly {
    resource: CanonicalResource;
    progress: ProgressProjection;
  }[];
  weeklyPlanItems: readonly WeeklyPlanItem[];
  assessments: readonly AssessmentDefinition[];
  attempts: readonly AssessmentAttempt[];
  dismissedIds?: readonly string[];
  limit?: number;
}

export interface LocalRecommendationSet {
  active: ComputedRecommendation[];
  dismissed: ComputedRecommendation[];
}

function getLatestAttemptByAssessmentId(
  attempts: readonly AssessmentAttempt[],
): Map<string, AssessmentAttempt> {
  const latest = new Map<string, AssessmentAttempt>();
  for (const attempt of attempts) {
    const existing = latest.get(attempt.assessmentId);
    if (
      !existing ||
      attempt.completedAt.localeCompare(existing.completedAt) > 0 ||
      (attempt.completedAt === existing.completedAt && attempt.id.localeCompare(existing.id) > 0)
    ) {
      latest.set(attempt.assessmentId, attempt);
    }
  }
  return latest;
}

function makeCandidateId(reasonCode: RecommendationReasonCode, targetResourceId: string): string {
  return `rec:${reasonCode}:${targetResourceId}`;
}

/**
 * BR-12 / D-22: Computes deterministic, explainable, reversible recommendations
 * strictly from real local catalog, progress, weekly plan, and formative attempts.
 */
export function computeLocalRecommendations(
  input: LocalRecommendationInput,
): LocalRecommendationSet {
  const visibleResources = input.resources.filter((entry) =>
    isVisibleToLearners(entry.resource.status),
  );
  if (visibleResources.length === 0) {
    return { active: [], dismissed: [] };
  }

  const visibleResourceMap = new Map(
    visibleResources.map((entry) => [entry.resource.id, entry]),
  );
  const visiblePaths = input.paths.filter((entry) => isVisibleToLearners(entry.path.status));
  const visibleAssessments = input.assessments.filter((assessment) =>
    isVisibleToLearners(assessment.status),
  );

  const candidates: ComputedRecommendation[] = [];

  // 1. Weekly plan items planned for the current ISO week linked to a visible resource (priority 100)
  for (const planItem of input.weeklyPlanItems) {
    if (
      planItem.weekIso !== input.weekIso ||
      planItem.status !== 'PLANNED' ||
      !planItem.resourceId
    ) {
      continue;
    }
    const resourceEntry = visibleResourceMap.get(planItem.resourceId);
    if (!resourceEntry) {
      continue;
    }
    const resourceTitleFr = resourceEntry.resource.title.fr;
    const resourceTitleAr = resourceEntry.resource.title.ar ?? resourceTitleFr;

    candidates.push({
      id: makeCandidateId('WEEKLY_PLAN_LINKED', resourceEntry.resource.id),
      targetResourceId: resourceEntry.resource.id,
      reasonCode: 'WEEKLY_PLAN_LINKED',
      priority: 100,
      ...(planItem.learningPathId ? { learningPathId: planItem.learningPathId } : {}),
      weeklyPlanItemId: planItem.id,
      explanation: {
        fr: `Planifiée dans votre programme facultatif de la semaine ${input.weekIso} (« ${planItem.label} »).`,
        ar: `مجدولة في برنامجك الاختياري للأسبوع ${input.weekIso} (« ${planItem.label} »).`,
      },
      evidence: {
        fr: `Objectif hebdomadaire : ${planItem.plannedMinutes} min · Ressource : ${resourceTitleFr}`,
        ar: `الهدف الأسبوعي: ${planItem.plannedMinutes} د · المورد: ${resourceTitleAr}`,
      },
      dismissible: true,
      reversible: true,
    });
  }

  // 2. Resources currently IN_PROGRESS (priority 90)
  for (const entry of visibleResources) {
    if (entry.progress.status !== 'IN_PROGRESS') {
      continue;
    }
    const titleFr = entry.resource.title.fr;
    const titleAr = entry.resource.title.ar ?? titleFr;

    candidates.push({
      id: makeCandidateId('CONTINUE_IN_PROGRESS_RESOURCE', entry.resource.id),
      targetResourceId: entry.resource.id,
      reasonCode: 'CONTINUE_IN_PROGRESS_RESOURCE',
      priority: 90,
      explanation: {
        fr: `Vous avez déjà commencé « ${titleFr} » et cette ressource reste à finaliser à votre rythme.`,
        ar: `لقد بدأت بالفعل « ${titleAr} » ويمكنك إكمالها بالوتيرة التي تناسبك.`,
      },
      evidence: {
        fr: `Statut réel : En cours (${entry.progress.completionPercent}%)`,
        ar: `الحالة الفعلية: قيد التقدم (${entry.progress.completionPercent}%)`,
      },
      dismissible: true,
      reversible: true,
    });
  }

  // 3. Formative assessment reinforcement when the latest attempt is below passingScorePercent (priority 85)
  const latestAttempts = getLatestAttemptByAssessmentId(input.attempts);
  for (const assessment of visibleAssessments) {
    if (!assessment.resourceId) {
      continue;
    }
    const resourceEntry = visibleResourceMap.get(assessment.resourceId);
    if (!resourceEntry) {
      continue;
    }
    const latest = latestAttempts.get(assessment.id);
    if (!latest || latest.passedFormativeThreshold) {
      continue;
    }

    const titleFr = assessment.title.fr;
    const titleAr = assessment.title.ar ?? titleFr;

    candidates.push({
      id: makeCandidateId('ASSESSMENT_REINFORCEMENT', resourceEntry.resource.id),
      targetResourceId: resourceEntry.resource.id,
      reasonCode: 'ASSESSMENT_REINFORCEMENT',
      priority: 85,
      ...(assessment.learningPathId ? { learningPathId: assessment.learningPathId } : {}),
      assessmentId: assessment.id,
      explanation: {
        fr: `Une révision ciblée est suggérée suite à votre dernière tentative formative sur « ${titleFr} » (${latest.scorePercent}% vs repère ${assessment.passingScorePercent}%), sans aucune pénalité.`,
        ar: `نقترح مراجعة مركزة بناءً على آخر محاولة تكوينية في « ${titleAr} » (${latest.scorePercent}% مقابل عتبة التمرن ${assessment.passingScorePercent}%) دون أي غرامة.`,
      },
      evidence: {
        fr: `Dernier score formatif : ${latest.scorePercent}% (seuil indicatif : ${assessment.passingScorePercent}%)`,
        ar: `آخر نتيجة تكوينية: ${latest.scorePercent}% (العتبة الإرشادية: ${assessment.passingScorePercent}%)`,
      },
      dismissible: true,
      reversible: true,
    });
  }

  // 4. Next REQUIRED uncompleted resource in an IN_PROGRESS path (priority 80)
  // 5. First REQUIRED uncompleted resource in a NOT_STARTED path (priority 60)
  for (const pathEntry of visiblePaths) {
    const sortedItems = [...pathEntry.items].sort((a, b) => a.item.order - b.item.order);
    const nextRequired = sortedItems.find(
      (itemEntry) =>
        itemEntry.item.requirement === 'REQUIRED' &&
        isVisibleToLearners(itemEntry.resource.status) &&
        itemEntry.progress.status !== 'COMPLETED',
    );
    if (!nextRequired) {
      continue;
    }

    const pathTitleFr = pathEntry.path.title.fr;
    const pathTitleAr = pathEntry.path.title.ar ?? pathTitleFr;

    if (pathEntry.progress.status === 'IN_PROGRESS') {
      candidates.push({
        id: makeCandidateId('NEXT_REQUIRED_IN_ACTIVE_PATH', nextRequired.resource.id),
        targetResourceId: nextRequired.resource.id,
        reasonCode: 'NEXT_REQUIRED_IN_ACTIVE_PATH',
        priority: 80,
        learningPathId: pathEntry.path.id,
        explanation: {
          fr: `Prochaine étape obligatoire pour faire avancer votre parcours actif « ${pathTitleFr} ».`,
          ar: `الخطوة الإلزامية التالية لمواصلة مسارك النشط « ${pathTitleAr} ».`,
        },
        evidence: {
          fr: `Parcours en cours : ${pathEntry.progress.completedRequiredCount}/${pathEntry.progress.totalRequiredCount} obligatoires (${pathEntry.progress.completionPercent}%)`,
          ar: `مسار قيد التقدم: ${pathEntry.progress.completedRequiredCount}/${pathEntry.progress.totalRequiredCount} موارد إلزامية (${pathEntry.progress.completionPercent}%)`,
        },
        dismissible: true,
        reversible: true,
      });
    } else if (pathEntry.progress.status === 'NOT_STARTED') {
      candidates.push({
        id: makeCandidateId('START_NEXT_PATH_REQUIRED', nextRequired.resource.id),
        targetResourceId: nextRequired.resource.id,
        reasonCode: 'START_NEXT_PATH_REQUIRED',
        priority: 60,
        learningPathId: pathEntry.path.id,
        explanation: {
          fr: `Première ressource obligatoire pour démarrer le parcours local « ${pathTitleFr} ».`,
          ar: `أول مورد إلزامي لبدء المسار المحلي « ${pathTitleAr} ».`,
        },
        evidence: {
          fr: `Parcours non commencé · Durée estimée : ${pathEntry.path.estimatedMinutes} min`,
          ar: `مسار لم يبدأ بعد · المدة المقدرة: ${pathEntry.path.estimatedMinutes} دقيقة`,
        },
        dismissible: true,
        reversible: true,
      });
    }
  }

  // 6. Remaining uncompleted visible resources (priority 40)
  for (const entry of visibleResources) {
    if (entry.progress.status === 'COMPLETED') {
      continue;
    }
    const titleFr = entry.resource.title.fr;
    const titleAr = entry.resource.title.ar ?? titleFr;

    candidates.push({
      id: makeCandidateId('STANDALONE_UNCOMPLETED_RESOURCE', entry.resource.id),
      targetResourceId: entry.resource.id,
      reasonCode: 'STANDALONE_UNCOMPLETED_RESOURCE',
      priority: 40,
      explanation: {
        fr: `Ressource disponible localement et non encore terminée : « ${titleFr} ».`,
        ar: `مورد متوفر محلياً ولم يكتمل بعد: « ${titleAr} ».`,
      },
      evidence: {
        fr: `Durée estimée : ${entry.resource.estimatedMinutes} min · Statut : Non commencé`,
        ar: `المدة المقدرة: ${entry.resource.estimatedMinutes} دقيقة · الحالة: لم يبدأ`,
      },
      dismissible: true,
      reversible: true,
    });
  }

  // Deduplicate by targetResourceId keeping highest priority (and deterministic ID tie-breaker)
  const sortedCandidates = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return a.id.localeCompare(b.id);
  });

  const bestByResourceId = new Map<string, ComputedRecommendation>();
  for (const candidate of sortedCandidates) {
    const check = validateRecommendationExplainability(candidate);
    if (!check.valid) {
      continue;
    }
    if (!bestByResourceId.has(candidate.targetResourceId)) {
      bestByResourceId.set(candidate.targetResourceId, candidate);
    }
  }

  const dismissedSet = new Set(input.dismissedIds ?? []);
  const limit = input.limit ?? 5;
  const active: ComputedRecommendation[] = [];
  const dismissed: ComputedRecommendation[] = [];

  for (const rec of bestByResourceId.values()) {
    if (dismissedSet.has(rec.id)) {
      dismissed.push(rec);
    } else if (active.length < limit) {
      active.push(rec);
    }
  }

  return { active, dismissed };
}
