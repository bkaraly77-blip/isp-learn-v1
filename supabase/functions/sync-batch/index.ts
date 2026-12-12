import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

type SyncablePushStore =
  | "user_preferences"
  | "reading_positions"
  | "learning_events"
  | "assessment_attempts"
  | "favorites_and_plans";

type SyncOutboxOperation = "CREATE" | "UPDATE" | "DELETE";

type SyncItemPushResultStatus =
  | "APPLIED"
  | "ALREADY_APPLIED"
  | "CONFLICT"
  | "REJECTED_RETRYABLE"
  | "REJECTED_PERMANENT";

interface SyncBatchPushItemResult {
  outboxId: string;
  idempotencyKey: string;
  status: SyncItemPushResultStatus;
  serverRevision?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  remoteRecord?: Record<string, unknown> | null;
}

interface IncomingOutboxItem {
  id: string;
  idempotencyKey: string;
  entityStore: SyncablePushStore;
  entityId: string;
  operation: SyncOutboxOperation;
  payload: Record<string, unknown>;
  baseRevision: string | null;
  clientTimestamp?: string;
}

interface LocalizedText {
  fr: string;
  ar?: string;
}

const MAX_SYNC_BATCH_ITEMS = 20;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SYNCABLE_STORES = new Set<string>([
  "user_preferences",
  "reading_positions",
  "learning_events",
  "assessment_attempts",
  "favorites_and_plans",
]);

const VALID_OPERATIONS = new Set<string>(["CREATE", "UPDATE", "DELETE"]);
const VALID_LOCALES = new Set<string>(["fr", "ar"]);
const VALID_THEMES = new Set<string>(["light", "dark", "system"]);
const VALID_FONT_SCALES = new Set<string>(["sm", "md", "lg", "xl"]);
const VALID_EVENT_TYPES = new Set<string>([
  "RESOURCE_STARTED",
  "RESOURCE_COMPLETED",
  "RESOURCE_RESET",
  "ASSESSMENT_SUBMITTED",
]);
const VALID_WEEKLY_STATUSES = new Set<string>(["PLANNED", "DONE", "SKIPPED"]);

const FREE_TEXT_FIELD_KEYS = new Set<string>([
  "body",
  "label",
  "title",
  "summary",
  "description",
  "note",
]);

const PATIENT_DATA_PATTERNS: readonly { rule: string; regex: RegExp }[] = [
  {
    rule: "ALGERIAN_NIN_18_DIGITS",
    regex: /\b\d{18}\b/,
  },
  {
    rule: "SOCIAL_SECURITY_OR_LONG_ID",
    regex: /\b(?:cnas|casnos|nss)\s*[:#-]?\s*[a-z0-9-]{4,}\b|\b\d{12,17}\b/i,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_FR",
    regex:
      /\b(?:nom\s+du\s+patient|patient\s*:|dossier\s+patient|n[°o]\s*dossier|ipp\s*[:#-]?\s*[a-z0-9-]+)\b/i,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_AR",
    regex: /(?:اسم\s+المريض|رقم\s+ملف\s+المريض|رقم\s+الضمان\s+الاجتماعي)/,
  },
  {
    rule: "PHONE_NUMBER",
    regex: /(?:\+213[\s.-]?|0)(?:5|6|7)(?:[\s.-]?\d{2}){4}\b/,
  },
  {
    rule: "EMAIL_ADDRESS",
    regex: /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i,
  },
];

const FULL_DATE_PATTERN =
  /\b(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b|\b(?:19|20)\d{2}[/-](?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])\b/;

const IDENTIFYING_CONTEXT_PATTERN =
  /\b(?:n[eé]e?\s+le|date\s+de\s+naissance|lit\s*(?:n[°o])?\s*\d+|chambre\s*(?:n[°o])?\s*\d+|service\s+(?:de\s+|d['’])?[a-zà-ÿ]{3,}|(?:m\.|mme|mr\.?)\s+[a-zà-ÿ]{1,2}\.?|patient(?:e)?)\b/i;

const IDENTIFYING_CONTEXT_AR_PATTERN =
  /(?:تاريخ\s+الميلاد|المولود(?:ة)?|سرير\s*\d+|غرفة\s*\d+|مصلحة|المريض(?:ة)?)/;

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asIsoDateTime(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

function parseOptionalNullableIso(
  value: unknown,
): { valid: true; value: string | null } | { valid: false } {
  if (value === undefined || value === null) {
    return { valid: true, value: null };
  }
  const iso = asIsoDateTime(value);
  if (!iso) {
    return { valid: false };
  }
  return { valid: true, value: iso };
}

function compareIsoInstants(aIso: string, bIso: string): number {
  const aMs = Date.parse(aIso);
  const bMs = Date.parse(bIso);
  if (Number.isFinite(aMs) && Number.isFinite(bMs)) {
    if (aMs > bMs) return 1;
    if (aMs < bMs) return -1;
    return 0;
  }
  return aIso.localeCompare(bIso);
}

function hasPotentialPatientDataInText(text: string): boolean {
  for (const { regex } of PATIENT_DATA_PATTERNS) {
    if (regex.test(text)) {
      return true;
    }
  }
  if (
    FULL_DATE_PATTERN.test(text) &&
    (IDENTIFYING_CONTEXT_PATTERN.test(text) || IDENTIFYING_CONTEXT_AR_PATTERN.test(text))
  ) {
    return true;
  }
  return false;
}

function scanPayloadForPatientData(
  value: unknown,
  inspectAllStrings: boolean,
): boolean {
  if (typeof value === "string") {
    return inspectAllStrings && value.trim().length > 0
      ? hasPotentialPatientDataInText(value)
      : false;
  }

  if (Array.isArray(value)) {
    for (const element of value) {
      if (scanPayloadForPatientData(element, inspectAllStrings)) {
        return true;
      }
    }
    return false;
  }

  if (isPlainRecord(value)) {
    for (const [key, nested] of Object.entries(value)) {
      const shouldInspect = inspectAllStrings || FREE_TEXT_FIELD_KEYS.has(key);
      if (typeof nested === "string") {
        if (shouldInspect && nested.trim().length > 0 && hasPotentialPatientDataInText(nested)) {
          return true;
        }
      } else if (scanPayloadForPatientData(nested, shouldInspect)) {
        return true;
      }
    }
  }

  return false;
}

function resolvePublishableKey(): string {
  const legacyAnon = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacyAnon && legacyAnon.trim().length > 0) {
    return legacyAnon.trim();
  }

  const rawPublishableKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (rawPublishableKeys && rawPublishableKeys.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawPublishableKeys) as Record<string, unknown>;
      if (typeof parsed.default === "string" && parsed.default.trim().length > 0) {
        return parsed.default.trim();
      }
      for (const candidate of Object.values(parsed)) {
        if (typeof candidate === "string" && candidate.trim().length > 0) {
          return candidate.trim();
        }
      }
    } catch {
      // Fallback handled below
    }
  }

  const singlePublishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (singlePublishable && singlePublishable.trim().length > 0) {
    return singlePublishable.trim();
  }

  return "";
}

function extractBearerJwt(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return null;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }
  const token = match[1].trim();
  if (token.length === 0 || token.startsWith("sb_")) {
    return null;
  }
  const jwtParts = token.split(".");
  if (jwtParts.length !== 3 || jwtParts.some((part) => part.length === 0)) {
    return null;
  }
  return token;
}

function isRetryableDbError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    return false;
  }
  const code = error.code ?? "";
  if (
    code.startsWith("08") || // connection exception
    code === "40001" || // serialization failure
    code === "40P01" || // deadlock detected
    code === "57014" || // query canceled / timeout
    code.startsWith("53") || // insufficient resources
    code.startsWith("57") || // operator intervention
    code.startsWith("58") // system error
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("connection") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("fetch failed")
  );
}

function validateIncomingItem(raw: unknown): {
  valid: true;
  item: IncomingOutboxItem;
} | {
  valid: false;
  outboxId: string;
  idempotencyKey: string;
  message: string;
} {
  if (!isPlainRecord(raw)) {
    return {
      valid: false,
      outboxId: "",
      idempotencyKey: "",
      message: "Élément Outbox invalide.",
    };
  }

  const outboxId = asNonEmptyString(raw.id) ?? "";
  const idempotencyKey = asNonEmptyString(raw.idempotencyKey) ?? "";
  const entityStore = typeof raw.entityStore === "string" ? raw.entityStore : "";
  const entityId = asNonEmptyString(raw.entityId) ?? "";
  const operation = typeof raw.operation === "string" ? raw.operation : "";

  if (!outboxId || !UUID_REGEX.test(idempotencyKey)) {
    return {
      valid: false,
      outboxId,
      idempotencyKey,
      message: "Identifiant Outbox ou idempotencyKey UUID invalide.",
    };
  }

  if (!SYNCABLE_STORES.has(entityStore)) {
    return {
      valid: false,
      outboxId,
      idempotencyKey,
      message: `Store non synchronisable: ${entityStore || "inconnu"}.`,
    };
  }

  if (!entityId || !VALID_OPERATIONS.has(operation) || !isPlainRecord(raw.payload)) {
    return {
      valid: false,
      outboxId,
      idempotencyKey,
      message: "Métadonnées ou payload Outbox invalides.",
    };
  }

  const baseRevision =
    raw.baseRevision === null || raw.baseRevision === undefined
      ? null
      : asNonEmptyString(raw.baseRevision);

  return {
    valid: true,
    item: {
      id: outboxId,
      idempotencyKey,
      entityStore: entityStore as SyncablePushStore,
      entityId,
      operation: operation as SyncOutboxOperation,
      payload: raw.payload,
      baseRevision,
      clientTimestamp: asIsoDateTime(raw.clientTimestamp) ?? undefined,
    },
  };
}

function mapUserPreferencesRow(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    id: "default",
    language: row.language === "ar" ? "ar" : "fr",
    theme: VALID_THEMES.has(String(row.theme)) ? row.theme : "system",
    fontScale: VALID_FONT_SCALES.has(String(row.font_scale)) ? row.font_scale : "md",
    reducedMotionOverride: Boolean(row.reduced_motion_override),
    searchHistoryEnabled: Boolean(row.search_history_enabled),
    onboardingCompleted: Boolean(row.onboarding_completed),
    updatedAt: asIsoDateTime(row.updated_at) ?? new Date().toISOString(),
  };

  const deletedAt = asIsoDateTime(row.deleted_at);
  result.deletedAt = deletedAt;

  const serverRevision = asNonEmptyString(row.server_revision);
  if (serverRevision) {
    result.serverRevision = serverRevision;
  }

  return result;
}

function mapReadingPositionRow(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    resourceId: String(row.resource_id),
    scrollPercent: Number(row.scroll_percent ?? 0),
    lastOpenedAt: asIsoDateTime(row.last_opened_at) ?? new Date().toISOString(),
    deletedAt: asIsoDateTime(row.deleted_at),
  };

  const sectionId = asNonEmptyString(row.section_id);
  if (sectionId) {
    result.sectionId = sectionId;
  }

  const serverRevision = asNonEmptyString(row.server_revision);
  if (serverRevision) {
    result.serverRevision = serverRevision;
  }

  return result;
}

function mapLearningEventRow(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    id: String(row.id),
    resourceId: String(row.resource_id),
    type: String(row.type),
    occurredAt: asIsoDateTime(row.occurred_at) ?? new Date().toISOString(),
  };

  const learningPathId = asNonEmptyString(row.learning_path_id);
  if (learningPathId) {
    result.learningPathId = learningPathId;
  }

  if (typeof row.score_percent === "number" && Number.isFinite(row.score_percent)) {
    result.scorePercent = row.score_percent;
  }

  return result;
}

function mapAssessmentAttemptRow(row: Record<string, unknown>): Record<string, unknown> {
  const rawAnswers = Array.isArray(row.answers) ? row.answers : [];
  const answers = rawAnswers
    .filter((entry): entry is Record<string, unknown> => isPlainRecord(entry))
    .map((entry) => ({
      questionId: asNonEmptyString(entry.questionId) ?? "q",
      selectedOptionIds: Array.isArray(entry.selectedOptionIds)
        ? entry.selectedOptionIds.filter(
            (opt): opt is string => typeof opt === "string" && opt.trim().length > 0,
          )
        : [],
    }));

  const result: Record<string, unknown> = {
    id: String(row.id),
    assessmentId: String(row.assessment_id),
    answers,
    scorePercent: Number(row.score_percent ?? 0),
    passedFormativeThreshold: Boolean(row.passed_formative_threshold),
    isCertifying: false,
    completedAt: asIsoDateTime(row.completed_at) ?? new Date().toISOString(),
  };

  const resourceId = asNonEmptyString(row.resource_id);
  if (resourceId) {
    result.resourceId = resourceId;
  }

  const learningPathId = asNonEmptyString(row.learning_path_id);
  if (learningPathId) {
    result.learningPathId = learningPathId;
  }

  return result;
}

function mapFavoriteOrPlanRow(row: Record<string, unknown>): Record<string, unknown> | null {
  const id = asNonEmptyString(row.id);
  const entryType = typeof row.entry_type === "string" ? row.entry_type : "";
  const createdAt = asIsoDateTime(row.created_at) ?? new Date().toISOString();
  const updatedAt = asIsoDateTime(row.updated_at) ?? createdAt;
  const deletedAt = asIsoDateTime(row.deleted_at);
  const serverRevision = asNonEmptyString(row.server_revision);

  if (!id) {
    return null;
  }

  if (entryType === "FAVORITE") {
    const resourceId = asNonEmptyString(row.resource_id);
    if (!resourceId) return null;
    return {
      id,
      entryType: "FAVORITE",
      resourceId,
      createdAt,
      updatedAt,
      deletedAt,
      ...(serverRevision ? { serverRevision } : {}),
    };
  }

  if (entryType === "NOTE") {
    const resourceId = asNonEmptyString(row.resource_id);
    const body = asNonEmptyString(row.body);
    if (!resourceId || !body) return null;
    return {
      id,
      entryType: "NOTE",
      resourceId,
      body,
      createdAt,
      updatedAt,
      deletedAt,
      ...(serverRevision ? { serverRevision } : {}),
    };
  }

  if (entryType === "WEEKLY_PLAN") {
    const weekIso = asNonEmptyString(row.week_iso);
    const label = asNonEmptyString(row.label);
    const status = typeof row.status === "string" && VALID_WEEKLY_STATUSES.has(row.status)
      ? row.status
      : "PLANNED";
    const plannedMinutes =
      typeof row.planned_minutes === "number" && Number.isInteger(row.planned_minutes)
        ? Math.max(0, row.planned_minutes)
        : 0;
    if (!weekIso || !label) return null;

    const resourceId = asNonEmptyString(row.resource_id);
    const learningPathId = asNonEmptyString(row.learning_path_id);
    return {
      id,
      entryType: "WEEKLY_PLAN",
      weekIso,
      ...(resourceId ? { resourceId } : {}),
      ...(learningPathId ? { learningPathId } : {}),
      label,
      plannedMinutes,
      status,
      isOptional: true,
      createdAt,
      updatedAt,
      deletedAt,
      ...(serverRevision ? { serverRevision } : {}),
    };
  }

  return null;
}

async function recordAppliedMutation(
  supabase: SupabaseClient,
  userId: string,
  item: IncomingOutboxItem,
  serverRevision: string,
  appliedAt: string,
): Promise<{ ok: true } | { ok: false; retryable: boolean; code: string; message: string }> {
  const { error } = await supabase.from("sync_applied_mutations").upsert(
    {
      user_id: userId,
      idempotency_key: item.idempotencyKey,
      entity_store: item.entityStore,
      entity_id: item.entityId,
      operation: item.operation,
      server_revision: serverRevision,
      applied_at: appliedAt,
    },
    { onConflict: "user_id,idempotency_key", ignoreDuplicates: true },
  );

  if (error) {
    return {
      ok: false,
      retryable: isRetryableDbError(error),
      code: error.code ?? "SYNC_IDEMPOTENCY_ERROR",
      message: error.message,
    };
  }

  return { ok: true };
}

async function applyPushItem(
  supabase: SupabaseClient,
  userId: string,
  item: IncomingOutboxItem,
  serverTime: string,
): Promise<SyncBatchPushItemResult> {
  // 1. Idempotency check
  const { data: existingMutation, error: idempReadError } = await supabase
    .from("sync_applied_mutations")
    .select("server_revision")
    .eq("user_id", userId)
    .eq("idempotency_key", item.idempotencyKey)
    .maybeSingle();

  if (idempReadError) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: isRetryableDbError(idempReadError) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
      errorCode: idempReadError.code ?? "SYNC_DB_ERROR",
      errorMessage: idempReadError.message,
    };
  }

  if (existingMutation && typeof existingMutation.server_revision === "string") {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "ALREADY_APPLIED",
      serverRevision: existingMutation.server_revision,
    };
  }

  // 2. Server-side D-18 / BR-15 defense in depth
  if (scanPayloadForPatientData(item.payload, false)) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "REJECTED_PERMANENT",
      errorCode: "PATIENT_DATA_DETECTED",
      errorMessage:
        "D-18 / BR-15 : Donnée potentiellement identifiante détectée côté serveur.",
    };
  }

  const nextRevision = crypto.randomUUID();

  // 3. Apply store-specific mutation
  if (item.entityStore === "user_preferences") {
    const p = item.payload;
    const prefId = asNonEmptyString(p.id);
    const language = typeof p.language === "string" ? p.language : "";
    const theme = typeof p.theme === "string" ? p.theme : "";
    const fontScale = typeof p.fontScale === "string" ? p.fontScale : "";
    const updatedAt = asIsoDateTime(p.updatedAt) ?? item.clientTimestamp ?? serverTime;
    const parsedDeletedAt = parseOptionalNullableIso(p.deletedAt);

    if (
      item.entityId !== "default" ||
      prefId !== "default" ||
      !VALID_LOCALES.has(language) ||
      !VALID_THEMES.has(theme) ||
      !VALID_FONT_SCALES.has(fontScale) ||
      typeof p.reducedMotionOverride !== "boolean" ||
      typeof p.searchHistoryEnabled !== "boolean" ||
      typeof p.onboardingCompleted !== "boolean" ||
      !parsedDeletedAt.valid
    ) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "Payload user_preferences invalide.",
      };
    }

    const effectiveDeletedAt =
      item.operation === "DELETE" ? (parsedDeletedAt.value ?? updatedAt) : parsedDeletedAt.value;

    const { data: existingPref, error: readErr } = await supabase
      .from("user_preferences")
      .select("updated_at, server_revision")
      .eq("user_id", userId)
      .maybeSingle();

    if (readErr) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: isRetryableDbError(readErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: readErr.code ?? "SYNC_DB_ERROR",
        errorMessage: readErr.message,
      };
    }

    let finalRevision = nextRevision;
    const existingUpdatedAt = existingPref ? asIsoDateTime(existingPref.updated_at) : null;

    if (existingPref && existingUpdatedAt && compareIsoInstants(existingUpdatedAt, updatedAt) > 0) {
      finalRevision = String(existingPref.server_revision);
    } else {
      const { error: upsertErr } = await supabase.from("user_preferences").upsert(
        {
          user_id: userId,
          entity_id: "default",
          language,
          theme,
          font_scale: fontScale,
          reduced_motion_override: p.reducedMotionOverride,
          search_history_enabled: p.searchHistoryEnabled,
          onboarding_completed: p.onboardingCompleted,
          updated_at: updatedAt,
          deleted_at: effectiveDeletedAt,
          server_revision: nextRevision,
          server_updated_at: serverTime,
        },
        { onConflict: "user_id" },
      );

      if (upsertErr) {
        return {
          outboxId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: isRetryableDbError(upsertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
          errorCode: upsertErr.code ?? "SYNC_DB_ERROR",
          errorMessage: upsertErr.message,
        };
      }

      // Best-effort sync of preferred_locale onto user_profiles
      if (effectiveDeletedAt === null) {
        await supabase
          .from("user_profiles")
          .update({ preferred_locale: language })
          .eq("id", userId);
      }
    }

    const recorded = await recordAppliedMutation(supabase, userId, item, finalRevision, serverTime);
    if (!recorded.ok) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: recorded.retryable ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: recorded.code,
        errorMessage: recorded.message,
      };
    }

    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "APPLIED",
      serverRevision: finalRevision,
    };
  }

  if (item.entityStore === "reading_positions") {
    const p = item.payload;
    const resourceId = asNonEmptyString(p.resourceId);
    const sectionId = p.sectionId === undefined || p.sectionId === null ? null : asNonEmptyString(p.sectionId);
    const scrollPercent = typeof p.scrollPercent === "number" ? p.scrollPercent : NaN;
    const lastOpenedAt = asIsoDateTime(p.lastOpenedAt) ?? item.clientTimestamp ?? serverTime;
    const parsedDeletedAt = parseOptionalNullableIso(p.deletedAt);

    if (
      !resourceId ||
      resourceId !== item.entityId ||
      (p.sectionId !== undefined && p.sectionId !== null && sectionId === null) ||
      !Number.isFinite(scrollPercent) ||
      scrollPercent < 0 ||
      scrollPercent > 100 ||
      !parsedDeletedAt.valid
    ) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "Payload reading_positions invalide.",
      };
    }

    const effectiveDeletedAt =
      item.operation === "DELETE" ? (parsedDeletedAt.value ?? lastOpenedAt) : parsedDeletedAt.value;

    const { data: existingPos, error: readErr } = await supabase
      .from("reading_positions")
      .select("last_opened_at, deleted_at, server_revision")
      .eq("user_id", userId)
      .eq("resource_id", resourceId)
      .maybeSingle();

    if (readErr) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: isRetryableDbError(readErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: readErr.code ?? "SYNC_DB_ERROR",
        errorMessage: readErr.message,
      };
    }

    let finalRevision = nextRevision;
    const existingLastOpened = existingPos ? asIsoDateTime(existingPos.last_opened_at) : null;
    const cmp = existingLastOpened ? compareIsoInstants(existingLastOpened, lastOpenedAt) : -1;

    if (
      existingPos &&
      (cmp > 0 || (cmp === 0 && existingPos.deleted_at !== null && effectiveDeletedAt === null))
    ) {
      finalRevision = String(existingPos.server_revision);
    } else {
      const { error: upsertErr } = await supabase.from("reading_positions").upsert(
        {
          user_id: userId,
          resource_id: resourceId,
          section_id: sectionId,
          scroll_percent: scrollPercent,
          last_opened_at: lastOpenedAt,
          deleted_at: effectiveDeletedAt,
          server_revision: nextRevision,
          server_updated_at: serverTime,
        },
        { onConflict: "user_id,resource_id" },
      );

      if (upsertErr) {
        return {
          outboxId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: isRetryableDbError(upsertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
          errorCode: upsertErr.code ?? "SYNC_DB_ERROR",
          errorMessage: upsertErr.message,
        };
      }
    }

    const recorded = await recordAppliedMutation(supabase, userId, item, finalRevision, serverTime);
    if (!recorded.ok) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: recorded.retryable ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: recorded.code,
        errorMessage: recorded.message,
      };
    }

    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "APPLIED",
      serverRevision: finalRevision,
    };
  }

  if (item.entityStore === "learning_events") {
    if (item.operation !== "CREATE") {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "learning_events est append-only (CREATE uniquement).",
      };
    }

    const p = item.payload;
    const eventId = asNonEmptyString(p.id);
    const resourceId = asNonEmptyString(p.resourceId);
    const learningPathId =
      p.learningPathId === undefined || p.learningPathId === null
        ? null
        : asNonEmptyString(p.learningPathId);
    const type = typeof p.type === "string" ? p.type : "";
    const occurredAt = asIsoDateTime(p.occurredAt);
    const scorePercent =
      p.scorePercent === undefined || p.scorePercent === null
        ? null
        : typeof p.scorePercent === "number" &&
            Number.isFinite(p.scorePercent) &&
            p.scorePercent >= 0 &&
            p.scorePercent <= 100
          ? p.scorePercent
          : NaN;

    if (
      !eventId ||
      eventId !== item.entityId ||
      !resourceId ||
      (p.learningPathId !== undefined && p.learningPathId !== null && learningPathId === null) ||
      !VALID_EVENT_TYPES.has(type) ||
      !occurredAt ||
      Number.isNaN(scorePercent)
    ) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "Payload learning_events invalide.",
      };
    }

    const { error: insertErr } = await supabase.from("learning_events").upsert(
      {
        user_id: userId,
        id: eventId,
        resource_id: resourceId,
        learning_path_id: learningPathId,
        type,
        score_percent: scorePercent,
        occurred_at: occurredAt,
        server_updated_at: serverTime,
      },
      { onConflict: "user_id,id", ignoreDuplicates: true },
    );

    if (insertErr) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: isRetryableDbError(insertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: insertErr.code ?? "SYNC_DB_ERROR",
        errorMessage: insertErr.message,
      };
    }

    const recorded = await recordAppliedMutation(supabase, userId, item, nextRevision, serverTime);
    if (!recorded.ok) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: recorded.retryable ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: recorded.code,
        errorMessage: recorded.message,
      };
    }

    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "APPLIED",
      serverRevision: nextRevision,
    };
  }

  if (item.entityStore === "assessment_attempts") {
    if (item.operation !== "CREATE") {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "assessment_attempts est append-only (CREATE uniquement).",
      };
    }

    const p = item.payload;
    const attemptId = asNonEmptyString(p.id);
    const assessmentId = asNonEmptyString(p.assessmentId);
    const resourceId =
      p.resourceId === undefined || p.resourceId === null ? null : asNonEmptyString(p.resourceId);
    const learningPathId =
      p.learningPathId === undefined || p.learningPathId === null
        ? null
        : asNonEmptyString(p.learningPathId);
    const scorePercent = typeof p.scorePercent === "number" ? p.scorePercent : NaN;
    const completedAt = asIsoDateTime(p.completedAt);

    const answersValid =
      Array.isArray(p.answers) &&
      p.answers.every(
        (ans) =>
          isPlainRecord(ans) &&
          asNonEmptyString(ans.questionId) !== null &&
          Array.isArray(ans.selectedOptionIds) &&
          ans.selectedOptionIds.every((opt) => asNonEmptyString(opt) !== null),
      );

    if (
      !attemptId ||
      attemptId !== item.entityId ||
      !assessmentId ||
      (p.resourceId !== undefined && p.resourceId !== null && resourceId === null) ||
      (p.learningPathId !== undefined && p.learningPathId !== null && learningPathId === null) ||
      !answersValid ||
      !Number.isFinite(scorePercent) ||
      scorePercent < 0 ||
      scorePercent > 100 ||
      typeof p.passedFormativeThreshold !== "boolean" ||
      p.isCertifying !== false ||
      !completedAt
    ) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "REJECTED_PERMANENT",
        errorCode: "VALIDATION_ERROR",
        errorMessage: "Payload assessment_attempts invalide ou non conforme BR-13.",
      };
    }

    const { error: insertErr } = await supabase.from("assessment_attempts").upsert(
      {
        user_id: userId,
        id: attemptId,
        assessment_id: assessmentId,
        resource_id: resourceId,
        learning_path_id: learningPathId,
        answers: p.answers,
        score_percent: scorePercent,
        passed_formative_threshold: p.passedFormativeThreshold,
        is_certifying: false,
        completed_at: completedAt,
        server_updated_at: serverTime,
      },
      { onConflict: "user_id,id", ignoreDuplicates: true },
    );

    if (insertErr) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: isRetryableDbError(insertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: insertErr.code ?? "SYNC_DB_ERROR",
        errorMessage: insertErr.message,
      };
    }

    const recorded = await recordAppliedMutation(supabase, userId, item, nextRevision, serverTime);
    if (!recorded.ok) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: recorded.retryable ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: recorded.code,
        errorMessage: recorded.message,
      };
    }

    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "APPLIED",
      serverRevision: nextRevision,
    };
  }

  // favorites_and_plans
  const p = item.payload;
  const entryId = asNonEmptyString(p.id);
  const entryType = typeof p.entryType === "string" ? p.entryType : "";
  const createdAt = asIsoDateTime(p.createdAt);
  const updatedAt = asIsoDateTime(p.updatedAt) ?? item.clientTimestamp ?? serverTime;
  const parsedDeletedAt = parseOptionalNullableIso(p.deletedAt);

  if (!entryId || entryId !== item.entityId || !createdAt || !parsedDeletedAt.valid) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "REJECTED_PERMANENT",
      errorCode: "VALIDATION_ERROR",
      errorMessage: "Payload favorites_and_plans invalide.",
    };
  }

  const effectiveDeletedAt =
    item.operation === "DELETE" ? (parsedDeletedAt.value ?? updatedAt) : parsedDeletedAt.value;

  let rowToWrite: Record<string, unknown> | null = null;

  if (entryType === "FAVORITE") {
    const resourceId = asNonEmptyString(p.resourceId);
    if (resourceId) {
      rowToWrite = {
        user_id: userId,
        id: entryId,
        entry_type: "FAVORITE",
        resource_id: resourceId,
        learning_path_id: null,
        body: null,
        week_iso: null,
        label: null,
        planned_minutes: null,
        status: null,
        is_optional: null,
        created_at: createdAt,
        updated_at: updatedAt,
        deleted_at: effectiveDeletedAt,
        server_revision: nextRevision,
        server_updated_at: serverTime,
      };
    }
  } else if (entryType === "NOTE") {
    const resourceId = asNonEmptyString(p.resourceId);
    const body = asNonEmptyString(p.body);
    if (resourceId && body) {
      rowToWrite = {
        user_id: userId,
        id: entryId,
        entry_type: "NOTE",
        resource_id: resourceId,
        learning_path_id: null,
        body,
        week_iso: null,
        label: null,
        planned_minutes: null,
        status: null,
        is_optional: null,
        created_at: createdAt,
        updated_at: updatedAt,
        deleted_at: effectiveDeletedAt,
        server_revision: nextRevision,
        server_updated_at: serverTime,
      };
    }
  } else if (entryType === "WEEKLY_PLAN") {
    const weekIso = asNonEmptyString(p.weekIso);
    const label = asNonEmptyString(p.label);
    const resourceId =
      p.resourceId === undefined || p.resourceId === null ? null : asNonEmptyString(p.resourceId);
    const learningPathId =
      p.learningPathId === undefined || p.learningPathId === null
        ? null
        : asNonEmptyString(p.learningPathId);
    const plannedMinutes = typeof p.plannedMinutes === "number" ? p.plannedMinutes : NaN;
    const status = typeof p.status === "string" ? p.status : "";

    if (
      weekIso &&
      label &&
      (p.resourceId === undefined || p.resourceId === null || resourceId !== null) &&
      (p.learningPathId === undefined || p.learningPathId === null || learningPathId !== null) &&
      Number.isInteger(plannedMinutes) &&
      plannedMinutes >= 0 &&
      VALID_WEEKLY_STATUSES.has(status) &&
      p.isOptional === true
    ) {
      rowToWrite = {
        user_id: userId,
        id: entryId,
        entry_type: "WEEKLY_PLAN",
        resource_id: resourceId,
        learning_path_id: learningPathId,
        body: null,
        week_iso: weekIso,
        label,
        planned_minutes: plannedMinutes,
        status,
        is_optional: true,
        created_at: createdAt,
        updated_at: updatedAt,
        deleted_at: effectiveDeletedAt,
        server_revision: nextRevision,
        server_updated_at: serverTime,
      };
    }
  }

  if (!rowToWrite) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: "REJECTED_PERMANENT",
      errorCode: "VALIDATION_ERROR",
      errorMessage: "Champs favorites_and_plans incomplets ou invalides.",
    };
  }

  const { data: existingEntry, error: readErr } = await supabase
    .from("favorites_and_plans")
    .select("*")
    .eq("user_id", userId)
    .eq("id", entryId)
    .maybeSingle();

  if (readErr) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: isRetryableDbError(readErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
      errorCode: readErr.code ?? "SYNC_DB_ERROR",
      errorMessage: readErr.message,
    };
  }

  if (entryType === "NOTE" && existingEntry && existingEntry.entry_type === "NOTE") {
    const existingRev = asNonEmptyString(existingEntry.server_revision);
    const existingDeleted = existingEntry.deleted_at !== null;
    const bodyChanged = existingEntry.body !== rowToWrite.body;

    if (!existingDeleted && effectiveDeletedAt === null && bodyChanged && item.baseRevision !== existingRev) {
      const remoteRecord = mapFavoriteOrPlanRow(existingEntry as Record<string, unknown>);
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: "CONFLICT",
        serverRevision: existingRev,
        errorCode: "SYNC_CONFLICT",
        errorMessage: "Conflit de révision sur la note personnelle : copie locale préservée.",
        remoteRecord,
      };
    }
  }

  let finalRevision = nextRevision;

  if (existingEntry && (entryType === "FAVORITE" || entryType === "WEEKLY_PLAN")) {
    const existingUpdatedAt = asIsoDateTime(existingEntry.updated_at);
    const cmp = existingUpdatedAt ? compareIsoInstants(existingUpdatedAt, updatedAt) : -1;
    if (
      cmp > 0 ||
      (cmp === 0 && existingEntry.deleted_at !== null && effectiveDeletedAt === null)
    ) {
      finalRevision = String(existingEntry.server_revision);
    } else {
      const { error: upsertErr } = await supabase
        .from("favorites_and_plans")
        .upsert(rowToWrite, { onConflict: "user_id,id" });
      if (upsertErr) {
        return {
          outboxId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: isRetryableDbError(upsertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
          errorCode: upsertErr.code ?? "SYNC_DB_ERROR",
          errorMessage: upsertErr.message,
        };
      }
    }
  } else {
    const { error: upsertErr } = await supabase
      .from("favorites_and_plans")
      .upsert(rowToWrite, { onConflict: "user_id,id" });
    if (upsertErr) {
      return {
        outboxId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: isRetryableDbError(upsertErr) ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
        errorCode: upsertErr.code ?? "SYNC_DB_ERROR",
        errorMessage: upsertErr.message,
      };
    }
  }

  const recorded = await recordAppliedMutation(supabase, userId, item, finalRevision, serverTime);
  if (!recorded.ok) {
    return {
      outboxId: item.id,
      idempotencyKey: item.idempotencyKey,
      status: recorded.retryable ? "REJECTED_RETRYABLE" : "REJECTED_PERMANENT",
      errorCode: recorded.code,
      errorMessage: recorded.message,
    };
  }

  return {
    outboxId: item.id,
    idempotencyKey: item.idempotencyKey,
    status: "APPLIED",
    serverRevision: finalRevision,
  };
}

function toLocalizedText(frRaw: unknown, arRaw: unknown, fallbackFr: string): LocalizedText {
  const fr = asNonEmptyString(frRaw) ?? fallbackFr;
  const ar = asNonEmptyString(arRaw);
  return ar ? { fr, ar } : { fr };
}

function normalizeLocalizedArray(raw: unknown): LocalizedText[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: LocalizedText[] = [];
  for (const item of raw) {
    if (isPlainRecord(item)) {
      const fr = asNonEmptyString(item.fr);
      if (fr) {
        const ar = asNonEmptyString(item.ar);
        result.push(ar ? { fr, ar } : { fr });
      }
    }
  }
  return result;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

function isHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function handlePullDelta(
  supabase: SupabaseClient,
  userId: string,
  cursor: string | null,
): Promise<Response> {
  const serverTime = new Date().toISOString();
  const sinceIso = cursor ? asIsoDateTime(cursor) : null;

  let prefsQuery = supabase.from("user_preferences").select("*").eq("user_id", userId);
  let posQuery = supabase.from("reading_positions").select("*").eq("user_id", userId);
  let eventsQuery = supabase
    .from("learning_events")
    .select("*")
    .eq("user_id", userId)
    .order("occurred_at", { ascending: true });
  let attemptsQuery = supabase
    .from("assessment_attempts")
    .select("*")
    .eq("user_id", userId)
    .order("completed_at", { ascending: true });
  let favQuery = supabase.from("favorites_and_plans").select("*").eq("user_id", userId);

  let taxonomyQuery = supabase.from("editorial_taxonomy").select("*");
  let pathsActiveQuery = supabase
    .from("editorial_learning_paths")
    .select("*")
    .in("status", ["PUBLISHED", "UPDATE_NEEDED"]);
  let pathsSuspendedQuery = supabase
    .from("editorial_learning_paths")
    .select("id")
    .eq("status", "SUSPENDED");
  let resourcesActiveQuery = supabase
    .from("editorial_resources")
    .select("*")
    .in("status", ["PUBLISHED", "UPDATE_NEEDED"]);
  let resourcesSuspendedQuery = supabase
    .from("editorial_resources")
    .select("id")
    .eq("status", "SUSPENDED");
  let assessmentsActiveQuery = supabase
    .from("editorial_assessments")
    .select("*")
    .in("status", ["PUBLISHED", "UPDATE_NEEDED"]);
  let assessmentsSuspendedQuery = supabase
    .from("editorial_assessments")
    .select("id")
    .eq("status", "SUSPENDED");
  let watchActiveQuery = supabase
    .from("scientific_watch_items")
    .select(
      "id, title_fr, title_ar, summary_fr, summary_ar, source_name, source_url, published_at, domain_ids, status, reviewed_at, non_clinical_disclaimer, contains_real_patient_data, updated_at",
    )
    .eq("status", "PUBLISHED")
    .eq("non_clinical_disclaimer", true)
    .eq("contains_real_patient_data", false);

  if (sinceIso) {
    prefsQuery = prefsQuery.gt("server_updated_at", sinceIso);
    posQuery = posQuery.gt("server_updated_at", sinceIso);
    eventsQuery = eventsQuery.gt("server_updated_at", sinceIso);
    attemptsQuery = attemptsQuery.gt("server_updated_at", sinceIso);
    favQuery = favQuery.gt("server_updated_at", sinceIso);

    taxonomyQuery = taxonomyQuery.gt("updated_at", sinceIso);
    pathsActiveQuery = pathsActiveQuery.gt("updated_at", sinceIso);
    pathsSuspendedQuery = pathsSuspendedQuery.gt("updated_at", sinceIso);
    resourcesActiveQuery = resourcesActiveQuery.gt("updated_at", sinceIso);
    resourcesSuspendedQuery = resourcesSuspendedQuery.gt("updated_at", sinceIso);
    assessmentsActiveQuery = assessmentsActiveQuery.gt("updated_at", sinceIso);
    assessmentsSuspendedQuery = assessmentsSuspendedQuery.gt("updated_at", sinceIso);
    watchActiveQuery = watchActiveQuery.gt("updated_at", sinceIso);
  }

  const [
    prefsRes,
    posRes,
    eventsRes,
    attemptsRes,
    favRes,
    taxonomyRes,
    pathsActiveRes,
    pathsSuspendedRes,
    resourcesActiveRes,
    resourcesSuspendedRes,
    assessmentsActiveRes,
    assessmentsSuspendedRes,
    watchActiveRes,
    watchWithdrawnRes,
  ] = await Promise.all([
    prefsQuery.maybeSingle(),
    posQuery,
    eventsQuery,
    attemptsQuery,
    favQuery,
    taxonomyQuery,
    pathsActiveQuery,
    pathsSuspendedQuery,
    resourcesActiveQuery,
    resourcesSuspendedQuery,
    assessmentsActiveQuery,
    assessmentsSuspendedQuery,
    watchActiveQuery,
    sinceIso
      ? supabase.rpc("isp_list_withdrawn_watch_ids", { p_updated_since: sinceIso })
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);

  const userQueryError =
    prefsRes.error || posRes.error || eventsRes.error || attemptsRes.error || favRes.error;
  if (userQueryError) {
    return jsonResponse(
      {
        code: userQueryError.code ?? "SYNC_PULL_ERROR",
        error: userQueryError.message,
      },
      isRetryableDbError(userQueryError) ? 503 : 500,
    );
  }

  const delta: Record<string, unknown> = {
    nextCursor: serverTime,
    serverTime,
  };

  if (prefsRes.data && isPlainRecord(prefsRes.data)) {
    const mappedPrefs = mapUserPreferencesRow(prefsRes.data);
    delta.userPreferences = mappedPrefs;
  }

  if (Array.isArray(posRes.data) && posRes.data.length > 0) {
    delta.readingPositions = posRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map(mapReadingPositionRow);
  }

  if (Array.isArray(eventsRes.data) && eventsRes.data.length > 0) {
    delta.learningEvents = eventsRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map(mapLearningEventRow);
  }

  if (Array.isArray(attemptsRes.data) && attemptsRes.data.length > 0) {
    delta.assessmentAttempts = attemptsRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map(mapAssessmentAttemptRow);
  }

  if (Array.isArray(favRes.data) && favRes.data.length > 0) {
    const mappedFavs = favRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map(mapFavoriteOrPlanRow)
      .filter((entry): entry is Record<string, unknown> => entry !== null);
    if (mappedFavs.length > 0) {
      delta.favoritesAndPlans = mappedFavs;
    }
  }

  if (!taxonomyRes.error && Array.isArray(taxonomyRes.data) && taxonomyRes.data.length > 0) {
    const taxonomyNodes = taxonomyRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => {
        const descFr = asNonEmptyString(row.description_fr);
        const parentId = asNonEmptyString(row.parent_id);
        return {
          id: String(row.id),
          kind: row.kind === "COMPETENCY" ? "COMPETENCY" : "DOMAIN",
          code: String(row.code),
          title: toLocalizedText(row.title_fr, row.title_ar, String(row.code)),
          ...(descFr ? { description: toLocalizedText(descFr, row.description_ar, descFr) } : {}),
          ...(parentId ? { parentId } : {}),
          order: typeof row.sort_order === "number" && row.sort_order >= 0 ? Math.trunc(row.sort_order) : 0,
          updatedAt: asIsoDateTime(row.updated_at) ?? serverTime,
        };
      });
    if (taxonomyNodes.length > 0) {
      delta.taxonomyNodes = taxonomyNodes;
    }
  }

  if (!pathsActiveRes.error && Array.isArray(pathsActiveRes.data) && pathsActiveRes.data.length > 0) {
    const learningPaths = pathsActiveRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => {
        const rawCriteria = isPlainRecord(row.completion_criteria) ? row.completion_criteria : {};
        const rawRatio = Number(rawCriteria.minRequiredResourceRatio ?? 1);
        const minRequiredResourceRatio =
          Number.isFinite(rawRatio) && rawRatio > 0 && rawRatio <= 1 ? rawRatio : 1;
        const rawMinScore = rawCriteria.minAssessmentScorePercent;
        const hasValidMinScore =
          typeof rawMinScore === "number" &&
          Number.isFinite(rawMinScore) &&
          rawMinScore >= 0 &&
          rawMinScore <= 100;

        const rawItems = Array.isArray(row.items) ? row.items : [];
        const items = rawItems
          .filter((it): it is Record<string, unknown> => isPlainRecord(it))
          .map((it, idx) => ({
            resourceId: asNonEmptyString(it.resourceId) ?? "",
            order: typeof it.order === "number" && it.order >= 0 ? Math.trunc(it.order) : idx,
            requirement: it.requirement === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
          }))
          .filter((it) => it.resourceId.length > 0);

        return {
          id: String(row.id),
          slug: String(row.slug),
          title: toLocalizedText(row.title_fr, row.title_ar, String(row.slug)),
          summary: toLocalizedText(row.summary_fr, row.summary_ar, String(row.slug)),
          learningObjectives: normalizeLocalizedArray(row.learning_objectives),
          completionCriteria: {
            minRequiredResourceRatio,
            ...(hasValidMinScore ? { minAssessmentScorePercent: rawMinScore } : {}),
          },
          domainIds: normalizeStringArray(row.domain_ids),
          competencyIds: normalizeStringArray(row.competency_ids),
          items,
          estimatedMinutes:
            typeof row.estimated_minutes === "number" && row.estimated_minutes >= 0
              ? Math.trunc(row.estimated_minutes)
              : 30,
          status: row.status === "UPDATE_NEEDED" ? "UPDATE_NEEDED" : "PUBLISHED",
          version: asNonEmptyString(row.version) ?? "1.0.0",
          updatedAt: asIsoDateTime(row.updated_at) ?? serverTime,
        };
      });
    if (learningPaths.length > 0) {
      delta.learningPaths = learningPaths;
    }
  }

  if (
    !pathsSuspendedRes.error &&
    Array.isArray(pathsSuspendedRes.data) &&
    pathsSuspendedRes.data.length > 0
  ) {
    const suspendedLearningPathIds = pathsSuspendedRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => asNonEmptyString(row.id))
      .filter((id): id is string => id !== null);
    if (suspendedLearningPathIds.length > 0) {
      delta.suspendedLearningPathIds = suspendedLearningPathIds;
    }
  }

  if (
    !resourcesActiveRes.error &&
    Array.isArray(resourcesActiveRes.data) &&
    resourcesActiveRes.data.length > 0
  ) {
    const resources: Record<string, unknown>[] = [];
    const resourceContents: Record<string, unknown>[] = [];

    for (const row of resourcesActiveRes.data) {
      if (!isPlainRecord(row)) continue;
      const id = asNonEmptyString(row.id);
      const slug = asNonEmptyString(row.canonical_slug);
      if (!id || !slug) continue;

      const updatedAt = asIsoDateTime(row.updated_at) ?? serverTime;
      const publishedAt = asIsoDateTime(row.published_at) ?? updatedAt;
      const version = asNonEmptyString(row.version) ?? "1.0.0";
      const titleFr = asNonEmptyString(row.title_fr) ?? slug;

      resources.push({
        id,
        slug,
        kind: asNonEmptyString(row.kind) ?? "LESSON",
        title: toLocalizedText(titleFr, row.title_ar, slug),
        summary: toLocalizedText(row.summary_fr, row.summary_ar, titleFr),
        learningObjectives: normalizeLocalizedArray(row.learning_objectives),
        domainIds: normalizeStringArray(row.domain_ids),
        competencyIds: normalizeStringArray(row.competency_ids),
        estimatedMinutes:
          typeof row.estimated_minutes === "number" && row.estimated_minutes >= 0
            ? Math.trunc(row.estimated_minutes)
            : 10,
        status: row.status === "UPDATE_NEEDED" ? "UPDATE_NEEDED" : "PUBLISHED",
        version,
        publishedAt,
        updatedAt,
        nonClinicalDisclaimer: true,
        containsRealPatientData: false,
      });

      const titleAr = asNonEmptyString(row.title_ar);
      const bodyFr =
        typeof row.body_markdown_fr === "string" && row.body_markdown_fr.trim().length > 0
          ? row.body_markdown_fr
          : null;
      const bodyAr =
        typeof row.body_markdown_ar === "string" && row.body_markdown_ar.trim().length > 0
          ? row.body_markdown_ar
          : null;

      const frSections = bodyFr
        ? [
            {
              id: `${id}-fr-1`,
              heading: titleFr,
              bodyMarkdown: bodyFr,
              order: 0,
            },
          ]
        : [];
      const arSections = bodyAr
        ? [
            {
              id: `${id}-ar-1`,
              heading: titleAr ?? titleFr,
              bodyMarkdown: bodyAr,
              order: 0,
            },
          ]
        : [];

      const locales: Record<string, unknown> = {};
      if (frSections.length > 0) {
        locales.fr = { sections: frSections };
      }
      if (arSections.length > 0) {
        locales.ar = { sections: arSections };
      }

      const defaultLocale = frSections.length > 0 ? "fr" : arSections.length > 0 ? "ar" : "fr";
      const defaultSections = defaultLocale === "ar" ? arSections : frSections;

      resourceContents.push({
        resourceId: id,
        version,
        locale: defaultLocale,
        sections: defaultSections,
        references: [],
        keyTakeaways: [],
        ...(Object.keys(locales).length > 0 ? { locales } : {}),
        updatedAt,
      });
    }

    if (resources.length > 0) {
      delta.resources = resources;
      delta.resourceContents = resourceContents;
    }
  }

  if (
    !resourcesSuspendedRes.error &&
    Array.isArray(resourcesSuspendedRes.data) &&
    resourcesSuspendedRes.data.length > 0
  ) {
    const suspendedResourceIds = resourcesSuspendedRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => asNonEmptyString(row.id))
      .filter((id): id is string => id !== null);
    if (suspendedResourceIds.length > 0) {
      delta.suspendedResourceIds = suspendedResourceIds;
    }
  }

  if (
    !assessmentsActiveRes.error &&
    Array.isArray(assessmentsActiveRes.data) &&
    assessmentsActiveRes.data.length > 0
  ) {
    const assessments = assessmentsActiveRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => {
        const resourceId = asNonEmptyString(row.resource_id);
        const learningPathId = asNonEmptyString(row.learning_path_id);
        const rawQuestions = Array.isArray(row.questions) ? row.questions : [];
        const questions = rawQuestions
          .filter((q): q is Record<string, unknown> => isPlainRecord(q))
          .map((q) => {
            const qId = asNonEmptyString(q.id) ?? "q";
            const rawPrompt = isPlainRecord(q.prompt) ? q.prompt : {};
            const rawRationale = isPlainRecord(q.rationale) ? q.rationale : {};
            const rawOptions = Array.isArray(q.options) ? q.options : [];
            const options = rawOptions
              .filter((o): o is Record<string, unknown> => isPlainRecord(o))
              .map((o) => {
                const optId = asNonEmptyString(o.id) ?? "opt";
                const rawLabel = isPlainRecord(o.label) ? o.label : {};
                return {
                  id: optId,
                  label: toLocalizedText(rawLabel.fr, rawLabel.ar, optId),
                };
              });
            const correctOptionIds = normalizeStringArray(q.correctOptionIds);
            return {
              id: qId,
              prompt: toLocalizedText(rawPrompt.fr, rawPrompt.ar, qId),
              options,
              correctOptionIds:
                correctOptionIds.length > 0
                  ? correctOptionIds
                  : options.length > 0
                    ? [options[0].id]
                    : ["opt"],
              rationale: toLocalizedText(rawRationale.fr, rawRationale.ar, "Justification"),
            };
          })
          .filter((q) => q.options.length > 0 && q.correctOptionIds.length > 0);

        const rawPassing = Number(row.passing_score_percent ?? 70);
        const passingScorePercent =
          Number.isFinite(rawPassing) && rawPassing >= 0 && rawPassing <= 100 ? rawPassing : 70;

        return {
          id: String(row.id),
          ...(resourceId ? { resourceId } : {}),
          ...(learningPathId ? { learningPathId } : {}),
          format: asNonEmptyString(row.format) ?? "MCQ",
          title: toLocalizedText(row.title_fr, row.title_ar, String(row.id)),
          instructions: toLocalizedText(
            row.instructions_fr,
            row.instructions_ar,
            "Évaluation formative",
          ),
          passingScorePercent,
          isCertifying: false,
          questions,
          status: row.status === "UPDATE_NEEDED" ? "UPDATE_NEEDED" : "PUBLISHED",
          version: asNonEmptyString(row.version) ?? "1.0.0",
          updatedAt: asIsoDateTime(row.updated_at) ?? serverTime,
        };
      });
    if (assessments.length > 0) {
      delta.assessments = assessments;
    }
  }

  if (
    !assessmentsSuspendedRes.error &&
    Array.isArray(assessmentsSuspendedRes.data) &&
    assessmentsSuspendedRes.data.length > 0
  ) {
    const suspendedAssessmentIds = assessmentsSuspendedRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => asNonEmptyString(row.id))
      .filter((id): id is string => id !== null);
    if (suspendedAssessmentIds.length > 0) {
      delta.suspendedAssessmentIds = suspendedAssessmentIds;
    }
  }

  if (!watchActiveRes.error && Array.isArray(watchActiveRes.data) && watchActiveRes.data.length > 0) {
    const watchItems = watchActiveRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => {
        const reviewedAt = asIsoDateTime(row.reviewed_at);
        return {
          id: String(row.id),
          title: toLocalizedText(row.title_fr, row.title_ar, "Veille scientifique"),
          summary: toLocalizedText(row.summary_fr, row.summary_ar, "Résumé"),
          sourceName: asNonEmptyString(row.source_name) ?? "Source",
          ...(isHttpsUrl(row.source_url) ? { sourceUrl: row.source_url.trim() } : {}),
          publishedAt: asIsoDateTime(row.published_at) ?? serverTime,
          domainIds: normalizeStringArray(row.domain_ids),
          status: "PUBLISHED",
          ...(reviewedAt ? { reviewedAt } : {}),
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
          cachedAt: serverTime,
        };
      });
    if (watchItems.length > 0) {
      delta.watchItems = watchItems;
    }
  }

  if (
    !watchWithdrawnRes.error &&
    Array.isArray(watchWithdrawnRes.data) &&
    watchWithdrawnRes.data.length > 0
  ) {
    const suspendedWatchItemIds = watchWithdrawnRes.data
      .filter((row): row is Record<string, unknown> => isPlainRecord(row))
      .map((row) => asNonEmptyString(row.id))
      .filter((id): id is string => id !== null);
    if (suspendedWatchItemIds.length > 0) {
      delta.suspendedWatchItemIds = suspendedWatchItemIds;
    }
  }

  return jsonResponse({ delta }, 200);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { code: "METHOD_NOT_ALLOWED", error: "Only POST is supported." },
      405,
    );
  }

  const token = extractBearerJwt(req);
  if (!token) {
    return jsonResponse(
      {
        code: "SYNC_AUTH_REQUIRED",
        error: "Session expirée ou jeton JWT absent (401).",
      },
      401,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim() ?? "";
  const supabaseKey = resolvePublishableKey();
  if (!supabaseUrl || !supabaseKey) {
    return jsonResponse(
      {
        code: "SYNC_CONFIG_ERROR",
        error: "Configuration serveur Supabase incomplète.",
      },
      500,
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse(
      {
        code: "SYNC_AUTH_REQUIRED",
        error: "Jeton JWT invalide ou expiré (401).",
      },
      401,
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse(
      {
        code: profileError.code ?? "SYNC_PROFILE_ERROR",
        error: "Impossible de vérifier le statut du profil utilisateur.",
      },
      isRetryableDbError(profileError) ? 503 : 500,
    );
  }

  if (profile && profile.is_active === false) {
    return jsonResponse(
      {
        code: "ACCOUNT_DISABLED",
        error: "Compte désactivé : synchronisation refusée (403).",
      },
      403,
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { code: "INVALID_JSON", error: "Corps JSON invalide." },
      400,
    );
  }

  if (!isPlainRecord(body) || typeof body.action !== "string") {
    return jsonResponse(
      { code: "INVALID_REQUEST", error: "Champ action ('push' | 'pull') requis." },
      400,
    );
  }

  if (body.action === "pull") {
    const cursor =
      body.cursor === null || body.cursor === undefined
        ? null
        : typeof body.cursor === "string"
          ? body.cursor
          : null;
    if (body.cursor !== null && body.cursor !== undefined && typeof body.cursor !== "string") {
      return jsonResponse(
        { code: "INVALID_CURSOR", error: "Le curseur pull doit être une chaîne ou null." },
        400,
      );
    }
    return handlePullDelta(supabase, user.id, cursor);
  }

  if (body.action === "push") {
    if (!Array.isArray(body.items)) {
      return jsonResponse(
        { code: "INVALID_BATCH", error: "Le champ items doit être un tableau." },
        400,
      );
    }
    if (body.items.length > MAX_SYNC_BATCH_ITEMS) {
      return jsonResponse(
        {
          code: "BATCH_TOO_LARGE",
          error: `Un lot ne peut dépasser ${MAX_SYNC_BATCH_ITEMS} éléments.`,
        },
        400,
      );
    }

    const serverTime = new Date().toISOString();
    const results: SyncBatchPushItemResult[] = [];

    for (const rawItem of body.items) {
      const validation = validateIncomingItem(rawItem);
      if (!validation.valid) {
        results.push({
          outboxId: validation.outboxId,
          idempotencyKey: validation.idempotencyKey,
          status: "REJECTED_PERMANENT",
          errorCode: "VALIDATION_ERROR",
          errorMessage: validation.message,
        });
        continue;
      }

      const itemResult = await applyPushItem(supabase, user.id, validation.item, serverTime);
      results.push(itemResult);
    }

    return jsonResponse({ results, serverTime }, 200);
  }

  return jsonResponse(
    { code: "UNSUPPORTED_ACTION", error: "Action non supportée (attendu: push ou pull)." },
    400,
  );
});
