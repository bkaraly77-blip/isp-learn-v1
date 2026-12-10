import type {
  IsoDateTimeString,
  LearningEvent,
  LearningPath,
  LearningPathItem,
  ProgressProjection,
  ProgressStatus,
  WeeklyPlanItem,
} from './entities';

function compareEventsChronologically(a: LearningEvent, b: LearningEvent): number {
  const timeCmp = a.occurredAt.localeCompare(b.occurredAt);
  if (timeCmp !== 0) {
    return timeCmp;
  }
  return a.id.localeCompare(b.id);
}

/**
 * BR-04: Computes pedagogical progress strictly from LearningEvent records,
 * completely independent from ReadingPosition.
 */
export function computeResourceProgress(
  resourceId: string,
  events: readonly LearningEvent[],
  recomputedAt: IsoDateTimeString,
): ProgressProjection {
  const resourceEvents = events
    .filter((event) => event.resourceId === resourceId)
    .sort(compareEventsChronologically);

  let status: ProgressStatus = 'NOT_STARTED';
  let lastActivityAt: IsoDateTimeString | undefined;

  for (const event of resourceEvents) {
    lastActivityAt = event.occurredAt;
    switch (event.type) {
      case 'RESOURCE_RESET':
        status = 'NOT_STARTED';
        break;
      case 'RESOURCE_STARTED':
        if (status === 'NOT_STARTED') {
          status = 'IN_PROGRESS';
        }
        break;
      case 'ASSESSMENT_SUBMITTED':
        if (status === 'NOT_STARTED') {
          status = 'IN_PROGRESS';
        }
        break;
      case 'RESOURCE_COMPLETED':
        status = 'COMPLETED';
        break;
    }
  }

  const completedRequiredCount = status === 'COMPLETED' ? 1 : 0;

  return {
    id: `resource:${resourceId}`,
    scope: 'RESOURCE',
    targetId: resourceId,
    status,
    completedRequiredCount,
    totalRequiredCount: 1,
    completedOptionalCount: 0,
    totalOptionalCount: 0,
    completionPercent: status === 'COMPLETED' ? 100 : 0,
    ...(lastActivityAt ? { lastActivityAt } : {}),
    recomputedAt,
  };
}

function deduplicatePathItems(items: readonly LearningPathItem[]): LearningPathItem[] {
  const byResourceId = new Map<string, LearningPathItem>();
  for (const item of items) {
    if (!byResourceId.has(item.resourceId)) {
      byResourceId.set(item.resourceId, item);
    }
  }
  return Array.from(byResourceId.values()).sort((a, b) => a.order - b.order);
}

/**
 * BR-01 / BR-02 / BR-03 / BR-04: Computes deterministic LearningPath progression.
 * Optional resources never block path completion.
 */
export function computeLearningPathProgress(
  path: LearningPath,
  events: readonly LearningEvent[],
  recomputedAt: IsoDateTimeString,
): ProgressProjection {
  const uniqueItems = deduplicatePathItems(path.items);

  let totalRequiredCount = 0;
  let completedRequiredCount = 0;
  let totalOptionalCount = 0;
  let completedOptionalCount = 0;
  let hasAnyActivity = false;

  const trackedResourceIds = new Set<string>();

  for (const item of uniqueItems) {
    trackedResourceIds.add(item.resourceId);
    const itemProjection = computeResourceProgress(item.resourceId, events, recomputedAt);

    if (itemProjection.status !== 'NOT_STARTED') {
      hasAnyActivity = true;
    }

    if (item.requirement === 'REQUIRED') {
      totalRequiredCount += 1;
      if (itemProjection.status === 'COMPLETED') {
        completedRequiredCount += 1;
      }
    } else {
      totalOptionalCount += 1;
      if (itemProjection.status === 'COMPLETED') {
        completedOptionalCount += 1;
      }
    }
  }

  const requiredRatio =
    totalRequiredCount === 0 ? 0 : completedRequiredCount / totalRequiredCount;

  const completionPercent =
    totalRequiredCount === 0 ? 0 : Math.round(requiredRatio * 100);

  let status: ProgressStatus = 'NOT_STARTED';
  if (
    totalRequiredCount > 0 &&
    requiredRatio >= path.completionCriteria.minRequiredResourceRatio
  ) {
    status = 'COMPLETED';
  } else if (hasAnyActivity) {
    status = 'IN_PROGRESS';
  }

  let lastActivityAt: IsoDateTimeString | undefined;
  for (const event of events) {
    if (event.learningPathId === path.id || trackedResourceIds.has(event.resourceId)) {
      if (!lastActivityAt || event.occurredAt.localeCompare(lastActivityAt) > 0) {
        lastActivityAt = event.occurredAt;
      }
    }
  }

  return {
    id: `path:${path.id}`,
    scope: 'LEARNING_PATH',
    targetId: path.id,
    status,
    completedRequiredCount,
    totalRequiredCount,
    completedOptionalCount,
    totalOptionalCount,
    completionPercent,
    ...(lastActivityAt ? { lastActivityAt } : {}),
    recomputedAt,
  };
}

export interface WeeklyPlanSummary {
  weekIso: string;
  totalCount: number;
  plannedCount: number;
  doneCount: number;
  skippedCount: number;
  totalPlannedMinutes: number;
  completedMinutes: number;
  penaltyCount: 0;
  hasOverduePenalty: false;
}

/**
 * BR-05: Summarizes a flexible weekly plan without penalties for skipped or modified items.
 */
export function computeWeeklyPlanSummary(
  items: readonly WeeklyPlanItem[],
  weekIso: string,
): WeeklyPlanSummary {
  const weekItems = items.filter((item) => item.weekIso === weekIso);

  let plannedCount = 0;
  let doneCount = 0;
  let skippedCount = 0;
  let totalPlannedMinutes = 0;
  let completedMinutes = 0;

  for (const item of weekItems) {
    totalPlannedMinutes += item.plannedMinutes;
    if (item.status === 'PLANNED') {
      plannedCount += 1;
    } else if (item.status === 'DONE') {
      doneCount += 1;
      completedMinutes += item.plannedMinutes;
    } else if (item.status === 'SKIPPED') {
      skippedCount += 1;
    }
  }

  return {
    weekIso,
    totalCount: weekItems.length,
    plannedCount,
    doneCount,
    skippedCount,
    totalPlannedMinutes,
    completedMinutes,
    penaltyCount: 0,
    hasOverduePenalty: false,
  };
}
