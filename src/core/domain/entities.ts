import type { EditorialStatus } from './editorial';

export const OFFICIAL_STORE_NAMES = [
  'app_metadata',
  'user_preferences',
  'taxonomy_catalog',
  'learning_paths',
  'resources_catalog',
  'resource_contents',
  'assessments_catalog',
  'reading_positions',
  'learning_events',
  'progress_projections',
  'assessment_attempts',
  'favorites_and_plans',
  'watch_items_cache',
  'sync_outbox_meta',
] as const;

export type StoreName = (typeof OFFICIAL_STORE_NAMES)[number];

export type IsoDateTimeString = string;
export type LocaleCode = 'fr' | 'ar';
export type ThemePreference = 'light' | 'dark' | 'system';
export type FontScalePreference = 'sm' | 'md' | 'lg' | 'xl';

export interface LocalizedText {
  fr: string;
  ar?: string;
}

export type ResourceKind =
  | 'LESSON'
  | 'PROCEDURE'
  | 'CASE_STUDY'
  | 'SHEET'
  | 'QUIZ'
  | 'FLASHCARDS';

export type AssessmentFormat =
  | 'MCQ'
  | 'CASE_VIGNETTE'
  | 'FLASHCARD_SELF_CHECK'
  | 'CLINICAL_REASONING_SCENARIO';

export type CompletionRequirement = 'REQUIRED' | 'OPTIONAL';

export interface AppMetadataRecord {
  key: string;
  value: string | number | boolean | null;
  updatedAt: IsoDateTimeString;
}

export interface UserPreferences {
  id: 'default';
  language: LocaleCode;
  theme: ThemePreference;
  fontScale: FontScalePreference;
  reducedMotionOverride: boolean;
  searchHistoryEnabled: boolean;
  onboardingCompleted: boolean;
  updatedAt: IsoDateTimeString;
  deletedAt?: IsoDateTimeString | null;
  serverRevision?: string | null;
}

export type TaxonomyKind = 'DOMAIN' | 'COMPETENCY';

export interface TaxonomyNode {
  id: string;
  kind: TaxonomyKind;
  code: string;
  title: LocalizedText;
  description?: LocalizedText;
  parentId?: string;
  order: number;
  updatedAt: IsoDateTimeString;
}

export interface LearningPathItem {
  resourceId: string;
  order: number;
  requirement: CompletionRequirement;
}

export interface LearningPathCompletionCriteria {
  minRequiredResourceRatio: number;
  minAssessmentScorePercent?: number;
}

export interface LearningPath {
  id: string;
  slug: string;
  title: LocalizedText;
  summary: LocalizedText;
  learningObjectives: LocalizedText[];
  completionCriteria: LearningPathCompletionCriteria;
  domainIds: string[];
  competencyIds: string[];
  items: LearningPathItem[];
  estimatedMinutes: number;
  status: EditorialStatus;
  version: string;
  updatedAt: IsoDateTimeString;
}

export interface CanonicalResource {
  id: string;
  slug: string;
  kind: ResourceKind;
  title: LocalizedText;
  summary: LocalizedText;
  learningObjectives: LocalizedText[];
  domainIds: string[];
  competencyIds: string[];
  estimatedMinutes: number;
  status: EditorialStatus;
  version: string;
  publishedAt?: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
  nonClinicalDisclaimer: true;
  containsRealPatientData: false;
}

export interface ResourceSection {
  id: string;
  heading: string;
  bodyMarkdown: string;
  order: number;
}

export interface BibliographicReference {
  id: string;
  citation: string;
  url?: string;
  year?: number;
}

export interface LocalizedResourceContentVariant {
  sections: ResourceSection[];
  references?: BibliographicReference[];
  keyTakeaways?: string[];
}

export interface ResourceContent {
  resourceId: string;
  version: string;
  locale: LocaleCode;
  sections: ResourceSection[];
  references: BibliographicReference[];
  keyTakeaways: string[];
  locales?: Partial<Record<LocaleCode, LocalizedResourceContentVariant>>;
  updatedAt: IsoDateTimeString;
}

export interface AssessmentOption {
  id: string;
  label: LocalizedText;
}

export interface AssessmentQuestion {
  id: string;
  prompt: LocalizedText;
  options: AssessmentOption[];
  correctOptionIds: string[];
  rationale: LocalizedText;
}

export interface AssessmentDefinition {
  id: string;
  resourceId?: string;
  learningPathId?: string;
  format: AssessmentFormat;
  title: LocalizedText;
  instructions: LocalizedText;
  passingScorePercent: number;
  isCertifying: false;
  questions: AssessmentQuestion[];
  status: EditorialStatus;
  version: string;
  updatedAt: IsoDateTimeString;
}

export interface ReadingPosition {
  resourceId: string;
  sectionId?: string;
  scrollPercent: number;
  lastOpenedAt: IsoDateTimeString;
  deletedAt?: IsoDateTimeString | null;
  serverRevision?: string | null;
}

export type LearningEventType =
  | 'RESOURCE_STARTED'
  | 'RESOURCE_COMPLETED'
  | 'RESOURCE_RESET'
  | 'ASSESSMENT_SUBMITTED';

export interface LearningEvent {
  id: string;
  resourceId: string;
  learningPathId?: string;
  type: LearningEventType;
  scorePercent?: number;
  occurredAt: IsoDateTimeString;
}

export type ProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface ProgressProjection {
  id: string;
  scope: 'RESOURCE' | 'LEARNING_PATH';
  targetId: string;
  status: ProgressStatus;
  completedRequiredCount: number;
  totalRequiredCount: number;
  completedOptionalCount: number;
  totalOptionalCount: number;
  completionPercent: number;
  lastActivityAt?: IsoDateTimeString;
  recomputedAt: IsoDateTimeString;
}

export interface AssessmentAnswer {
  questionId: string;
  selectedOptionIds: string[];
}

export interface AssessmentAttempt {
  id: string;
  assessmentId: string;
  resourceId?: string;
  learningPathId?: string;
  answers: AssessmentAnswer[];
  scorePercent: number;
  passedFormativeThreshold: boolean;
  isCertifying: false;
  completedAt: IsoDateTimeString;
}

export interface FavoriteEntry {
  id: string;
  entryType: 'FAVORITE';
  resourceId: string;
  createdAt: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
  deletedAt?: IsoDateTimeString | null;
  serverRevision?: string | null;
}

export interface PersonalNoteEntry {
  id: string;
  entryType: 'NOTE';
  resourceId: string;
  body: string;
  createdAt: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
  deletedAt?: IsoDateTimeString | null;
  serverRevision?: string | null;
}

export type WeeklyPlanStatus = 'PLANNED' | 'DONE' | 'SKIPPED';

export interface WeeklyPlanItem {
  id: string;
  entryType: 'WEEKLY_PLAN';
  weekIso: string;
  resourceId?: string;
  learningPathId?: string;
  label: string;
  plannedMinutes: number;
  status: WeeklyPlanStatus;
  isOptional: true;
  createdAt: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
  deletedAt?: IsoDateTimeString | null;
  serverRevision?: string | null;
}

export type FavoriteAndPlanEntry = FavoriteEntry | PersonalNoteEntry | WeeklyPlanItem;

export interface WatchItemCache {
  id: string;
  title: LocalizedText;
  summary: LocalizedText;
  sourceName: string;
  sourceUrl?: string;
  publishedAt: IsoDateTimeString;
  domainIds: string[];
  status: EditorialStatus;
  reviewedAt?: IsoDateTimeString;
  nonClinicalDisclaimer?: true;
  containsRealPatientData?: false;
  cachedAt: IsoDateTimeString;
}

export const SYNC_OUTBOX_STATUSES = [
  'DISABLED_IN_J1',
  'PENDING',
  'IN_FLIGHT',
  'SYNCED',
  'FAILED_RETRYABLE',
  'DEAD_LETTER',
] as const;

export type SyncOutboxOperation = 'CREATE' | 'UPDATE' | 'DELETE';
export type SyncOutboxStatus = (typeof SYNC_OUTBOX_STATUSES)[number];
export type LegacySyncOutboxStatusV1 = 'DISABLED_IN_J1' | 'PENDING' | 'SYNCED' | 'FAILED';

export interface LegacySyncOutboxMetaRecordV1 {
  id: string;
  entityStore: StoreName;
  entityId: string;
  operation: SyncOutboxOperation;
  status: LegacySyncOutboxStatusV1;
  createdAt: IsoDateTimeString;
}

export interface SyncOutboxMetaRecord {
  id: string;
  idempotencyKey: string;
  entityStore: StoreName;
  entityId: string;
  operation: SyncOutboxOperation;
  payload: Record<string, unknown>;
  baseRevision: string | null;
  clientTimestamp: IsoDateTimeString;
  status: SyncOutboxStatus;
  attemptCount: number;
  nextRetryAt: IsoDateTimeString | null;
  inFlightSince: IsoDateTimeString | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  createdAt: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
}

export type AnySyncOutboxMetaRecord = SyncOutboxMetaRecord | LegacySyncOutboxMetaRecordV1;

export interface LocalStoreSnapshot {
  app_metadata: AppMetadataRecord[];
  user_preferences: UserPreferences[];
  taxonomy_catalog: TaxonomyNode[];
  learning_paths: LearningPath[];
  resources_catalog: CanonicalResource[];
  resource_contents: ResourceContent[];
  assessments_catalog: AssessmentDefinition[];
  reading_positions: ReadingPosition[];
  learning_events: LearningEvent[];
  progress_projections: ProgressProjection[];
  assessment_attempts: AssessmentAttempt[];
  favorites_and_plans: FavoriteAndPlanEntry[];
  watch_items_cache: WatchItemCache[];
  sync_outbox_meta: AnySyncOutboxMetaRecord[];
}

export interface LocalDataExportBundle {
  schemaVersion: 1;
  appName: 'ISP-Learn';
  milestone: 'J1';
  exportedAt: IsoDateTimeString;
  nonClinicalNotice: string;
  data: LocalStoreSnapshot;
}

export interface ImportSummary {
  mode: 'REPLACE' | 'MERGE';
  countsByStore: Record<StoreName, number>;
  totalRecordsImported: number;
}
