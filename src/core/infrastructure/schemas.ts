import { z } from 'zod';
import {
  AI_RESPONSE_STATUSES,
  ALLOWED_EDITORIAL_MEDIA_MIME_TYPES,
  ASSESSMENT_FORMATS,
  AUDIT_ACTIONS,
  AUDIT_ACTOR_TYPES,
  EDITORIAL_MEDIA_BUCKET,
  EDITORIAL_STATUSES,
  ISP_ROLES,
  IspLearnError,
  OFFICIAL_STORE_NAMES,
  REVIEWER_ACTOR_TYPES,
  REVIEW_OUTCOMES,
  REVIEW_TRACKS,
  SYNC_OUTBOX_STATUSES,
  type DomainErrorCode,
} from '../domain';

export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const nonEmptyStringSchema = z.string().trim().min(1);
export const editorialStatusSchema = z.enum(EDITORIAL_STATUSES);
export const storeNameSchema = z.enum(OFFICIAL_STORE_NAMES);
export const localeCodeSchema = z.enum(['fr', 'ar']);

export const localizedTextSchema = z.strictObject({
  fr: nonEmptyStringSchema,
  ar: nonEmptyStringSchema.optional(),
});

export const appMetadataRecordSchema = z.strictObject({
  key: nonEmptyStringSchema,
  value: z.union([z.string(), z.number().finite(), z.boolean(), z.null()]),
  updatedAt: isoDateTimeSchema,
});

export const userPreferencesSchema = z.strictObject({
  id: z.literal('default'),
  language: localeCodeSchema,
  theme: z.enum(['light', 'dark', 'system']),
  fontScale: z.enum(['sm', 'md', 'lg', 'xl']),
  reducedMotionOverride: z.boolean(),
  searchHistoryEnabled: z.boolean(),
  onboardingCompleted: z.boolean(),
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable().optional(),
  serverRevision: nonEmptyStringSchema.nullable().optional(),
});

export const taxonomyNodeSchema = z.strictObject({
  id: nonEmptyStringSchema,
  kind: z.enum(['DOMAIN', 'COMPETENCY']),
  code: nonEmptyStringSchema,
  title: localizedTextSchema,
  description: localizedTextSchema.optional(),
  parentId: nonEmptyStringSchema.optional(),
  order: z.number().int().min(0),
  updatedAt: isoDateTimeSchema,
});

export const learningPathItemSchema = z.strictObject({
  resourceId: nonEmptyStringSchema,
  order: z.number().int().min(0),
  requirement: z.enum(['REQUIRED', 'OPTIONAL']),
});

export const learningPathCompletionCriteriaSchema = z.strictObject({
  minRequiredResourceRatio: z.number().gt(0).lte(1),
  minAssessmentScorePercent: z.number().min(0).max(100).optional(),
});

export const learningPathSchema = z.strictObject({
  id: nonEmptyStringSchema,
  slug: nonEmptyStringSchema,
  title: localizedTextSchema,
  summary: localizedTextSchema,
  learningObjectives: z.array(localizedTextSchema),
  completionCriteria: learningPathCompletionCriteriaSchema,
  domainIds: z.array(nonEmptyStringSchema),
  competencyIds: z.array(nonEmptyStringSchema),
  items: z.array(learningPathItemSchema),
  estimatedMinutes: z.number().int().min(0),
  status: editorialStatusSchema,
  version: nonEmptyStringSchema,
  updatedAt: isoDateTimeSchema,
});

export const canonicalResourceSchema = z.strictObject({
  id: nonEmptyStringSchema,
  slug: nonEmptyStringSchema,
  kind: z.enum(['LESSON', 'PROCEDURE', 'CASE_STUDY', 'SHEET', 'QUIZ', 'FLASHCARDS']),
  title: localizedTextSchema,
  summary: localizedTextSchema,
  learningObjectives: z.array(localizedTextSchema),
  domainIds: z.array(nonEmptyStringSchema),
  competencyIds: z.array(nonEmptyStringSchema),
  estimatedMinutes: z.number().int().min(0),
  status: editorialStatusSchema,
  version: nonEmptyStringSchema,
  publishedAt: isoDateTimeSchema.optional(),
  updatedAt: isoDateTimeSchema,
  nonClinicalDisclaimer: z.literal(true),
  containsRealPatientData: z.literal(false),
});

export const resourceSectionSchema = z.strictObject({
  id: nonEmptyStringSchema,
  heading: nonEmptyStringSchema,
  bodyMarkdown: z.string(),
  order: z.number().int().min(0),
});

export const bibliographicReferenceSchema = z.strictObject({
  id: nonEmptyStringSchema,
  citation: nonEmptyStringSchema,
  url: z.url().optional(),
  year: z.number().int().min(1900).max(2100).optional(),
});

export const localizedResourceContentVariantSchema = z.strictObject({
  sections: z.array(resourceSectionSchema),
  references: z.array(bibliographicReferenceSchema).optional(),
  keyTakeaways: z.array(nonEmptyStringSchema).optional(),
});

export const resourceContentSchema = z.strictObject({
  resourceId: nonEmptyStringSchema,
  version: nonEmptyStringSchema,
  locale: localeCodeSchema,
  sections: z.array(resourceSectionSchema),
  references: z.array(bibliographicReferenceSchema),
  keyTakeaways: z.array(nonEmptyStringSchema),
  locales: z
    .strictObject({
      fr: localizedResourceContentVariantSchema.optional(),
      ar: localizedResourceContentVariantSchema.optional(),
    })
    .optional(),
  updatedAt: isoDateTimeSchema,
});

export const assessmentOptionSchema = z.strictObject({
  id: nonEmptyStringSchema,
  label: localizedTextSchema,
});

export const assessmentQuestionSchema = z.strictObject({
  id: nonEmptyStringSchema,
  prompt: localizedTextSchema,
  options: z.array(assessmentOptionSchema).min(1),
  correctOptionIds: z.array(nonEmptyStringSchema).min(1),
  rationale: localizedTextSchema,
});

export const assessmentDefinitionSchema = z.strictObject({
  id: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema.optional(),
  learningPathId: nonEmptyStringSchema.optional(),
  format: z.enum([
    'MCQ',
    'CASE_VIGNETTE',
    'FLASHCARD_SELF_CHECK',
    'CLINICAL_REASONING_SCENARIO',
  ]),
  title: localizedTextSchema,
  instructions: localizedTextSchema,
  passingScorePercent: z.number().min(0).max(100),
  isCertifying: z.literal(false),
  questions: z.array(assessmentQuestionSchema),
  status: editorialStatusSchema,
  version: nonEmptyStringSchema,
  updatedAt: isoDateTimeSchema,
});

export const readingPositionSchema = z.strictObject({
  resourceId: nonEmptyStringSchema,
  sectionId: nonEmptyStringSchema.optional(),
  scrollPercent: z.number().min(0).max(100),
  lastOpenedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable().optional(),
  serverRevision: nonEmptyStringSchema.nullable().optional(),
});

export const learningEventSchema = z.strictObject({
  id: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema,
  learningPathId: nonEmptyStringSchema.optional(),
  type: z.enum([
    'RESOURCE_STARTED',
    'RESOURCE_COMPLETED',
    'RESOURCE_RESET',
    'ASSESSMENT_SUBMITTED',
  ]),
  scorePercent: z.number().min(0).max(100).optional(),
  occurredAt: isoDateTimeSchema,
});

export const progressProjectionSchema = z.strictObject({
  id: nonEmptyStringSchema,
  scope: z.enum(['RESOURCE', 'LEARNING_PATH']),
  targetId: nonEmptyStringSchema,
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']),
  completedRequiredCount: z.number().int().min(0),
  totalRequiredCount: z.number().int().min(0),
  completedOptionalCount: z.number().int().min(0),
  totalOptionalCount: z.number().int().min(0),
  completionPercent: z.number().min(0).max(100),
  lastActivityAt: isoDateTimeSchema.optional(),
  recomputedAt: isoDateTimeSchema,
});

export const assessmentAnswerSchema = z.strictObject({
  questionId: nonEmptyStringSchema,
  selectedOptionIds: z.array(nonEmptyStringSchema),
});

export const assessmentAttemptSchema = z.strictObject({
  id: nonEmptyStringSchema,
  assessmentId: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema.optional(),
  learningPathId: nonEmptyStringSchema.optional(),
  answers: z.array(assessmentAnswerSchema),
  scorePercent: z.number().min(0).max(100),
  passedFormativeThreshold: z.boolean(),
  isCertifying: z.literal(false),
  completedAt: isoDateTimeSchema,
});

export const favoriteEntrySchema = z.strictObject({
  id: nonEmptyStringSchema,
  entryType: z.literal('FAVORITE'),
  resourceId: nonEmptyStringSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable().optional(),
  serverRevision: nonEmptyStringSchema.nullable().optional(),
});

export const personalNoteEntrySchema = z.strictObject({
  id: nonEmptyStringSchema,
  entryType: z.literal('NOTE'),
  resourceId: nonEmptyStringSchema,
  body: nonEmptyStringSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable().optional(),
  serverRevision: nonEmptyStringSchema.nullable().optional(),
});

export const weeklyPlanItemSchema = z.strictObject({
  id: nonEmptyStringSchema,
  entryType: z.literal('WEEKLY_PLAN'),
  weekIso: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema.optional(),
  learningPathId: nonEmptyStringSchema.optional(),
  label: nonEmptyStringSchema,
  plannedMinutes: z.number().int().min(0),
  status: z.enum(['PLANNED', 'DONE', 'SKIPPED']),
  isOptional: z.literal(true),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable().optional(),
  serverRevision: nonEmptyStringSchema.nullable().optional(),
});

export const favoriteAndPlanEntrySchema = z.discriminatedUnion('entryType', [
  favoriteEntrySchema,
  personalNoteEntrySchema,
  weeklyPlanItemSchema,
]);

export const watchItemCacheSchema = z.strictObject({
  id: nonEmptyStringSchema,
  title: localizedTextSchema,
  summary: localizedTextSchema,
  sourceName: nonEmptyStringSchema,
  sourceUrl: z.url().optional(),
  publishedAt: isoDateTimeSchema,
  domainIds: z.array(nonEmptyStringSchema),
  status: editorialStatusSchema,
  reviewedAt: isoDateTimeSchema.optional(),
  nonClinicalDisclaimer: z.literal(true).optional(),
  containsRealPatientData: z.literal(false).optional(),
  cachedAt: isoDateTimeSchema,
});

export const remoteWatchRowSchema = z.object({
  id: nonEmptyStringSchema,
  title_fr: nonEmptyStringSchema,
  title_ar: nonEmptyStringSchema.nullable().optional(),
  summary_fr: nonEmptyStringSchema,
  summary_ar: nonEmptyStringSchema.nullable().optional(),
  source_name: nonEmptyStringSchema,
  source_url: z.url().refine((value) => value.trim().toLowerCase().startsWith('https://'), {
    message: 'L’URL source distante doit utiliser HTTPS.',
  }),
  published_at: isoDateTimeSchema,
  domain_ids: z.array(nonEmptyStringSchema).default([]),
  status: editorialStatusSchema,
  reviewed_at: isoDateTimeSchema.nullable().optional(),
  non_clinical_disclaimer: z.literal(true),
  contains_real_patient_data: z.literal(false),
  updated_at: isoDateTimeSchema.optional(),
});

export const remoteWithdrawnWatchRowSchema = z.object({
  id: nonEmptyStringSchema,
  status: z.enum(['SUSPENDED', 'ARCHIVED']),
  updated_at: isoDateTimeSchema,
});

export const aiResponseStatusSchema = z.enum(AI_RESPONSE_STATUSES);

export const aiCitationSchema = z.object({
  resourceId: nonEmptyStringSchema,
  title: nonEmptyStringSchema,
  sectionId: nonEmptyStringSchema.optional(),
  sectionHeading: nonEmptyStringSchema.optional(),
  version: nonEmptyStringSchema,
  editorialStatus: editorialStatusSchema.optional(),
  sourceKind: z.enum(['EDITORIAL_RESOURCE', 'SCIENTIFIC_WATCH']).optional(),
});

export const aiQueryResponseSchema = z.object({
  status: aiResponseStatusSchema,
  answerMarkdown: z.string().optional(),
  citations: z.array(aiCitationSchema).default([]),
  refusalReasonCode: nonEmptyStringSchema.optional(),
  nonClinicalDisclaimer: z.literal(true),
  generatedAt: isoDateTimeSchema,
});

export const editorialResourceRecordSchema = z.strictObject({
  id: nonEmptyStringSchema,
  canonicalSlug: nonEmptyStringSchema,
  version: nonEmptyStringSchema,
  kind: z.enum(['LESSON', 'PROCEDURE', 'CASE_STUDY', 'SHEET', 'QUIZ', 'FLASHCARDS']),
  titleFr: nonEmptyStringSchema,
  titleAr: nonEmptyStringSchema.optional(),
  summaryFr: nonEmptyStringSchema,
  summaryAr: nonEmptyStringSchema.optional(),
  bodyMarkdownFr: z.string().optional(),
  bodyMarkdownAr: z.string().optional(),
  domainIds: z.array(nonEmptyStringSchema).default([]),
  status: editorialStatusSchema,
  statusReason: nonEmptyStringSchema.optional(),
  authorUserId: nonEmptyStringSchema,
  nonClinicalDisclaimer: z.literal(true),
  containsRealPatientData: z.literal(false),
  publishedAt: isoDateTimeSchema.optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const validationReviewSchema = z.strictObject({
  id: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema,
  version: nonEmptyStringSchema,
  track: z.enum(REVIEW_TRACKS),
  outcome: z.enum(REVIEW_OUTCOMES),
  reviewerId: nonEmptyStringSchema,
  actorType: z.enum(REVIEWER_ACTOR_TYPES),
  reason: nonEmptyStringSchema.optional(),
  recommendedTargetStatus: z.enum(['REVISION_REQUIRED', 'ARCHIVED']).optional(),
  reviewedAt: isoDateTimeSchema,
});

export const assessmentFormatSchema = z.enum([
  ASSESSMENT_FORMATS[0],
  ASSESSMENT_FORMATS[1],
  ASSESSMENT_FORMATS[2],
  ASSESSMENT_FORMATS[3],
]);

export const editorialAssessmentRecordSchema = z.strictObject({
  id: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema.optional(),
  learningPathId: nonEmptyStringSchema.optional(),
  format: assessmentFormatSchema,
  titleFr: nonEmptyStringSchema,
  titleAr: nonEmptyStringSchema.optional(),
  instructionsFr: nonEmptyStringSchema,
  instructionsAr: nonEmptyStringSchema.optional(),
  passingScorePercent: z.number().min(0).max(100),
  questions: z.array(assessmentQuestionSchema),
  status: editorialStatusSchema,
  version: nonEmptyStringSchema,
  updatedAt: isoDateTimeSchema,
});

export const remoteEditorialAssessmentRowSchema = z.object({
  id: nonEmptyStringSchema,
  resource_id: nonEmptyStringSchema.nullable().optional(),
  learning_path_id: nonEmptyStringSchema.nullable().optional(),
  format: assessmentFormatSchema,
  title_fr: nonEmptyStringSchema,
  title_ar: z.string().nullable().optional(),
  instructions_fr: nonEmptyStringSchema,
  instructions_ar: z.string().nullable().optional(),
  passing_score_percent: z.number().int().min(0).max(100).nullable().optional(),
  questions: z.array(assessmentQuestionSchema).default([]),
  status: editorialStatusSchema,
  version: z.string().nullable().optional(),
  updated_at: isoDateTimeSchema,
});

export const editorialMediaAssetSchema = z.strictObject({
  id: nonEmptyStringSchema,
  resourceId: nonEmptyStringSchema,
  resourceVersion: nonEmptyStringSchema,
  storageBucket: z.literal(EDITORIAL_MEDIA_BUCKET),
  storagePath: nonEmptyStringSchema,
  fileName: nonEmptyStringSchema,
  mimeType: z.enum(ALLOWED_EDITORIAL_MEDIA_MIME_TYPES),
  sizeBytes: z.number().int().positive(),
  sha256Checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  titleFr: nonEmptyStringSchema,
  titleAr: nonEmptyStringSchema.optional(),
  altTextFr: nonEmptyStringSchema.optional(),
  altTextAr: nonEmptyStringSchema.optional(),
  containsRealPatientData: z.literal(false),
  uploadedBy: nonEmptyStringSchema,
  createdAt: isoDateTimeSchema,
});

export const managedUserSummarySchema = z.strictObject({
  id: nonEmptyStringSchema,
  displayName: nonEmptyStringSchema,
  preferredLocale: localeCodeSchema,
  isActive: z.boolean(),
  roles: z.array(z.enum(ISP_ROLES)),
  updatedAt: isoDateTimeSchema,
});

export const auditLogEntrySchema = z.strictObject({
  id: nonEmptyStringSchema,
  actorUserId: nonEmptyStringSchema.nullable(),
  actorRole: z.enum(ISP_ROLES).nullable(),
  actorType: z.enum(AUDIT_ACTOR_TYPES),
  action: z.enum(AUDIT_ACTIONS),
  targetType: nonEmptyStringSchema,
  targetId: nonEmptyStringSchema,
  reason: nonEmptyStringSchema.optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  occurredAt: isoDateTimeSchema,
});

export const syncOutboxMetaRecordV1Schema = z.strictObject({
  id: nonEmptyStringSchema,
  entityStore: storeNameSchema,
  entityId: nonEmptyStringSchema,
  operation: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  status: z.enum(['DISABLED_IN_J1', 'PENDING', 'SYNCED', 'FAILED']),
  createdAt: isoDateTimeSchema,
});

export const syncOutboxMetaRecordV2Schema = z.strictObject({
  id: nonEmptyStringSchema,
  idempotencyKey: z.uuid(),
  entityStore: storeNameSchema,
  entityId: nonEmptyStringSchema,
  operation: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  payload: z.record(z.string(), z.unknown()),
  baseRevision: nonEmptyStringSchema.nullable(),
  clientTimestamp: isoDateTimeSchema,
  status: z.enum(SYNC_OUTBOX_STATUSES),
  attemptCount: z.number().int().min(0),
  nextRetryAt: isoDateTimeSchema.nullable(),
  inFlightSince: isoDateTimeSchema.nullable(),
  lastErrorCode: nonEmptyStringSchema.nullable(),
  lastErrorMessage: nonEmptyStringSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const syncOutboxMetaRecordSchema = syncOutboxMetaRecordV2Schema;

export const localStoreSnapshotSchema = z.strictObject({
  app_metadata: z.array(appMetadataRecordSchema),
  user_preferences: z.array(userPreferencesSchema),
  taxonomy_catalog: z.array(taxonomyNodeSchema),
  learning_paths: z.array(learningPathSchema),
  resources_catalog: z.array(canonicalResourceSchema),
  resource_contents: z.array(resourceContentSchema),
  assessments_catalog: z.array(assessmentDefinitionSchema),
  reading_positions: z.array(readingPositionSchema),
  learning_events: z.array(learningEventSchema),
  progress_projections: z.array(progressProjectionSchema),
  assessment_attempts: z.array(assessmentAttemptSchema),
  favorites_and_plans: z.array(favoriteAndPlanEntrySchema),
  watch_items_cache: z.array(watchItemCacheSchema),
  sync_outbox_meta: z.array(z.union([syncOutboxMetaRecordV2Schema, syncOutboxMetaRecordV1Schema])),
});

export const localDataExportBundleSchema = z.strictObject({
  schemaVersion: z.literal(1),
  appName: z.literal('ISP-Learn'),
  milestone: z.literal('J1'),
  exportedAt: isoDateTimeSchema,
  nonClinicalNotice: nonEmptyStringSchema,
  data: localStoreSnapshotSchema,
});

export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
    return `${path}: ${issue.message}`;
  });
}

export function parseOrThrow<T>(
  schema: z.ZodType<T>,
  value: unknown,
  code: DomainErrorCode,
  contextMessage: string,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new IspLearnError(code, contextMessage, {
      details: formatZodIssues(result.error),
      cause: result.error,
    });
  }
  return result.data;
}
