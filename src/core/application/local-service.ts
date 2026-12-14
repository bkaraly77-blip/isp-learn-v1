import {
  IspLearnError,
  buildExpressReviewQuestions,
  canModifyOrSkipWeeklyPlanItem,
  computeLearningPathProgress,
  computeLocalRecommendations,
  computeResourceProgress,
  computeWeeklyPlanSummary,
  evaluateFormativeAssessment,
  isVisibleToLearners,
  searchLocalCorpus,
  type AssessmentAnswer,
  type AssessmentAttempt,
  type AssessmentDefinition,
  type CanonicalResource,
  type ComputedRecommendation,
  type FavoriteEntry,
  type FormativeAssessmentEvaluation,
  type ImportSummary,
  type IsoDateTimeString,
  type LearningEvent,
  type LearningEventType,
  type LearningPath,
  type LearningPathItem,
  type LocalSearchCorpus,
  type LocalSearchOptions,
  type LocalSearchResult,
  type PersonalNoteEntry,
  type ProgressProjection,
  type ReadingPosition,
  type ResourceContent,
  type TaxonomyNode,
  type UserPreferences,
  type WeeklyPlanItem,
  type WeeklyPlanStatus,
  type WeeklyPlanSummary,
} from '../domain';
import type {
  AppMetadataRepository,
  BackupSerializer,
  CatalogRepository,
  LearningProgressRepository,
  LocalBackupRepository,
  PersonalWorkspaceRepository,
  UserPreferencesRepository,
} from './repositories';
import {
  exportLocalDataToJson,
  importLocalDataFromJson,
  recordLearningEventAndRecomputeProgress,
  savePersonalWorkspaceEntry,
  saveReadingPosition,
  updateUserPreferences,
} from './use-cases';

const DISMISSED_RECOMMENDATIONS_KEY = 'dismissed_recommendation_ids';

export interface LocalApplicationServiceDeps {
  appMetadata?: AppMetadataRepository;
  preferences: UserPreferencesRepository;
  catalog: CatalogRepository;
  progress: LearningProgressRepository;
  personalWorkspace: PersonalWorkspaceRepository;
  backup: LocalBackupRepository;
  serializer: BackupSerializer;
  now?: () => IsoDateTimeString;
  createId?: (prefix: string) => string;
}

export interface ResourceWithProgress {
  resource: CanonicalResource;
  progress: ProgressProjection;
  isFavorite: boolean;
}

export interface ResolvedPathItem {
  item: LearningPathItem;
  resource: CanonicalResource;
  progress: ProgressProjection;
  isFavorite: boolean;
}

export interface LearningPathWithProgress {
  path: LearningPath;
  progress: ProgressProjection;
  items: ResolvedPathItem[];
}

export interface ResolvedRecommendation {
  recommendation: ComputedRecommendation;
  resource: CanonicalResource;
  learningPath: LearningPath | null;
  assessment: AssessmentDefinition | null;
}

export interface HomeResumeTarget {
  resource: CanonicalResource;
  progress: ProgressProjection;
  readingPosition: ReadingPosition | null;
  learningPath: LearningPath | null;
  learningPathProgress: ProgressProjection | null;
}

export interface HomeOverview {
  hasCatalogContent: boolean;
  totalPaths: number;
  completedPaths: number;
  inProgressPaths: number;
  totalResources: number;
  completedResources: number;
  inProgressResources: number;
  overallCompletionPercent: number;
  activePaths: LearningPathWithProgress[];
  resumeTarget: HomeResumeTarget | null;
  domains: TaxonomyNode[];
  serviceCounts: Record<string, number>;
  recentActivityCount: number;
  weeklyPlanSummary: WeeklyPlanSummary;
  weeklyPlanItems: WeeklyPlanItem[];
  favoritesCount: number;
  notesCount: number;
  recommendations: ResolvedRecommendation[];
  dismissedRecommendations: ResolvedRecommendation[];
  expressReviewQuestionCount: number;
}

export interface CatalogOverview {
  domains: TaxonomyNode[];
  competencies: TaxonomyNode[];
  paths: LearningPathWithProgress[];
  standaloneResources: ResourceWithProgress[];
  allResources: ResourceWithProgress[];
}

export interface ResourceReaderData {
  resource: CanonicalResource;
  content: ResourceContent | null;
  readingPosition: ReadingPosition | null;
  progress: ProgressProjection;
  isFavorite: boolean;
  favoriteId: string | null;
  notes: PersonalNoteEntry[];
  learningPath: LearningPath | null;
  linkedAssessments: AssessmentDefinition[];
}

export interface LibraryFavoriteItem {
  entry: FavoriteEntry;
  resource: CanonicalResource | null;
  progress: ProgressProjection | null;
}

export interface LibraryNoteItem {
  entry: PersonalNoteEntry;
  resource: CanonicalResource | null;
}

export interface LibraryStorageCounts {
  paths: number;
  resources: number;
  assessments: number;
  assessmentAttempts: number;
  learningEvents: number;
  favorites: number;
  notes: number;
  weeklyPlanItems: number;
}

export interface AssessmentOverviewItem {
  assessment: AssessmentDefinition;
  resource: CanonicalResource | null;
  learningPath: LearningPath | null;
  attempts: AssessmentAttempt[];
  latestAttempt: AssessmentAttempt | null;
}

export interface AssessmentsOverview {
  hasAssessments: boolean;
  assessments: AssessmentOverviewItem[];
  totalAttempts: number;
}

export interface LibraryOverview {
  favorites: LibraryFavoriteItem[];
  notes: LibraryNoteItem[];
  counts: LibraryStorageCounts;
}

export interface ReadingPositionView {
  position: ReadingPosition;
  resource: CanonicalResource | null;
}

export interface ProgressOverview {
  hasCatalogContent: boolean;
  paths: LearningPathWithProgress[];
  resources: ResourceWithProgress[];
  recentEvents: LearningEvent[];
  readingPositions: ReadingPositionView[];
  completedPaths: number;
  completedResources: number;
  totalEvents: number;
}

export interface WeeklyPlanOverview {
  weekIso: string;
  items: WeeklyPlanItem[];
  summary: WeeklyPlanSummary;
  availableResources: CanonicalResource[];
}

export interface LocalApplicationService {
  getHomeOverview(weekIso: string): Promise<HomeOverview>;
  getCatalogOverview(): Promise<CatalogOverview>;
  getResourceReaderData(resourceId: string, learningPathId?: string): Promise<ResourceReaderData | null>;
  markResourceStatus(input: {
    resourceId: string;
    learningPathId?: string;
    action: 'START' | 'COMPLETE' | 'RESET';
  }): Promise<{
    resourceProjection: ProgressProjection;
    updatedPathProjections: ProgressProjection[];
  }>;
  updateReadingPosition(input: {
    resourceId: string;
    sectionId?: string;
    scrollPercent: number;
  }): Promise<ReadingPosition>;
  toggleFavorite(resourceId: string): Promise<{ isFavorite: boolean; entry?: FavoriteEntry }>;
  savePersonalNote(input: {
    id?: string;
    resourceId: string;
    body: string;
  }): Promise<PersonalNoteEntry>;
  deleteWorkspaceEntry(id: string): Promise<void>;
  getLibraryOverview(): Promise<LibraryOverview>;
  getProgressOverview(): Promise<ProgressOverview>;
  getWeeklyPlanOverview(weekIso: string): Promise<WeeklyPlanOverview>;
  saveWeeklyPlanItem(input: {
    id?: string;
    weekIso: string;
    label: string;
    plannedMinutes: number;
    resourceId?: string;
    learningPathId?: string;
    status?: WeeklyPlanStatus;
  }): Promise<WeeklyPlanItem>;
  updateWeeklyPlanItemStatus(id: string, status: WeeklyPlanStatus): Promise<WeeklyPlanItem>;
  exportBackupJson(): Promise<{ json: string; filename: string; exportedAt: IsoDateTimeString }>;
  importBackupJson(rawJson: string, mode: 'REPLACE' | 'MERGE'): Promise<ImportSummary>;
  updatePreferences(
    patch: Partial<Omit<UserPreferences, 'id' | 'updatedAt'>>,
  ): Promise<UserPreferences>;
  getAssessmentsOverview(): Promise<AssessmentsOverview>;
  submitAssessmentAttempt(input: {
    assessmentId: string;
    answers: readonly AssessmentAnswer[];
  }): Promise<FormativeAssessmentEvaluation>;
  recordExpressReviewAttempt(input: {
    answers: readonly {
      assessmentId: string;
      questionId: string;
      selectedOptionIds: readonly string[];
      isCorrect: boolean;
    }[];
  }): Promise<AssessmentAttempt>;
  dismissRecommendation(recommendationId: string): Promise<void>;
  restoreRecommendation(recommendationId: string): Promise<void>;
  restoreAllRecommendations(): Promise<void>;
  getLocalSearchCorpus(): Promise<LocalSearchCorpus>;
  searchLocalCorpus(
    query: string,
    corpus: LocalSearchCorpus,
    options?: LocalSearchOptions,
  ): LocalSearchResult[];
}

function defaultNow(): IsoDateTimeString {
  return new Date().toISOString();
}

function defaultCreateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function mapActionToEventType(action: 'START' | 'COMPLETE' | 'RESET'): LearningEventType {
  switch (action) {
    case 'START':
      return 'RESOURCE_STARTED';
    case 'COMPLETE':
      return 'RESOURCE_COMPLETED';
    case 'RESET':
      return 'RESOURCE_RESET';
  }
}

export function createLocalApplicationService(
  deps: LocalApplicationServiceDeps,
): LocalApplicationService {
  const now = deps.now ?? defaultNow;
  const createId = deps.createId ?? defaultCreateId;
  const inMemoryDismissedIds = new Set<string>();

  async function loadDismissedRecommendationIds(): Promise<string[]> {
    if (!deps.appMetadata) {
      return Array.from(inMemoryDismissedIds);
    }
    const record = await deps.appMetadata.get(DISMISSED_RECOMMENDATIONS_KEY);
    if (!record || typeof record.value !== 'string') {
      return [];
    }
    try {
      const parsed: unknown = JSON.parse(record.value);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string');
      }
      return [];
    } catch {
      return [];
    }
  }

  async function saveDismissedRecommendationIds(ids: readonly string[]): Promise<void> {
    const unique = Array.from(new Set(ids));
    if (!deps.appMetadata) {
      inMemoryDismissedIds.clear();
      for (const id of unique) {
        inMemoryDismissedIds.add(id);
      }
      return;
    }
    await deps.appMetadata.set({
      key: DISMISSED_RECOMMENDATIONS_KEY,
      value: JSON.stringify(unique),
      updatedAt: now(),
    });
  }

  async function normalizeUpdatedPathProjections(
    updatedPathProjections: readonly ProgressProjection[],
    timestamp: IsoDateTimeString,
  ): Promise<ProgressProjection[]> {
    if (updatedPathProjections.length === 0) {
      return [];
    }
    const [allPaths, allResources, allEvents] = await Promise.all([
      deps.catalog.listLearningPaths(),
      deps.catalog.listResources(),
      deps.progress.listLearningEvents(),
    ]);
    const visibleIds = new Set(
      allResources.filter((item) => isVisibleToLearners(item.status)).map((item) => item.id),
    );
    const normalizedProjections: ProgressProjection[] = [];

    for (const projection of updatedPathProjections) {
      const path = allPaths.find((candidate) => candidate.id === projection.targetId);
      if (!path || !isVisibleToLearners(path.status)) {
        continue;
      }
      const visibleItems = path.items.filter((item) => visibleIds.has(item.resourceId));
      if (visibleItems.length !== path.items.length) {
        const visibleProjection = computeLearningPathProgress(
          { ...path, items: visibleItems },
          allEvents,
          timestamp,
        );
        await deps.progress.saveProgressProjection(visibleProjection);
        normalizedProjections.push(visibleProjection);
      } else {
        normalizedProjections.push(projection);
      }
    }

    return normalizedProjections;
  }

  async function loadVisibleCatalogAndProgress() {
    const [allPaths, allResources, events, storedProjections, entries] = await Promise.all([
      deps.catalog.listLearningPaths(),
      deps.catalog.listResources(),
      deps.progress.listLearningEvents(),
      deps.progress.listProgressProjections(),
      deps.personalWorkspace.listEntries(),
    ]);

    const timestamp = now();
    const visibleResources = allResources.filter((resource) => isVisibleToLearners(resource.status));
    const visiblePaths = allPaths.filter((path) => isVisibleToLearners(path.status));

    const resourceById = new Map<string, CanonicalResource>(
      visibleResources.map((resource) => [resource.id, resource]),
    );
    const projectionById = new Map<string, ProgressProjection>(
      storedProjections.map((projection) => [projection.id, projection]),
    );

    const favorites: FavoriteEntry[] = [];
    const notes: PersonalNoteEntry[] = [];
    const weeklyPlanItems: WeeklyPlanItem[] = [];
    const favoriteResourceIds = new Set<string>();

    for (const entry of entries) {
      if (entry.entryType === 'FAVORITE') {
        favorites.push(entry);
        favoriteResourceIds.add(entry.resourceId);
      } else if (entry.entryType === 'NOTE') {
        notes.push(entry);
      } else if (entry.entryType === 'WEEKLY_PLAN') {
        weeklyPlanItems.push(entry);
      }
    }

    const resolveResourceProjection = (resourceId: string): ProgressProjection => {
      const existing = projectionById.get(`resource:${resourceId}`);
      if (existing) {
        return existing;
      }
      return computeResourceProgress(resourceId, events, timestamp);
    };

    const resourcesWithProgress: ResourceWithProgress[] = visibleResources.map((resource) => ({
      resource,
      progress: resolveResourceProjection(resource.id),
      isFavorite: favoriteResourceIds.has(resource.id),
    }));

    const pathsWithProgress: LearningPathWithProgress[] = visiblePaths.map((path) => {
      const items: ResolvedPathItem[] = [...path.items]
        .sort((a, b) => a.order - b.order)
        .reduce<ResolvedPathItem[]>((acc, item) => {
          const resource = resourceById.get(item.resourceId);
          if (!resource) {
            return acc;
          }
          acc.push({
            item,
            resource,
            progress: resolveResourceProjection(resource.id),
            isFavorite: favoriteResourceIds.has(resource.id),
          });
          return acc;
        }, []);

      const visibleOnlyPath: LearningPath = {
        ...path,
        items: items.map((entry) => entry.item),
      };

      const existingPathProjection = projectionById.get(`path:${path.id}`);
      const computedPathProjection = computeLearningPathProgress(
        visibleOnlyPath,
        events,
        timestamp,
      );
      const progress =
        existingPathProjection &&
        existingPathProjection.totalRequiredCount === computedPathProjection.totalRequiredCount &&
        existingPathProjection.totalOptionalCount === computedPathProjection.totalOptionalCount
          ? existingPathProjection
          : computedPathProjection;

      return {
        path: visibleOnlyPath,
        progress,
        items,
      };
    });

    return {
      visibleResources,
      visiblePaths,
      resourceById,
      resourcesWithProgress,
      pathsWithProgress,
      events,
      favorites,
      notes,
      weeklyPlanItems,
      favoriteResourceIds,
    };
  }

  return {
    async getHomeOverview(weekIso) {
      const [
        state,
        allAssessments,
        allAttempts,
        dismissedIds,
        readingPositions,
        domainTaxonomy,
      ] = await Promise.all([
        loadVisibleCatalogAndProgress(),
        deps.catalog.listAssessments(),
        deps.progress.listAssessmentAttempts(),
        loadDismissedRecommendationIds(),
        deps.progress.listReadingPositions(),
        deps.catalog.listTaxonomy('DOMAIN'),
      ]);

      const totalPaths = state.pathsWithProgress.length;
      const completedPaths = state.pathsWithProgress.filter(
        (entry) => entry.progress.status === 'COMPLETED',
      ).length;
      const inProgressPaths = state.pathsWithProgress.filter(
        (entry) => entry.progress.status === 'IN_PROGRESS',
      ).length;

      const totalResources = state.resourcesWithProgress.length;
      const completedResources = state.resourcesWithProgress.filter(
        (entry) => entry.progress.status === 'COMPLETED',
      ).length;
      const inProgressResources = state.resourcesWithProgress.filter(
        (entry) => entry.progress.status === 'IN_PROGRESS',
      ).length;

      const overallCompletionPercent =
        totalResources === 0 ? 0 : Math.round((completedResources / totalResources) * 100);

      const activePaths = state.pathsWithProgress
        .filter((entry) => entry.progress.status === 'IN_PROGRESS')
        .concat(
          state.pathsWithProgress.filter((entry) => entry.progress.status !== 'IN_PROGRESS'),
        )
        .slice(0, 4);

      const readingPositionByResourceId = new Map<string, ReadingPosition>();
      for (const position of readingPositions) {
        if (!position.deletedAt) {
          readingPositionByResourceId.set(position.resourceId, position);
        }
      }

      const parentPathByResourceId = new Map<string, LearningPathWithProgress>();
      for (const pathEntry of state.pathsWithProgress) {
        for (const item of pathEntry.items) {
          if (!parentPathByResourceId.has(item.resource.id)) {
            parentPathByResourceId.set(item.resource.id, pathEntry);
          }
        }
      }

      const resumeCandidates = state.resourcesWithProgress
        .map((entry) => {
          const readingPosition = readingPositionByResourceId.get(entry.resource.id) ?? null;
          const isInProgress = entry.progress.status === 'IN_PROGRESS';
          const hasReadingMarker =
            readingPosition !== null &&
            readingPosition.scrollPercent > 0 &&
            entry.progress.status !== 'COMPLETED';
          if (!isInProgress && !hasReadingMarker) {
            return null;
          }
          const activityTs = entry.progress.lastActivityAt ?? '';
          const readingTs = readingPosition?.lastOpenedAt ?? '';
          const latestTimestamp =
            activityTs.localeCompare(readingTs) >= 0 ? activityTs : readingTs;
          const parentPath = parentPathByResourceId.get(entry.resource.id) ?? null;
          return {
            isInProgress,
            latestTimestamp,
            target: {
              resource: entry.resource,
              progress: entry.progress,
              readingPosition,
              learningPath: parentPath ? parentPath.path : null,
              learningPathProgress: parentPath ? parentPath.progress : null,
            } satisfies HomeResumeTarget,
          };
        })
        .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
        .sort((a, b) => {
          if (a.isInProgress !== b.isInProgress) {
            return a.isInProgress ? -1 : 1;
          }
          return b.latestTimestamp.localeCompare(a.latestTimestamp);
        });

      const resumeTarget = resumeCandidates[0]?.target ?? null;

      const pathResourceIds = new Set<string>();
      const serviceCounts: Record<string, number> = {};
      for (const { path, items } of state.pathsWithProgress) {
        for (const item of items) {
          pathResourceIds.add(item.resource.id);
        }
        const pathServiceIds = new Set<string>([
          ...path.domainIds,
          ...items.flatMap((entry) => entry.resource.domainIds),
        ]);
        for (const serviceId of pathServiceIds) {
          serviceCounts[serviceId] = (serviceCounts[serviceId] ?? 0) + 1;
        }
      }
      for (const { resource } of state.resourcesWithProgress) {
        if (pathResourceIds.has(resource.id)) {
          continue;
        }
        const uniqueIds = new Set(resource.domainIds);
        for (const serviceId of uniqueIds) {
          serviceCounts[serviceId] = (serviceCounts[serviceId] ?? 0) + 1;
        }
      }

      const weeklyPlanItems = state.weeklyPlanItems
        .filter((item) => item.weekIso === weekIso)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const weeklyPlanSummary = computeWeeklyPlanSummary(state.weeklyPlanItems, weekIso);

      const visibleAssessments = allAssessments.filter((assessment) =>
        isVisibleToLearners(assessment.status),
      );
      const pathById = new Map<string, LearningPath>(
        state.visiblePaths.map((path) => [path.id, path]),
      );
      const assessmentById = new Map<string, AssessmentDefinition>(
        visibleAssessments.map((assessment) => [assessment.id, assessment]),
      );

      const recommendationSet = computeLocalRecommendations({
        weekIso,
        paths: state.pathsWithProgress,
        resources: state.resourcesWithProgress,
        weeklyPlanItems: state.weeklyPlanItems,
        assessments: visibleAssessments,
        attempts: allAttempts,
        dismissedIds,
      });

      const resolveRecommendations = (
        items: readonly ComputedRecommendation[],
      ): ResolvedRecommendation[] =>
        items.reduce<ResolvedRecommendation[]>((acc, recommendation) => {
          const resource = state.resourceById.get(recommendation.targetResourceId);
          if (!resource) {
            return acc;
          }
          acc.push({
            recommendation,
            resource,
            learningPath: recommendation.learningPathId
              ? (pathById.get(recommendation.learningPathId) ?? null)
              : null,
            assessment: recommendation.assessmentId
              ? (assessmentById.get(recommendation.assessmentId) ?? null)
              : null,
          });
          return acc;
        }, []);

      const expressReviewQuestionCount = buildExpressReviewQuestions(
        visibleAssessments,
        null,
        state.visibleResources,
        Number.MAX_SAFE_INTEGER,
        { learningPaths: state.visiblePaths },
      ).length;

      return {
        hasCatalogContent: totalPaths > 0 || totalResources > 0,
        totalPaths,
        completedPaths,
        inProgressPaths,
        totalResources,
        completedResources,
        inProgressResources,
        overallCompletionPercent,
        activePaths,
        resumeTarget,
        domains: domainTaxonomy.filter((node) => node.kind === 'DOMAIN'),
        serviceCounts,
        recentActivityCount: state.events.length,
        weeklyPlanSummary,
        weeklyPlanItems,
        favoritesCount: state.favorites.length,
        notesCount: state.notes.length,
        recommendations: resolveRecommendations(recommendationSet.active),
        dismissedRecommendations: resolveRecommendations(recommendationSet.dismissed),
        expressReviewQuestionCount,
      };
    },

    async getCatalogOverview() {
      const [taxonomy, state] = await Promise.all([
        deps.catalog.listTaxonomy(),
        loadVisibleCatalogAndProgress(),
      ]);

      const domains = taxonomy.filter((node) => node.kind === 'DOMAIN');
      const competencies = taxonomy.filter((node) => node.kind === 'COMPETENCY');

      const pathResourceIds = new Set<string>();
      for (const pathEntry of state.pathsWithProgress) {
        for (const item of pathEntry.items) {
          pathResourceIds.add(item.resource.id);
        }
      }

      const standaloneResources = state.resourcesWithProgress.filter(
        (entry) => !pathResourceIds.has(entry.resource.id),
      );

      return {
        domains,
        competencies,
        paths: state.pathsWithProgress,
        standaloneResources,
        allResources: state.resourcesWithProgress,
      };
    },

    async getResourceReaderData(resourceId, learningPathId) {
      const resource = await deps.catalog.getResourceById(resourceId);
      if (!resource || !isVisibleToLearners(resource.status)) {
        return null;
      }

      const [content, readingPosition, events, entries, learningPath, allAssessments] =
        await Promise.all([
          deps.catalog.getResourceContent(resourceId),
          deps.progress.getReadingPosition(resourceId),
          deps.progress.listLearningEvents({ resourceId }),
          deps.personalWorkspace.listEntries(),
          learningPathId ? deps.catalog.getLearningPathById(learningPathId) : Promise.resolve(null),
          deps.catalog.listAssessments(),
        ]);

      const progress = computeResourceProgress(resourceId, events, now());

      const favoriteEntry = entries.find(
        (entry): entry is FavoriteEntry =>
          entry.entryType === 'FAVORITE' && entry.resourceId === resourceId,
      );

      const notes = entries
        .filter(
          (entry): entry is PersonalNoteEntry =>
            entry.entryType === 'NOTE' && entry.resourceId === resourceId,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      const visiblePath =
        learningPath && isVisibleToLearners(learningPath.status) ? learningPath : null;

      const linkedAssessments = allAssessments.filter(
        (assessment) =>
          isVisibleToLearners(assessment.status) &&
          (assessment.resourceId === resourceId ||
            (visiblePath !== null && assessment.learningPathId === visiblePath.id)),
      );

      return {
        resource,
        content,
        readingPosition,
        progress,
        isFavorite: Boolean(favoriteEntry),
        favoriteId: favoriteEntry?.id ?? null,
        notes,
        learningPath: visiblePath,
        linkedAssessments,
      };
    },

    async markResourceStatus(input) {
      const resource = await deps.catalog.getResourceById(input.resourceId);
      if (!resource || !isVisibleToLearners(resource.status)) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'Ressource introuvable ou indisponible dans le catalogue local.',
        );
      }

      const timestamp = now();
      const event: LearningEvent = {
        id: createId('evt'),
        resourceId: input.resourceId,
        ...(input.learningPathId ? { learningPathId: input.learningPathId } : {}),
        type: mapActionToEventType(input.action),
        occurredAt: timestamp,
      };

      const result = await recordLearningEventAndRecomputeProgress(
        {
          progressRepo: deps.progress,
          catalogRepo: deps.catalog,
        },
        event,
        timestamp,
      );

      const normalizedProjections = await normalizeUpdatedPathProjections(
        result.updatedPathProjections,
        timestamp,
      );

      return {
        resourceProjection: result.resourceProjection,
        updatedPathProjections: normalizedProjections,
      };
    },

    async updateReadingPosition(input) {
      const position: ReadingPosition = {
        resourceId: input.resourceId,
        ...(input.sectionId ? { sectionId: input.sectionId } : {}),
        scrollPercent: Math.round(input.scrollPercent),
        lastOpenedAt: now(),
      };
      await saveReadingPosition(deps.progress, position);
      return position;
    },

    async toggleFavorite(resourceId) {
      const entries = await deps.personalWorkspace.listEntries('FAVORITE');
      const existing = entries.find(
        (entry): entry is FavoriteEntry =>
          entry.entryType === 'FAVORITE' && entry.resourceId === resourceId,
      );

      if (existing) {
        await deps.personalWorkspace.deleteEntry(existing.id);
        return { isFavorite: false };
      }

      const timestamp = now();
      const created: FavoriteEntry = {
        id: createId('fav'),
        entryType: 'FAVORITE',
        resourceId,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await savePersonalWorkspaceEntry(deps.personalWorkspace, created);
      return { isFavorite: true, entry: created };
    },

    async savePersonalNote(input) {
      const trimmedBody = input.body.trim();
      if (trimmedBody.length === 0) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'La note personnelle ne peut pas être vide.',
        );
      }

      const timestamp = now();
      const existing = input.id ? await deps.personalWorkspace.getEntryById(input.id) : null;
      const entry: PersonalNoteEntry = {
        id: existing?.id ?? createId('note'),
        entryType: 'NOTE',
        resourceId: input.resourceId,
        body: trimmedBody,
        createdAt: existing?.createdAt ?? timestamp,
        updatedAt: timestamp,
      };

      await savePersonalWorkspaceEntry(deps.personalWorkspace, entry);
      return entry;
    },

    async deleteWorkspaceEntry(id) {
      await deps.personalWorkspace.deleteEntry(id);
    },

    async getLibraryOverview() {
      const [state, allAssessments, allAttempts] = await Promise.all([
        loadVisibleCatalogAndProgress(),
        deps.catalog.listAssessments(),
        deps.progress.listAssessmentAttempts(),
      ]);

      const visibleAssessments = allAssessments.filter((assessment) =>
        isVisibleToLearners(assessment.status),
      );

      const progressByResourceId = new Map<string, ProgressProjection>(
        state.resourcesWithProgress.map((item) => [item.resource.id, item.progress]),
      );

      const favorites: LibraryFavoriteItem[] = [...state.favorites]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((entry) => ({
          entry,
          resource: state.resourceById.get(entry.resourceId) ?? null,
          progress: progressByResourceId.get(entry.resourceId) ?? null,
        }));

      const notes: LibraryNoteItem[] = [...state.notes]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((entry) => ({
          entry,
          resource: state.resourceById.get(entry.resourceId) ?? null,
        }));

      return {
        favorites,
        notes,
        counts: {
          paths: state.visiblePaths.length,
          resources: state.visibleResources.length,
          assessments: visibleAssessments.length,
          assessmentAttempts: allAttempts.length,
          learningEvents: state.events.length,
          favorites: state.favorites.length,
          notes: state.notes.length,
          weeklyPlanItems: state.weeklyPlanItems.length,
        },
      };
    },

    async getProgressOverview() {
      const [state, rawReadingPositions] = await Promise.all([
        loadVisibleCatalogAndProgress(),
        deps.progress.listReadingPositions(),
      ]);

      const completedPaths = state.pathsWithProgress.filter(
        (entry) => entry.progress.status === 'COMPLETED',
      ).length;
      const completedResources = state.resourcesWithProgress.filter(
        (entry) => entry.progress.status === 'COMPLETED',
      ).length;

      const recentEvents = [...state.events]
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .slice(0, 20);

      const readingPositions: ReadingPositionView[] = rawReadingPositions
        .filter((position) => state.resourceById.has(position.resourceId))
        .map((position) => ({
          position,
          resource: state.resourceById.get(position.resourceId) ?? null,
        }));

      return {
        hasCatalogContent: state.pathsWithProgress.length > 0 || state.resourcesWithProgress.length > 0,
        paths: state.pathsWithProgress,
        resources: state.resourcesWithProgress,
        recentEvents,
        readingPositions,
        completedPaths,
        completedResources,
        totalEvents: state.events.length,
      };
    },

    async getWeeklyPlanOverview(weekIso) {
      const [entries, allResources] = await Promise.all([
        deps.personalWorkspace.listEntries('WEEKLY_PLAN'),
        deps.catalog.listResources(),
      ]);

      const allPlanItems = entries.filter(
        (entry): entry is WeeklyPlanItem => entry.entryType === 'WEEKLY_PLAN',
      );
      const items = allPlanItems
        .filter((item) => item.weekIso === weekIso)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const summary = computeWeeklyPlanSummary(allPlanItems, weekIso);
      const availableResources = allResources.filter((resource) =>
        isVisibleToLearners(resource.status),
      );

      return {
        weekIso,
        items,
        summary,
        availableResources,
      };
    },

    async saveWeeklyPlanItem(input) {
      const trimmedLabel = input.label.trim();
      if (trimmedLabel.length === 0) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'Le libellé de l’objectif hebdomadaire est obligatoire.',
        );
      }

      if (!Number.isInteger(input.plannedMinutes) || input.plannedMinutes < 0) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'La durée prévue doit être un nombre entier positif ou nul (en minutes).',
        );
      }

      const timestamp = now();
      const existing = input.id ? await deps.personalWorkspace.getEntryById(input.id) : null;
      const existingPlan =
        existing && existing.entryType === 'WEEKLY_PLAN' ? existing : null;

      const item: WeeklyPlanItem = {
        id: existingPlan?.id ?? createId('plan'),
        entryType: 'WEEKLY_PLAN',
        weekIso: input.weekIso,
        ...(input.resourceId ? { resourceId: input.resourceId } : {}),
        ...(input.learningPathId ? { learningPathId: input.learningPathId } : {}),
        label: trimmedLabel,
        plannedMinutes: input.plannedMinutes,
        status: input.status ?? existingPlan?.status ?? 'PLANNED',
        isOptional: true,
        createdAt: existingPlan?.createdAt ?? timestamp,
        updatedAt: timestamp,
      };

      canModifyOrSkipWeeklyPlanItem(item);
      await savePersonalWorkspaceEntry(deps.personalWorkspace, item);
      return item;
    },

    async updateWeeklyPlanItemStatus(id, status) {
      const existing = await deps.personalWorkspace.getEntryById(id);
      if (!existing || existing.entryType !== 'WEEKLY_PLAN') {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'Élément de programme hebdomadaire introuvable.',
        );
      }

      canModifyOrSkipWeeklyPlanItem(existing);
      const updated: WeeklyPlanItem = {
        ...existing,
        status,
        updatedAt: now(),
      };
      await savePersonalWorkspaceEntry(deps.personalWorkspace, updated);
      return updated;
    },

    async exportBackupJson() {
      const exportedAt = now();
      const json = await exportLocalDataToJson(
        {
          backupRepo: deps.backup,
          serializer: deps.serializer,
        },
        exportedAt,
      );
      const dateSlug = exportedAt.slice(0, 10);
      return {
        json,
        filename: `isp-learn-sauvegarde-${dateSlug}.json`,
        exportedAt,
      };
    },

    async importBackupJson(rawJson, mode) {
      return importLocalDataFromJson(
        {
          backupRepo: deps.backup,
          serializer: deps.serializer,
        },
        rawJson,
        mode,
      );
    },

    async updatePreferences(patch) {
      return updateUserPreferences(deps.preferences, patch, now());
    },

    async getAssessmentsOverview() {
      const [allAssessments, allResources, allPaths, allAttempts] = await Promise.all([
        deps.catalog.listAssessments(),
        deps.catalog.listResources(),
        deps.catalog.listLearningPaths(),
        deps.progress.listAssessmentAttempts(),
      ]);

      const visibleResources = new Map(
        allResources
          .filter((resource) => isVisibleToLearners(resource.status))
          .map((resource) => [resource.id, resource]),
      );
      const visiblePaths = new Map(
        allPaths
          .filter((path) => isVisibleToLearners(path.status))
          .map((path) => [path.id, path]),
      );

      const visibleAssessments = allAssessments.filter((assessment) =>
        isVisibleToLearners(assessment.status),
      );

      const attemptsByAssessmentId = new Map<string, AssessmentAttempt[]>();
      for (const attempt of allAttempts) {
        const list = attemptsByAssessmentId.get(attempt.assessmentId) ?? [];
        list.push(attempt);
        attemptsByAssessmentId.set(attempt.assessmentId, list);
      }

      const items: AssessmentOverviewItem[] = visibleAssessments.map((assessment) => {
        const attempts = [...(attemptsByAssessmentId.get(assessment.id) ?? [])].sort((a, b) =>
          b.completedAt.localeCompare(a.completedAt),
        );
        return {
          assessment,
          resource: assessment.resourceId
            ? (visibleResources.get(assessment.resourceId) ?? null)
            : null,
          learningPath: assessment.learningPathId
            ? (visiblePaths.get(assessment.learningPathId) ?? null)
            : null,
          attempts,
          latestAttempt: attempts[0] ?? null,
        };
      });

      return {
        hasAssessments: items.length > 0,
        assessments: items,
        totalAttempts: allAttempts.length,
      };
    },

    async submitAssessmentAttempt(input) {
      const assessment = await deps.catalog.getAssessmentById(input.assessmentId);
      if (!assessment || !isVisibleToLearners(assessment.status)) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'Évaluation formative introuvable ou indisponible dans le catalogue local.',
        );
      }

      const timestamp = now();
      const evaluation = evaluateFormativeAssessment(assessment, input.answers, {
        attemptId: createId('att'),
        completedAt: timestamp,
      });

      await deps.progress.saveAssessmentAttempt(evaluation.attempt);

      if (assessment.resourceId) {
        const linkedResource = await deps.catalog.getResourceById(assessment.resourceId);
        if (linkedResource && isVisibleToLearners(linkedResource.status)) {
          const event: LearningEvent = {
            id: createId('evt'),
            resourceId: assessment.resourceId,
            ...(assessment.learningPathId ? { learningPathId: assessment.learningPathId } : {}),
            type: 'ASSESSMENT_SUBMITTED',
            scorePercent: evaluation.attempt.scorePercent,
            occurredAt: timestamp,
          };
          const progressResult = await recordLearningEventAndRecomputeProgress(
            {
              progressRepo: deps.progress,
              catalogRepo: deps.catalog,
            },
            event,
            timestamp,
          );
          await normalizeUpdatedPathProjections(progressResult.updatedPathProjections, timestamp);
        }
      }

      return evaluation;
    },

    async recordExpressReviewAttempt(input) {
      if (input.answers.length === 0) {
        throw new IspLearnError(
          'VALIDATION_ERROR',
          'La série de révision express doit contenir au moins une réponse.',
        );
      }

      const correctCount = input.answers.filter((item) => item.isCorrect).length;
      const scorePercent = Math.round((correctCount / input.answers.length) * 100);
      const attempt: AssessmentAttempt = {
        id: createId('att-express'),
        assessmentId: 'express-review',
        answers: input.answers.map((item) => ({
          questionId: `${item.assessmentId}::${item.questionId}`,
          selectedOptionIds: [...item.selectedOptionIds],
        })),
        scorePercent,
        passedFormativeThreshold: scorePercent >= 70,
        isCertifying: false,
        completedAt: now(),
      };

      await deps.progress.saveAssessmentAttempt(attempt);
      return attempt;
    },

    async dismissRecommendation(recommendationId) {
      const current = await loadDismissedRecommendationIds();
      if (!current.includes(recommendationId)) {
        await saveDismissedRecommendationIds([...current, recommendationId]);
      }
    },

    async restoreRecommendation(recommendationId) {
      const current = await loadDismissedRecommendationIds();
      const filtered = current.filter((id) => id !== recommendationId);
      if (filtered.length !== current.length) {
        await saveDismissedRecommendationIds(filtered);
      }
    },

    async restoreAllRecommendations() {
      await saveDismissedRecommendationIds([]);
    },

    async getLocalSearchCorpus() {
      const [taxonomy, allPaths, allResources, resourceContents, allAssessments, allEntries] =
        await Promise.all([
          deps.catalog.listTaxonomy(),
          deps.catalog.listLearningPaths(),
          deps.catalog.listResources(),
          deps.catalog.listResourceContents(),
          deps.catalog.listAssessments(),
          deps.personalWorkspace.listEntries('NOTE'),
        ]);

      const visibleResources = allResources.filter((resource) =>
        isVisibleToLearners(resource.status),
      );
      const visibleResourceIds = new Set(visibleResources.map((resource) => resource.id));

      return {
        taxonomy,
        paths: allPaths.filter((path) => isVisibleToLearners(path.status)),
        resources: visibleResources,
        resourceContents: resourceContents.filter((content) =>
          visibleResourceIds.has(content.resourceId),
        ),
        assessments: allAssessments.filter((assessment) =>
          isVisibleToLearners(assessment.status),
        ),
        notes: allEntries.filter(
          (entry): entry is PersonalNoteEntry =>
            entry.entryType === 'NOTE' && visibleResourceIds.has(entry.resourceId),
        ),
      };
    },

    searchLocalCorpus(query, corpus, options) {
      return searchLocalCorpus(query, corpus, options);
    },
  };
}
