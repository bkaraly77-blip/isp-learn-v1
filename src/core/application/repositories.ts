import type {
  AppMetadataRecord,
  AssessmentAttempt,
  AssessmentDefinition,
  CanonicalResource,
  FavoriteAndPlanEntry,
  ImportSummary,
  LearningEvent,
  LearningPath,
  LocalDataExportBundle,
  LocalStoreSnapshot,
  ProgressProjection,
  ReadingPosition,
  ResourceContent,
  TaxonomyKind,
  TaxonomyNode,
  UserPreferences,
} from '../domain';

export interface AppMetadataRepository {
  get(key: string): Promise<AppMetadataRecord | null>;
  set(record: AppMetadataRecord): Promise<void>;
}

export interface UserPreferencesRepository {
  get(): Promise<UserPreferences | null>;
  save(preferences: UserPreferences): Promise<void>;
}

export interface CatalogRepository {
  listTaxonomy(kind?: TaxonomyKind): Promise<TaxonomyNode[]>;
  upsertTaxonomyNodes(nodes: readonly TaxonomyNode[]): Promise<void>;
  listLearningPaths(): Promise<LearningPath[]>;
  getLearningPathById(id: string): Promise<LearningPath | null>;
  saveLearningPath(path: LearningPath): Promise<void>;
  listResources(): Promise<CanonicalResource[]>;
  getResourceById(id: string): Promise<CanonicalResource | null>;
  saveResource(resource: CanonicalResource): Promise<void>;
  getResourceContent(resourceId: string): Promise<ResourceContent | null>;
  listResourceContents(): Promise<ResourceContent[]>;
  saveResourceContent(content: ResourceContent): Promise<void>;
  listAssessments(): Promise<AssessmentDefinition[]>;
  getAssessmentById(id: string): Promise<AssessmentDefinition | null>;
  saveAssessment(assessment: AssessmentDefinition): Promise<void>;
}

export interface LearningEventFilter {
  resourceId?: string;
  learningPathId?: string;
}

export interface LearningProgressRepository {
  getReadingPosition(resourceId: string): Promise<ReadingPosition | null>;
  listReadingPositions(): Promise<ReadingPosition[]>;
  saveReadingPosition(position: ReadingPosition): Promise<void>;
  appendLearningEvent(event: LearningEvent): Promise<void>;
  listLearningEvents(filter?: LearningEventFilter): Promise<LearningEvent[]>;
  getProgressProjection(id: string): Promise<ProgressProjection | null>;
  listProgressProjections(): Promise<ProgressProjection[]>;
  saveProgressProjection(projection: ProgressProjection): Promise<void>;
  saveAssessmentAttempt(attempt: AssessmentAttempt): Promise<void>;
  listAssessmentAttempts(assessmentId?: string): Promise<AssessmentAttempt[]>;
}

export interface PersonalWorkspaceRepository {
  listEntries(entryType?: FavoriteAndPlanEntry['entryType']): Promise<FavoriteAndPlanEntry[]>;
  getEntryById(id: string): Promise<FavoriteAndPlanEntry | null>;
  saveEntry(entry: FavoriteAndPlanEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
}

export interface LocalBackupRepository {
  exportSnapshot(): Promise<LocalStoreSnapshot>;
  importSnapshot(data: LocalStoreSnapshot, mode: 'REPLACE' | 'MERGE'): Promise<ImportSummary>;
  clearAllData(): Promise<void>;
}

export interface BackupSerializer {
  serializeBundle(bundle: LocalDataExportBundle): string;
  parseAndValidateBundle(rawJson: string): LocalDataExportBundle;
}
