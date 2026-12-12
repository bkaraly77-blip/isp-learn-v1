import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CreateEditorialDraftInput,
  CreateNewEditorialVersionInput,
  EditorialAssessmentStatusTransitionInput,
  EditorialPortResult,
  EditorialStatusTransitionInput,
  EditorialWorkflowPort,
  SubmitValidationReviewInput,
  UpdateEditorialAssessmentInput,
  UpdateEditorialDraftInput,
} from '../../application';
import {
  IspLearnError,
  normalizeEditorialDomainIds,
  type AssessmentQuestion,
  type EditorialAssessmentRecord,
  type EditorialResourceRecord,
  type ValidationReview,
} from '../../domain';
import {
  editorialAssessmentRecordSchema,
  editorialResourceRecordSchema,
  parseOrThrow,
  remoteEditorialAssessmentRowSchema,
  validationReviewSchema,
} from '../schemas';

export interface SupabaseEditorialDbError {
  code?: string;
  message: string;
}

export interface EditorialSupabaseClientLike {
  listResources(): Promise<{ rows: unknown[]; error?: SupabaseEditorialDbError }>;
  listReviews(
    resourceId: string,
    version?: string,
  ): Promise<{ rows: unknown[]; error?: SupabaseEditorialDbError }>;
  insertDraft(payload: {
    canonical_slug: string;
    version: string;
    kind: string;
    title_fr: string;
    title_ar: string | null;
    summary_fr: string;
    summary_ar: string | null;
    body_markdown_fr: string | null;
    body_markdown_ar: string | null;
    domain_ids: string[];
    status: 'DRAFT';
    author_user_id: string;
    non_clinical_disclaimer: true;
    contains_real_patient_data: false;
  }): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  updateDraft(
    resourceId: string,
    payload: {
      canonical_slug: string;
      version: string;
      kind: string;
      title_fr: string;
      title_ar: string | null;
      summary_fr: string;
      summary_ar: string | null;
      body_markdown_fr: string | null;
      body_markdown_ar: string | null;
      domain_ids: string[];
    },
  ): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  insertReview(payload: {
    resource_id: string;
    version: string;
    track: string;
    outcome: string;
    reviewer_id: string;
    actor_type: 'HUMAN_REVIEWER';
    reason: string | null;
    recommended_target_status: string | null;
  }): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  transitionStatus(
    resourceId: string,
    payload: {
      status: string;
      status_reason: string | null;
      published_at?: string;
    },
  ): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  fetchResourceById(
    resourceId: string,
  ): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  listAssessmentsForResource(
    resourceId: string,
  ): Promise<{ rows: unknown[]; error?: SupabaseEditorialDbError }>;
  updateAssessment(
    assessmentId: string,
    payload: {
      format: string;
      title_fr: string;
      title_ar: string | null;
      instructions_fr: string;
      instructions_ar: string | null;
      passing_score_percent: number;
      questions: AssessmentQuestion[];
      version: string;
    },
  ): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
  transitionAssessmentStatus(
    assessmentId: string,
    payload: {
      status: string;
    },
  ): Promise<{ row: unknown; error?: SupabaseEditorialDbError }>;
}

export interface SupabaseEditorialAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  clientFactory?: (url: string, anonKey: string) => EditorialSupabaseClientLike;
  isOnline?: () => boolean;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function mapRawEditorialRow(raw: unknown): EditorialResourceRecord {
  const row = (raw ?? {}) as Record<string, unknown>;
  return parseOrThrow(
    editorialResourceRecordSchema,
    {
      id: row.id,
      canonicalSlug: row.canonical_slug,
      version: row.version,
      kind: row.kind,
      titleFr: row.title_fr,
      ...(typeof row.title_ar === 'string' && row.title_ar.trim().length > 0
        ? { titleAr: row.title_ar }
        : {}),
      summaryFr: row.summary_fr,
      ...(typeof row.summary_ar === 'string' && row.summary_ar.trim().length > 0
        ? { summaryAr: row.summary_ar }
        : {}),
      ...(typeof row.body_markdown_fr === 'string'
        ? { bodyMarkdownFr: row.body_markdown_fr }
        : {}),
      ...(typeof row.body_markdown_ar === 'string'
        ? { bodyMarkdownAr: row.body_markdown_ar }
        : {}),
      domainIds: Array.isArray(row.domain_ids)
        ? row.domain_ids.filter(
            (item): item is string => typeof item === 'string' && item.trim().length > 0,
          )
        : [],
      status: row.status,
      ...(typeof row.status_reason === 'string' && row.status_reason.trim().length > 0
        ? { statusReason: row.status_reason }
        : {}),
      authorUserId: row.author_user_id,
      nonClinicalDisclaimer: row.non_clinical_disclaimer,
      containsRealPatientData: row.contains_real_patient_data,
      ...(typeof row.published_at === 'string' && row.published_at.trim().length > 0
        ? { publishedAt: row.published_at }
        : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'VALIDATION_ERROR',
    'Donnée éditoriale distante invalide.',
  );
}

function mapRawReviewRow(raw: unknown): ValidationReview {
  const row = (raw ?? {}) as Record<string, unknown>;
  return parseOrThrow(
    validationReviewSchema,
    {
      id: row.id,
      resourceId: row.resource_id,
      version: row.version,
      track: row.track,
      outcome: row.outcome,
      reviewerId: row.reviewer_id,
      actorType: row.actor_type,
      ...(typeof row.reason === 'string' && row.reason.trim().length > 0
        ? { reason: row.reason }
        : {}),
      ...(typeof row.recommended_target_status === 'string'
        ? { recommendedTargetStatus: row.recommended_target_status }
        : {}),
      reviewedAt: row.reviewed_at,
    },
    'VALIDATION_ERROR',
    'Revue éditoriale distante invalide.',
  );
}

function mapRawEditorialAssessmentRow(raw: unknown): EditorialAssessmentRecord {
  const parsedRow = parseOrThrow(
    remoteEditorialAssessmentRowSchema,
    raw,
    'VALIDATION_ERROR',
    'Évaluation éditoriale distante invalide.',
  );

  const trimmedTitleAr = parsedRow.title_ar?.trim();
  const trimmedInstructionsAr = parsedRow.instructions_ar?.trim();
  const trimmedVersion = parsedRow.version?.trim();

  return parseOrThrow(
    editorialAssessmentRecordSchema,
    {
      id: parsedRow.id,
      ...(parsedRow.resource_id ? { resourceId: parsedRow.resource_id } : {}),
      ...(parsedRow.learning_path_id ? { learningPathId: parsedRow.learning_path_id } : {}),
      format: parsedRow.format,
      titleFr: parsedRow.title_fr,
      ...(trimmedTitleAr ? { titleAr: trimmedTitleAr } : {}),
      instructionsFr: parsedRow.instructions_fr,
      ...(trimmedInstructionsAr ? { instructionsAr: trimmedInstructionsAr } : {}),
      passingScorePercent: parsedRow.passing_score_percent ?? 70,
      questions: parsedRow.questions,
      status: parsedRow.status,
      version: trimmedVersion && trimmedVersion.length > 0 ? trimmedVersion : '1.0.0',
      updatedAt: parsedRow.updated_at,
    },
    'VALIDATION_ERROR',
    'Évaluation éditoriale distante invalide.',
  );
}

function mapDbError<T>(error: SupabaseEditorialDbError): EditorialPortResult<T> {
  const code = error.code ?? '';
  const lowerMessage = error.message.toLowerCase();
  if (code === 'PGRST301' || lowerMessage.includes('jwt') || lowerMessage.includes('401')) {
    return {
      kind: 'AUTH_REQUIRED',
      message: 'Session expirée ou authentification requise pour l’espace éditorial.',
    };
  }
  if (
    code === '42501' ||
    lowerMessage.includes('row-level security') ||
    lowerMessage.includes('permission denied')
  ) {
    return {
      kind: 'FORBIDDEN',
      message: error.message || 'Opération éditoriale refusée par les règles RLS serveur.',
    };
  }
  return {
    kind: 'ERROR',
    code: code || 'EDITORIAL_REMOTE_ERROR',
    message: error.message || 'Erreur lors de l’opération éditoriale distante.',
  };
}

function wrapSupabaseEditorialClient(client: SupabaseClient): EditorialSupabaseClientLike {
  const selectColumns =
    'id, canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar, body_markdown_fr, body_markdown_ar, domain_ids, status, status_reason, author_user_id, non_clinical_disclaimer, contains_real_patient_data, published_at, created_at, updated_at';
  const selectAssessmentColumns =
    'id, resource_id, learning_path_id, format, title_fr, title_ar, instructions_fr, instructions_ar, passing_score_percent, questions, status, version, updated_at';

  return {
    async listResources() {
      const { data, error } = await client
        .from('editorial_resources')
        .select(selectColumns)
        .order('updated_at', { ascending: false });

      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async listReviews(resourceId, version) {
      let query = client
        .from('validation_reviews')
        .select(
          'id, resource_id, version, track, outcome, reviewer_id, actor_type, reason, recommended_target_status, reviewed_at',
        )
        .eq('resource_id', resourceId)
        .order('reviewed_at', { ascending: false });

      if (version) {
        query = query.eq('version', version);
      }

      const { data, error } = await query;
      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async insertDraft(payload) {
      const { data, error } = await client
        .from('editorial_resources')
        .insert(payload)
        .select(selectColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async updateDraft(resourceId, payload) {
      const { data, error } = await client
        .from('editorial_resources')
        .update(payload)
        .eq('id', resourceId)
        .select(selectColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async insertReview(payload) {
      const { data, error } = await client
        .from('validation_reviews')
        .insert(payload)
        .select(
          'id, resource_id, version, track, outcome, reviewer_id, actor_type, reason, recommended_target_status, reviewed_at',
        )
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async transitionStatus(resourceId, payload) {
      const { data, error } = await client
        .from('editorial_resources')
        .update(payload)
        .eq('id', resourceId)
        .select(selectColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async fetchResourceById(resourceId) {
      const { data, error } = await client
        .from('editorial_resources')
        .select(selectColumns)
        .eq('id', resourceId)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async listAssessmentsForResource(resourceId) {
      const { data, error } = await client
        .from('editorial_assessments')
        .select(selectAssessmentColumns)
        .eq('resource_id', resourceId)
        .order('updated_at', { ascending: false });

      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async updateAssessment(assessmentId, payload) {
      const { data, error } = await client
        .from('editorial_assessments')
        .update(payload)
        .eq('id', assessmentId)
        .select(selectAssessmentColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async transitionAssessmentStatus(assessmentId, payload) {
      const { data, error } = await client
        .from('editorial_assessments')
        .update(payload)
        .eq('id', assessmentId)
        .select(selectAssessmentColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },
  };
}

export function createSupabaseEditorialAdapter(
  options: SupabaseEditorialAdapterOptions,
): EditorialWorkflowPort {
  const isOnline = options.isOnline ?? defaultIsOnline;
  let clientInstance: EditorialSupabaseClientLike | null = null;

  function getClient(): EditorialSupabaseClientLike {
    if (!clientInstance) {
      if (options.clientFactory) {
        clientInstance = options.clientFactory(options.supabaseUrl, options.supabaseAnonKey);
      } else {
        const supabase = createClient(options.supabaseUrl, options.supabaseAnonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
        clientInstance = wrapSupabaseEditorialClient(supabase);
      }
    }
    return clientInstance;
  }

  function offlineResult<T>(): EditorialPortResult<T> {
    return {
      kind: 'OFFLINE',
      message: 'Appareil hors ligne : opération éditoriale distante indisponible.',
    };
  }

  function handleCaughtError<T>(error: unknown): EditorialPortResult<T> {
    if (error instanceof IspLearnError) {
      return { kind: 'ERROR', code: error.code, message: error.message };
    }
    return {
      kind: 'ERROR',
      code: 'EDITORIAL_REMOTE_ERROR',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Impossible de contacter le service éditorial.',
    };
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async listResources() {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { rows, error } = await getClient().listResources();
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: rows.map(mapRawEditorialRow) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async listReviews(resourceId, version) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { rows, error } = await getClient().listReviews(resourceId, version);
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: rows.map(mapRawReviewRow) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async createDraft(input: CreateEditorialDraftInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().insertDraft({
          canonical_slug: input.canonicalSlug.trim(),
          version: input.version.trim(),
          kind: input.kind,
          title_fr: input.titleFr.trim(),
          title_ar: input.titleAr?.trim() || null,
          summary_fr: input.summaryFr.trim(),
          summary_ar: input.summaryAr?.trim() || null,
          body_markdown_fr: input.bodyMarkdownFr?.trim() || null,
          body_markdown_ar: input.bodyMarkdownAr?.trim() || null,
          domain_ids: normalizeEditorialDomainIds(input.domainIds),
          status: 'DRAFT',
          author_user_id: input.authorUserId,
          non_clinical_disclaimer: true,
          contains_real_patient_data: false,
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async updateDraft(input: UpdateEditorialDraftInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().updateDraft(input.resourceId, {
          canonical_slug: input.canonicalSlug.trim(),
          version: input.version.trim(),
          kind: input.kind,
          title_fr: input.titleFr.trim(),
          title_ar: input.titleAr?.trim() || null,
          summary_fr: input.summaryFr.trim(),
          summary_ar: input.summaryAr?.trim() || null,
          body_markdown_fr: input.bodyMarkdownFr?.trim() || null,
          body_markdown_ar: input.bodyMarkdownAr?.trim() || null,
          domain_ids: normalizeEditorialDomainIds(input.domainIds),
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async submitReview(input: SubmitValidationReviewInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().insertReview({
          resource_id: input.resourceId,
          version: input.version,
          track: input.track,
          outcome: input.outcome,
          reviewer_id: input.reviewerId,
          actor_type: 'HUMAN_REVIEWER',
          reason: input.reason?.trim() || null,
          recommended_target_status:
            input.outcome === 'REJECTED'
              ? input.recommendedTargetStatus ?? 'REVISION_REQUIRED'
              : null,
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawReviewRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async transitionStatus(input: EditorialStatusTransitionInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().transitionStatus(input.resourceId, {
          status: input.toStatus,
          status_reason: input.reason?.trim() || null,
          ...(input.publishedAt ? { published_at: input.publishedAt } : {}),
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async createNewVersionFromPublished(input: CreateNewEditorialVersionInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const sourceResult = await getClient().fetchResourceById(input.sourceResourceId);
        if (sourceResult.error) {
          return mapDbError(sourceResult.error);
        }
        const source = mapRawEditorialRow(sourceResult.row);
        const { row, error } = await getClient().insertDraft({
          canonical_slug: source.canonicalSlug,
          version: input.newVersion.trim(),
          kind: source.kind,
          title_fr: source.titleFr,
          title_ar: source.titleAr ?? null,
          summary_fr: source.summaryFr,
          summary_ar: source.summaryAr ?? null,
          body_markdown_fr: source.bodyMarkdownFr ?? null,
          body_markdown_ar: source.bodyMarkdownAr ?? null,
          domain_ids: normalizeEditorialDomainIds(source.domainIds),
          status: 'DRAFT',
          author_user_id: input.authorUserId,
          non_clinical_disclaimer: true,
          contains_real_patient_data: false,
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async listAssessmentsForResource(resourceId) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { rows, error } = await getClient().listAssessmentsForResource(resourceId);
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: rows.map(mapRawEditorialAssessmentRow) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async updateAssessment(input: UpdateEditorialAssessmentInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().updateAssessment(input.assessmentId, {
          format: input.format,
          title_fr: input.titleFr.trim(),
          title_ar: input.titleAr?.trim() || null,
          instructions_fr: input.instructionsFr.trim(),
          instructions_ar: input.instructionsAr?.trim() || null,
          passing_score_percent: Math.round(input.passingScorePercent),
          questions: input.questions,
          version: input.version.trim(),
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialAssessmentRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },

    async transitionAssessmentStatus(input: EditorialAssessmentStatusTransitionInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { row, error } = await getClient().transitionAssessmentStatus(input.assessmentId, {
          status: input.toStatus,
        });
        if (error) {
          return mapDbError(error);
        }
        return { kind: 'OK', data: mapRawEditorialAssessmentRow(row) };
      } catch (error: unknown) {
        return handleCaughtError(error);
      }
    },
  };
}
