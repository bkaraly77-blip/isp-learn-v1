import { assertNoPatientData } from './business-rules';
import type {
  AssessmentAttempt,
  AssessmentDefinition,
  CanonicalResource,
  FavoriteAndPlanEntry,
  FavoriteEntry,
  IsoDateTimeString,
  LearningEvent,
  LearningPath,
  PersonalNoteEntry,
  ReadingPosition,
  ResourceContent,
  StoreName,
  SyncOutboxMetaRecord,
  TaxonomyNode,
  UserPreferences,
  WatchItemCache,
  WeeklyPlanItem,
} from './entities';
import { IspLearnError } from './errors';

export const SYNCABLE_PUSH_STORES = [
  'user_preferences',
  'reading_positions',
  'learning_events',
  'assessment_attempts',
  'favorites_and_plans',
] as const;

export type SyncablePushStore = (typeof SYNCABLE_PUSH_STORES)[number];

export const COALESCABLE_PUSH_STORES = [
  'reading_positions',
  'user_preferences',
] as const;

export type CoalescablePushStore = (typeof COALESCABLE_PUSH_STORES)[number];

export const APPEND_ONLY_PUSH_STORES = [
  'learning_events',
  'assessment_attempts',
] as const;

export type AppendOnlyPushStore = (typeof APPEND_ONLY_PUSH_STORES)[number];

export const MAX_SYNC_BATCH_ITEMS = 20;
export const MAX_SYNC_BATCH_BYTES = 256 * 1024;
export const IN_FLIGHT_RECOVERY_TIMEOUT_MS = 60_000;
export const SYNC_LEASE_TTL_MS = 30_000;
export const SYNCED_RETENTION_DAYS = 7;
export const SYNCED_MAX_ARCHIVED = 200;

export const BACKOFF_SCHEDULE_MS = [
  2_000,
  5_000,
  15_000,
  45_000,
  120_000,
  300_000,
  900_000,
] as const;

export type SyncItemPushResultStatus =
  | 'APPLIED'
  | 'ALREADY_APPLIED'
  | 'CONFLICT'
  | 'REJECTED_RETRYABLE'
  | 'REJECTED_PERMANENT';

export interface SyncBatchPushItemResult {
  outboxId: string;
  idempotencyKey: string;
  status: SyncItemPushResultStatus;
  serverRevision?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  remoteRecord?: Record<string, unknown> | null;
}

export interface SyncPullDelta {
  nextCursor: string;
  serverTime: IsoDateTimeString;
  taxonomyNodes?: readonly TaxonomyNode[];
  learningPaths?: readonly LearningPath[];
  resources?: readonly CanonicalResource[];
  resourceContents?: readonly ResourceContent[];
  assessments?: readonly AssessmentDefinition[];
  watchItems?: readonly WatchItemCache[];
  suspendedResourceIds?: readonly string[];
  suspendedLearningPathIds?: readonly string[];
  suspendedAssessmentIds?: readonly string[];
  suspendedWatchItemIds?: readonly string[];
  userPreferences?: UserPreferences | null;
  readingPositions?: readonly ReadingPosition[];
  learningEvents?: readonly LearningEvent[];
  assessmentAttempts?: readonly AssessmentAttempt[];
  favoritesAndPlans?: readonly FavoriteAndPlanEntry[];
}

export type SyncUiMode =
  | 'LOCAL_ONLY'
  | 'OFFLINE'
  | 'SYNCING'
  | 'UP_TO_DATE'
  | 'PENDING'
  | 'AUTH_REQUIRED'
  | 'ACTION_REQUIRED'
  | 'ERROR';

export interface SyncStatusSnapshot {
  mode: SyncUiMode;
  isConfigured: boolean;
  isAuthenticated: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  authPaused: boolean;
  pendingCount: number;
  retryableCount: number;
  deadLetterCount: number;
  lastSyncedAt: IsoDateTimeString | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  conflictCopyCount: number;
}

export function isSyncablePushStore(store: StoreName): store is SyncablePushStore {
  return (SYNCABLE_PUSH_STORES as readonly string[]).includes(store);
}

export function isCoalescableStore(store: StoreName): store is CoalescablePushStore {
  return (COALESCABLE_PUSH_STORES as readonly string[]).includes(store);
}

export function isAppendOnlyStore(store: StoreName): store is AppendOnlyPushStore {
  return (APPEND_ONLY_PUSH_STORES as readonly string[]).includes(store);
}

const FREE_TEXT_FIELD_KEYS = new Set(['body', 'label', 'title', 'summary', 'description', 'note']);

function scanFreeTextFields(
  value: unknown,
  path: string,
  inspectAllStrings: boolean,
): void {
  if (typeof value === 'string') {
    if (inspectAllStrings && value.trim().length > 0) {
      assertNoPatientData(value, path);
    }
    return;
  }

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      scanFreeTextFields(value[index], `${path}[${index}]`, inspectAllStrings);
    }
    return;
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    for (const [key, nested] of entries) {
      const nextPath = path ? `${path}.${key}` : key;
      const shouldInspectString = inspectAllStrings || FREE_TEXT_FIELD_KEYS.has(key);
      if (typeof nested === 'string') {
        if (shouldInspectString && nested.trim().length > 0) {
          assertNoPatientData(nested, nextPath);
        }
      } else {
        scanFreeTextFields(nested, nextPath, shouldInspectString);
      }
    }
  }
}

/**
 * D-18 / BR-15 & ADR-002: Blocks non-syncable stores (app_metadata, progress_projections,
 * pull-only catalogs) and enforces assertNoPatientData on user free-text before outbox queueing.
 */
export function assertSafeOutboxPayload(
  entityStore: StoreName,
  payload: Record<string, unknown>,
): void {
  if (!isSyncablePushStore(entityStore)) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      `Le store "${entityStore}" n’est pas éligible au push Outbox Sync.`,
    );
  }

  scanFreeTextFields(payload, entityStore, false);
}

/**
 * Pure UTF-8 byte length calculation without host globals.
 */
export function estimateUtf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function compareOutboxRecordsCausalOrder(
  a: Pick<SyncOutboxMetaRecord, 'createdAt' | 'id'>,
  b: Pick<SyncOutboxMetaRecord, 'createdAt' | 'id'>,
): number {
  const timeCmp = a.createdAt.localeCompare(b.createdAt);
  if (timeCmp !== 0) {
    return timeCmp;
  }
  return a.id.localeCompare(b.id);
}

/**
 * ADR-002 §5.3: Selects a causally ordered batch bounded by maxItems (20) and maxBytes (256 KiB).
 */
export function selectBoundedOutboxBatch(
  candidates: readonly SyncOutboxMetaRecord[],
  maxItems: number = MAX_SYNC_BATCH_ITEMS,
  maxBytes: number = MAX_SYNC_BATCH_BYTES,
): SyncOutboxMetaRecord[] {
  const sorted = [...candidates].sort(compareOutboxRecordsCausalOrder);
  const batch: SyncOutboxMetaRecord[] = [];
  let runningBytes = 2; // JSON array wrapper

  for (const candidate of sorted) {
    if (batch.length >= maxItems) {
      break;
    }
    const serializedItem = JSON.stringify(candidate);
    const itemBytes = estimateUtf8ByteLength(serializedItem) + (batch.length > 0 ? 1 : 0);
    if (batch.length > 0 && runningBytes + itemBytes > maxBytes) {
      break;
    }
    batch.push(candidate);
    runningBytes += itemBytes;
  }

  return batch;
}

/**
 * ADR-002 §5.3: Exponential backoff schedule (2s..15m) with +/-20% jitter,
 * honoring explicit Retry-After hints when supplied.
 */
export function computeRetryDelayMs(
  attemptCount: number,
  randomUnit: number = 0.5,
  retryAfterSeconds?: number,
): number {
  const maxDelay = BACKOFF_SCHEDULE_MS[BACKOFF_SCHEDULE_MS.length - 1];
  if (typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(Math.round(retryAfterSeconds * 1000), maxDelay);
  }

  const index = Math.min(Math.max(attemptCount - 1, 0), BACKOFF_SCHEDULE_MS.length - 1);
  const baseDelay = BACKOFF_SCHEDULE_MS[index];
  const clampedRandom = Number.isFinite(randomUnit) ? Math.min(1, Math.max(0, randomUnit)) : 0.5;
  const jitterFactor = 0.8 + 0.4 * clampedRandom;
  return Math.round(baseDelay * jitterFactor);
}

/**
 * ADR-002 §5.2: Coalesces consecutive PENDING mutations on coalescable mutable stores
 * (reading_positions, user_preferences), keeping the oldest idempotencyKey & baseRevision
 * and the latest payload & clientTimestamp. Never touches append-only stores.
 */
export function coalescePendingOutboxRecords(records: readonly SyncOutboxMetaRecord[]): {
  kept: SyncOutboxMetaRecord[];
  supersededIds: string[];
} {
  const groups = new Map<string, SyncOutboxMetaRecord[]>();
  const passthrough: SyncOutboxMetaRecord[] = [];

  for (const record of records) {
    if (record.status === 'PENDING' && isCoalescableStore(record.entityStore)) {
      const key = `${record.entityStore}::${record.entityId}`;
      const list = groups.get(key) ?? [];
      list.push(record);
      groups.set(key, list);
    } else {
      passthrough.push(record);
    }
  }

  const coalesced: SyncOutboxMetaRecord[] = [];
  const supersededIds: string[] = [];

  for (const group of groups.values()) {
    const ordered = [...group].sort(compareOutboxRecordsCausalOrder);
    if (ordered.length === 1) {
      coalesced.push(ordered[0]);
      continue;
    }

    const oldest = ordered[0];
    const newest = ordered[ordered.length - 1];
    coalesced.push({
      ...oldest,
      operation: newest.operation,
      payload: newest.payload,
      clientTimestamp: newest.clientTimestamp,
      updatedAt: newest.updatedAt,
    });

    for (let i = 1; i < ordered.length; i += 1) {
      supersededIds.push(ordered[i].id);
    }
  }

  return {
    kept: [...passthrough, ...coalesced].sort(compareOutboxRecordsCausalOrder),
    supersededIds,
  };
}

/**
 * ADR-002 §6: Max-Recency LWW on lastOpenedAt for ReadingPosition (BR-04).
 */
export function resolveReadingPositionConflict(
  local: ReadingPosition,
  remote: ReadingPosition,
): ReadingPosition {
  const cmp = remote.lastOpenedAt.localeCompare(local.lastOpenedAt);
  if (cmp > 0) {
    return remote;
  }
  if (cmp < 0) {
    return local;
  }
  if (remote.deletedAt && !local.deletedAt) {
    return remote;
  }
  if (local.deletedAt && !remote.deletedAt) {
    return local;
  }
  return remote;
}

/**
 * ADR-002 §6: Timestamped LWW on updatedAt for UserPreferences.
 */
export function resolveUserPreferencesConflict(
  local: UserPreferences,
  remote: UserPreferences,
): UserPreferences {
  const cmp = remote.updatedAt.localeCompare(local.updatedAt);
  if (cmp >= 0) {
    return remote;
  }
  return local;
}

/**
 * ADR-002 §6 & BR-05: LWW on updatedAt with tombstone preservation (deletedAt)
 * for FAVORITE and WEEKLY_PLAN entries, preventing phantom resurrections.
 */
export function resolveFavoriteOrPlanConflict<T extends FavoriteEntry | WeeklyPlanItem>(
  local: T,
  remote: T,
): T {
  const cmp = remote.updatedAt.localeCompare(local.updatedAt);
  if (cmp > 0) {
    return remote;
  }
  if (cmp < 0) {
    return local;
  }
  if (local.deletedAt && !remote.deletedAt) {
    return local;
  }
  if (remote.deletedAt && !local.deletedAt) {
    return remote;
  }
  return remote;
}

function formatUtcStampForConflictLabel(isoTimestamp: IsoDateTimeString): string {
  const datePart = isoTimestamp.slice(0, 10);
  const timePart = isoTimestamp.slice(11, 16);
  if (datePart.length === 10 && timePart.length === 5) {
    return `${datePart} ${timePart} UTC`;
  }
  return isoTimestamp;
}

/**
 * ADR-002 §6: Preserves a nurse's local PersonalNoteEntry on revision conflict
 * by creating a timestamped local copy instead of silently overwriting.
 */
export function createNoteConflictCopy(
  localNote: PersonalNoteEntry,
  conflictTimestamp: IsoDateTimeString,
  copyId: string,
): PersonalNoteEntry {
  assertNoPatientData(localNote.body, 'body');
  const stamp = formatUtcStampForConflictLabel(conflictTimestamp);
  const prefix = `[Conflit de synchronisation — ${stamp}]`;
  const bodyWithPrefix = localNote.body.startsWith('[Conflit de synchronisation')
    ? localNote.body
    : `${prefix}\n${localNote.body}`;

  return {
    id: copyId,
    entryType: 'NOTE',
    resourceId: localNote.resourceId,
    body: bodyWithPrefix,
    createdAt: conflictTimestamp,
    updatedAt: conflictTimestamp,
    deletedAt: null,
    serverRevision: null,
  };
}
