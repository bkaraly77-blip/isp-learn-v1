import type {
  IsoDateTimeString,
  PersonalNoteEntry,
  SyncBatchPushItemResult,
  SyncOutboxMetaRecord,
  SyncOutboxStatus,
  SyncPullDelta,
  SyncStatusSnapshot,
  SyncablePushStore,
} from '../domain';

export interface SyncTransportPushRequest {
  deviceId: string;
  items: readonly SyncOutboxMetaRecord[];
}

export type SyncTransportPushResponse =
  | {
      kind: 'OK';
      results: readonly SyncBatchPushItemResult[];
      serverTime: IsoDateTimeString;
    }
  | {
      kind: 'AUTH_EXPIRED';
      message?: string;
    }
  | {
      kind: 'RETRYABLE_ERROR';
      code: string;
      message: string;
      retryAfterSeconds?: number;
    }
  | {
      kind: 'PERMANENT_ERROR';
      code: string;
      message: string;
    };

export type SyncTransportPullResponse =
  | {
      kind: 'OK';
      delta: SyncPullDelta;
    }
  | {
      kind: 'AUTH_EXPIRED';
      message?: string;
    }
  | {
      kind: 'RETRYABLE_ERROR';
      code: string;
      message: string;
      retryAfterSeconds?: number;
    }
  | {
      kind: 'PERMANENT_ERROR';
      code: string;
      message: string;
    };

/**
 * Application port for remote Outbox Sync transport (ADR-002).
 * Completely independent from Supabase SDK and browser network primitives.
 */
export interface SyncTransportPort {
  readonly mode: 'LOCAL_NOOP' | 'REMOTE_SUPABASE';
  pushBatch(request: SyncTransportPushRequest): Promise<SyncTransportPushResponse>;
  pullDelta(cursor: string | null): Promise<SyncTransportPullResponse>;
}

export type SyncLockResult<T> =
  | { acquired: true; value: T }
  | { acquired: false };

/**
 * Application port for multi-tab exclusive synchronization lock.
 */
export interface SyncLockPort {
  withExclusiveLock<T>(lockName: string, task: () => Promise<T>): Promise<SyncLockResult<T>>;
}

export interface OutboxRepository {
  listAll(): Promise<SyncOutboxMetaRecord[]>;
  listByStatuses(statuses: readonly SyncOutboxStatus[]): Promise<SyncOutboxMetaRecord[]>;
  getById(id: string): Promise<SyncOutboxMetaRecord | null>;
  put(record: SyncOutboxMetaRecord): Promise<void>;
  bulkPut(records: readonly SyncOutboxMetaRecord[]): Promise<void>;
  deleteIds(ids: readonly string[]): Promise<void>;
  recoverStaleInFlight(nowIso: IsoDateTimeString, timeoutMs?: number): Promise<number>;
  purgeOldSynced(
    nowIso: IsoDateTimeString,
    retentionDays?: number,
    maxArchived?: number,
  ): Promise<number>;
}

export interface SyncPullApplySummary {
  upsertedCatalogCount: number;
  removedSuspendedCount: number;
  mergedUserRecordCount: number;
  conflictCopyCount: number;
  recomputedProjectionsCount: number;
}

export interface SyncStateRepository {
  getSyncCursor(): Promise<string | null>;
  setSyncCursor(cursor: string, syncedAt: IsoDateTimeString): Promise<void>;
  getLastSyncedAt(): Promise<IsoDateTimeString | null>;
  getOrCreateDeviceId(nowIso: IsoDateTimeString): Promise<string>;
  updateEntityServerRevision(
    entityStore: SyncablePushStore,
    entityId: string,
    serverRevision: string,
  ): Promise<void>;
  applyNoteConflictResolution(input: {
    remoteNote: PersonalNoteEntry;
    conflictCopy: PersonalNoteEntry;
  }): Promise<void>;
  applyPullDeltaAndRecomputeProjections(
    delta: SyncPullDelta,
    nowIso: IsoDateTimeString,
    createConflictId: () => string,
  ): Promise<SyncPullApplySummary>;
}

export type SyncSkipReason =
  | 'LOCAL_ONLY'
  | 'NOT_AUTHENTICATED'
  | 'OFFLINE'
  | 'AUTH_PAUSED'
  | 'LOCK_BUSY'
  | 'ALREADY_SYNCING';

export interface SyncCycleResult {
  executed: boolean;
  skippedReason?: SyncSkipReason;
  pushedCount: number;
  syncedCount: number;
  retryableCount: number;
  deadLetterCount: number;
  conflictCopyCount: number;
  removedSuspendedCount: number;
  authExpired: boolean;
  snapshot: SyncStatusSnapshot;
}

export interface OutboxSyncService {
  getStatus(): Promise<SyncStatusSnapshot>;
  listDeadLetterItems(): Promise<SyncOutboxMetaRecord[]>;
  syncNow(): Promise<SyncCycleResult>;
  retryDeadLetterItem(outboxId: string): Promise<SyncStatusSnapshot>;
  discardDeadLetterItem(outboxId: string): Promise<SyncStatusSnapshot>;
  resumeAfterReauth(): Promise<SyncStatusSnapshot>;
  setEnvironment?(env: {
    isConfigured: boolean;
    isAuthenticated: boolean;
    isOnline: boolean;
  }): void;
  subscribe(listener: (snapshot: SyncStatusSnapshot) => void): () => void;
}
