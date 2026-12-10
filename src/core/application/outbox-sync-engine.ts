import {
  assertSafeOutboxPayload,
  coalescePendingOutboxRecords,
  computeRetryDelayMs,
  createNoteConflictCopy,
  isSyncablePushStore,
  selectBoundedOutboxBatch,
  type IsoDateTimeString,
  type PersonalNoteEntry,
  type SyncOutboxMetaRecord,
  type SyncStatusSnapshot,
  type SyncUiMode,
} from '../domain';
import type {
  OutboxRepository,
  OutboxSyncService,
  SyncCycleResult,
  SyncLockPort,
  SyncSkipReason,
  SyncStateRepository,
  SyncTransportPort,
} from './sync-port';

export interface OutboxSyncEngineDeps {
  outboxRepo: OutboxRepository;
  syncStateRepo: SyncStateRepository;
  transport: SyncTransportPort;
  lock: SyncLockPort;
  getAuthState: () => { isConfigured: boolean; isAuthenticated: boolean };
  isOnline?: () => boolean;
  now?: () => IsoDateTimeString;
  createId?: () => string;
  random?: () => number;
  onDataMutated?: () => void;
}

function defaultNow(): IsoDateTimeString {
  return new Date().toISOString();
}

function defaultCreateId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function addMilliseconds(iso: IsoDateTimeString, deltaMs: number): IsoDateTimeString {
  const base = Date.parse(iso);
  const start = Number.isFinite(base) ? base : Date.now();
  return new Date(start + deltaMs).toISOString();
}

function isPersonalNoteCandidate(value: unknown): value is PersonalNoteEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    obj.entryType === 'NOTE' &&
    typeof obj.id === 'string' &&
    typeof obj.resourceId === 'string' &&
    typeof obj.body === 'string' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

/**
 * Pure Application-layer Outbox Sync engine (ADR-002).
 * Coordinates multi-tab locking, coalescing, bounded batches, exponential backoff + jitter,
 * 401 clean pause, lossless PersonalNoteEntry conflict preservation, and SUSPENDED purge.
 */
export function createOutboxSyncEngine(deps: OutboxSyncEngineDeps): OutboxSyncService {
  const now = deps.now ?? defaultNow;
  const createId = deps.createId ?? defaultCreateId;
  const random = deps.random ?? Math.random;
  let overrideEnv: { isConfigured: boolean; isAuthenticated: boolean; isOnline: boolean } | null =
    null;

  const readAuthState = () =>
    overrideEnv
      ? { isConfigured: overrideEnv.isConfigured, isAuthenticated: overrideEnv.isAuthenticated }
      : deps.getAuthState();
  const isOnline = () => (overrideEnv ? overrideEnv.isOnline : (deps.isOnline?.() ?? true));

  const listeners = new Set<(snapshot: SyncStatusSnapshot) => void>();

  let isSyncing = false;
  let authPaused = false;
  let lastErrorCode: string | null = null;
  let lastErrorMessage: string | null = null;
  let totalConflictCopies = 0;

  async function buildSnapshot(): Promise<SyncStatusSnapshot> {
    const [records, lastSyncedAt] = await Promise.all([
      deps.outboxRepo.listAll(),
      deps.syncStateRepo.getLastSyncedAt(),
    ]);

    const auth = readAuthState();
    const online = isOnline();

    let pendingCount = 0;
    let retryableCount = 0;
    let deadLetterCount = 0;

    for (const record of records) {
      if (record.status === 'PENDING' || record.status === 'IN_FLIGHT') {
        pendingCount += 1;
      } else if (record.status === 'FAILED_RETRYABLE') {
        retryableCount += 1;
      } else if (record.status === 'DEAD_LETTER') {
        deadLetterCount += 1;
      }
    }

    let mode: SyncUiMode;
    if (isSyncing) {
      mode = 'SYNCING';
    } else if (!auth.isConfigured || deps.transport.mode === 'LOCAL_NOOP' || !auth.isAuthenticated) {
      mode = 'LOCAL_ONLY';
    } else if (authPaused) {
      mode = 'AUTH_REQUIRED';
    } else if (deadLetterCount > 0) {
      mode = 'ACTION_REQUIRED';
    } else if (!online) {
      mode = 'OFFLINE';
    } else if (lastErrorCode !== null) {
      mode = 'ERROR';
    } else if (pendingCount + retryableCount > 0) {
      mode = 'PENDING';
    } else {
      mode = 'UP_TO_DATE';
    }

    return {
      mode,
      isConfigured: auth.isConfigured && deps.transport.mode !== 'LOCAL_NOOP',
      isAuthenticated: auth.isAuthenticated,
      isOnline: online,
      isSyncing,
      authPaused,
      pendingCount,
      retryableCount,
      deadLetterCount,
      lastSyncedAt,
      lastErrorCode,
      lastErrorMessage,
      conflictCopyCount: totalConflictCopies,
    };
  }

  async function emitSnapshot(): Promise<SyncStatusSnapshot> {
    const snapshot = await buildSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
    return snapshot;
  }

  function makeSkippedResult(
    skippedReason: SyncSkipReason,
    snapshot: SyncStatusSnapshot,
  ): SyncCycleResult {
    return {
      executed: false,
      skippedReason,
      pushedCount: 0,
      syncedCount: 0,
      retryableCount: 0,
      deadLetterCount: 0,
      conflictCopyCount: 0,
      removedSuspendedCount: 0,
      authExpired: false,
      snapshot,
    };
  }

  return {
    getStatus: buildSnapshot,

    async listDeadLetterItems(): Promise<SyncOutboxMetaRecord[]> {
      return deps.outboxRepo.listByStatuses(['DEAD_LETTER']);
    },

    subscribe(listener: (snapshot: SyncStatusSnapshot) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setEnvironment(env: {
      isConfigured: boolean;
      isAuthenticated: boolean;
      isOnline: boolean;
    }): void {
      overrideEnv = env;
    },

    async retryDeadLetterItem(outboxId: string): Promise<SyncStatusSnapshot> {
      const record = await deps.outboxRepo.getById(outboxId);
      if (!record || record.status !== 'DEAD_LETTER') {
        return emitSnapshot();
      }

      assertSafeOutboxPayload(record.entityStore, record.payload);

      await deps.outboxRepo.put({
        ...record,
        status: 'PENDING',
        attemptCount: 0,
        nextRetryAt: null,
        inFlightSince: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAt: now(),
      });

      const remainingDeadLetters = await deps.outboxRepo.listByStatuses(['DEAD_LETTER']);
      if (remainingDeadLetters.length === 0 && lastErrorCode !== 'SYNC_AUTH_REQUIRED') {
        lastErrorCode = null;
        lastErrorMessage = null;
      }

      return emitSnapshot();
    },

    async discardDeadLetterItem(outboxId: string): Promise<SyncStatusSnapshot> {
      await deps.outboxRepo.deleteIds([outboxId]);
      const remainingDeadLetters = await deps.outboxRepo.listByStatuses(['DEAD_LETTER']);
      if (remainingDeadLetters.length === 0 && lastErrorCode !== 'SYNC_AUTH_REQUIRED') {
        lastErrorCode = null;
        lastErrorMessage = null;
      }
      return emitSnapshot();
    },

    async resumeAfterReauth(): Promise<SyncStatusSnapshot> {
      authPaused = false;
      if (lastErrorCode === 'SYNC_AUTH_REQUIRED') {
        lastErrorCode = null;
        lastErrorMessage = null;
      }
      return emitSnapshot();
    },

    async syncNow(): Promise<SyncCycleResult> {
      if (isSyncing) {
        return makeSkippedResult('ALREADY_SYNCING', await buildSnapshot());
      }

      const auth = readAuthState();
      if (!auth.isConfigured || deps.transport.mode === 'LOCAL_NOOP') {
        return makeSkippedResult('LOCAL_ONLY', await buildSnapshot());
      }
      if (!auth.isAuthenticated) {
        return makeSkippedResult('NOT_AUTHENTICATED', await buildSnapshot());
      }
      if (!isOnline()) {
        return makeSkippedResult('OFFLINE', await buildSnapshot());
      }
      if (authPaused) {
        return makeSkippedResult('AUTH_PAUSED', await buildSnapshot());
      }

      isSyncing = true;
      await emitSnapshot();

      let pushedCount = 0;
      let syncedCount = 0;
      let retryableCount = 0;
      let deadLetterCount = 0;
      let cycleConflictCopyCount = 0;
      let removedSuspendedCount = 0;
      let authExpired = false;
      let mutated = false;

      try {
        const lockResult = await deps.lock.withExclusiveLock('isp-learn-outbox-sync', async () => {
          const cycleNow = now();
          await deps.outboxRepo.recoverStaleInFlight(cycleNow);

          const initialRecords = await deps.outboxRepo.listAll();
          const coalesced = coalescePendingOutboxRecords(initialRecords);
          if (coalesced.supersededIds.length > 0) {
            const updatedPending = coalesced.kept.filter((r) => r.status === 'PENDING');
            await deps.outboxRepo.bulkPut(updatedPending);
            await deps.outboxRepo.deleteIds(coalesced.supersededIds);
          }

          const currentRecords = await deps.outboxRepo.listAll();
          const eligible: SyncOutboxMetaRecord[] = [];
          const deadLetterViolations: SyncOutboxMetaRecord[] = [];

          for (const record of currentRecords) {
            const isDue =
              record.status === 'PENDING' ||
              (record.status === 'FAILED_RETRYABLE' &&
                (record.nextRetryAt === null || record.nextRetryAt <= cycleNow));
            if (!isDue) {
              continue;
            }

            try {
              assertSafeOutboxPayload(record.entityStore, record.payload);
              eligible.push(record);
            } catch (error: unknown) {
              const errCode = error instanceof Error && 'code' in error ? String(error.code) : 'VALIDATION_ERROR';
              const errMessage =
                error instanceof Error ? error.message : 'Payload Outbox bloqué par validation locale.';
              deadLetterViolations.push({
                ...record,
                status: 'DEAD_LETTER',
                inFlightSince: null,
                nextRetryAt: null,
                lastErrorCode: errCode,
                lastErrorMessage: errMessage,
                updatedAt: cycleNow,
              });
              deadLetterCount += 1;
              lastErrorCode = errCode;
              lastErrorMessage = errMessage;
            }
          }

          if (deadLetterViolations.length > 0) {
            await deps.outboxRepo.bulkPut(deadLetterViolations);
          }

          const deviceId = await deps.syncStateRepo.getOrCreateDeviceId(cycleNow);
          const remaining = [...eligible];
          let abortCycle = false;

          while (remaining.length > 0 && !abortCycle) {
            const batch = selectBoundedOutboxBatch(remaining);
            const batchIds = new Set(batch.map((item) => item.id));
            for (let i = remaining.length - 1; i >= 0; i -= 1) {
              if (batchIds.has(remaining[i].id)) {
                remaining.splice(i, 1);
              }
            }

            const batchTimestamp = now();
            const inFlightBatch = batch.map((item) => ({
              ...item,
              status: 'IN_FLIGHT' as const,
              inFlightSince: batchTimestamp,
              updatedAt: batchTimestamp,
            }));
            await deps.outboxRepo.bulkPut(inFlightBatch);

            const pushResponse = await deps.transport.pushBatch({
              deviceId,
              items: inFlightBatch,
            });
            pushedCount += inFlightBatch.length;

            const responseTimestamp = now();

            if (pushResponse.kind === 'AUTH_EXPIRED') {
              const pausedItems = inFlightBatch.map((item) => ({
                ...item,
                status: 'PENDING' as const,
                inFlightSince: null,
                updatedAt: responseTimestamp,
              }));
              await deps.outboxRepo.bulkPut(pausedItems);
              authPaused = true;
              authExpired = true;
              lastErrorCode = 'SYNC_AUTH_REQUIRED';
              lastErrorMessage =
                pushResponse.message ??
                'Session expirée (401) : reconnexion requise. Vos données locales restent intactes.';
              abortCycle = true;
              break;
            }

            if (pushResponse.kind === 'RETRYABLE_ERROR') {
              const retryItems = inFlightBatch.map((item) => {
                const nextAttempt = item.attemptCount + 1;
                const delayMs = computeRetryDelayMs(
                  nextAttempt,
                  random(),
                  pushResponse.retryAfterSeconds,
                );
                return {
                  ...item,
                  status: 'FAILED_RETRYABLE' as const,
                  attemptCount: nextAttempt,
                  nextRetryAt: addMilliseconds(responseTimestamp, delayMs),
                  inFlightSince: null,
                  lastErrorCode: pushResponse.code,
                  lastErrorMessage: pushResponse.message,
                  updatedAt: responseTimestamp,
                };
              });
              await deps.outboxRepo.bulkPut(retryItems);
              retryableCount += retryItems.length;
              lastErrorCode = pushResponse.code;
              lastErrorMessage = pushResponse.message;
              abortCycle = true;
              break;
            }

            if (pushResponse.kind === 'PERMANENT_ERROR') {
              const deadItems = inFlightBatch.map((item) => ({
                ...item,
                status: 'DEAD_LETTER' as const,
                attemptCount: item.attemptCount + 1,
                nextRetryAt: null,
                inFlightSince: null,
                lastErrorCode: pushResponse.code,
                lastErrorMessage: pushResponse.message,
                updatedAt: responseTimestamp,
              }));
              await deps.outboxRepo.bulkPut(deadItems);
              deadLetterCount += deadItems.length;
              lastErrorCode = pushResponse.code;
              lastErrorMessage = pushResponse.message;
              abortCycle = true;
              break;
            }

            // pushResponse.kind === 'OK'
            lastErrorCode = null;
            lastErrorMessage = null;

            const resultByOutboxId = new Map(
              pushResponse.results.map((result) => [result.outboxId, result]),
            );
            const updatedItems: SyncOutboxMetaRecord[] = [];

            for (const item of inFlightBatch) {
              const itemResult = resultByOutboxId.get(item.id);
              if (!itemResult) {
                updatedItems.push({
                  ...item,
                  status: 'PENDING',
                  inFlightSince: null,
                  updatedAt: responseTimestamp,
                });
                continue;
              }

              if (itemResult.status === 'APPLIED' || itemResult.status === 'ALREADY_APPLIED') {
                const nextRev = itemResult.serverRevision ?? item.baseRevision;
                if (itemResult.serverRevision && isSyncablePushStore(item.entityStore)) {
                  await deps.syncStateRepo.updateEntityServerRevision(
                    item.entityStore,
                    item.entityId,
                    itemResult.serverRevision,
                  );
                }
                updatedItems.push({
                  ...item,
                  status: 'SYNCED',
                  baseRevision: nextRev,
                  inFlightSince: null,
                  nextRetryAt: null,
                  lastErrorCode: null,
                  lastErrorMessage: null,
                  updatedAt: responseTimestamp,
                });
                syncedCount += 1;
                continue;
              }

              if (itemResult.status === 'CONFLICT') {
                if (
                  item.entityStore === 'favorites_and_plans' &&
                  isPersonalNoteCandidate(item.payload) &&
                  isPersonalNoteCandidate(itemResult.remoteRecord)
                ) {
                  const conflictCopy = createNoteConflictCopy(
                    item.payload,
                    responseTimestamp,
                    createId(),
                  );
                  await deps.syncStateRepo.applyNoteConflictResolution({
                    remoteNote: itemResult.remoteRecord,
                    conflictCopy,
                  });
                  updatedItems.push({
                    ...item,
                    status: 'SYNCED',
                    baseRevision: itemResult.serverRevision ?? itemResult.remoteRecord.serverRevision ?? item.baseRevision,
                    inFlightSince: null,
                    nextRetryAt: null,
                    lastErrorCode: null,
                    lastErrorMessage: null,
                    updatedAt: responseTimestamp,
                  });
                  cycleConflictCopyCount += 1;
                  totalConflictCopies += 1;
                  syncedCount += 1;
                  mutated = true;
                } else {
                  const errCode = itemResult.errorCode ?? 'SYNC_CONFLICT';
                  const errMessage =
                    itemResult.errorMessage ??
                    'Conflit de révision détecté lors de la synchronisation.';
                  updatedItems.push({
                    ...item,
                    status: 'DEAD_LETTER',
                    attemptCount: item.attemptCount + 1,
                    nextRetryAt: null,
                    inFlightSince: null,
                    lastErrorCode: errCode,
                    lastErrorMessage: errMessage,
                    updatedAt: responseTimestamp,
                  });
                  deadLetterCount += 1;
                  lastErrorCode = errCode;
                  lastErrorMessage = errMessage;
                }
                continue;
              }

              if (itemResult.status === 'REJECTED_RETRYABLE') {
                const nextAttempt = item.attemptCount + 1;
                const delayMs = computeRetryDelayMs(nextAttempt, random());
                const errCode = itemResult.errorCode ?? 'SYNC_TRANSPORT_ERROR';
                const errMessage =
                  itemResult.errorMessage ?? 'Échec transitoire de l’élément Outbox.';
                updatedItems.push({
                  ...item,
                  status: 'FAILED_RETRYABLE',
                  attemptCount: nextAttempt,
                  nextRetryAt: addMilliseconds(responseTimestamp, delayMs),
                  inFlightSince: null,
                  lastErrorCode: errCode,
                  lastErrorMessage: errMessage,
                  updatedAt: responseTimestamp,
                });
                retryableCount += 1;
                lastErrorCode = errCode;
                lastErrorMessage = errMessage;
                continue;
              }

              // REJECTED_PERMANENT
              const errCode = itemResult.errorCode ?? 'VALIDATION_ERROR';
              const errMessage =
                itemResult.errorMessage ?? 'Élément rejeté définitivement par le serveur.';
              updatedItems.push({
                ...item,
                status: 'DEAD_LETTER',
                attemptCount: item.attemptCount + 1,
                nextRetryAt: null,
                inFlightSince: null,
                lastErrorCode: errCode,
                lastErrorMessage: errMessage,
                updatedAt: responseTimestamp,
              });
              deadLetterCount += 1;
              lastErrorCode = errCode;
              lastErrorMessage = errMessage;
            }

            await deps.outboxRepo.bulkPut(updatedItems);
          }

          if (!authExpired && !abortCycle) {
            const cursor = await deps.syncStateRepo.getSyncCursor();
            const pullResponse = await deps.transport.pullDelta(cursor);
            const pullTimestamp = now();

            if (pullResponse.kind === 'AUTH_EXPIRED') {
              authPaused = true;
              authExpired = true;
              lastErrorCode = 'SYNC_AUTH_REQUIRED';
              lastErrorMessage =
                pullResponse.message ??
                'Session expirée (401) : reconnexion requise. Vos données locales restent intactes.';
            } else if (
              pullResponse.kind === 'RETRYABLE_ERROR' ||
              pullResponse.kind === 'PERMANENT_ERROR'
            ) {
              lastErrorCode = pullResponse.code;
              lastErrorMessage = pullResponse.message;
            } else {
              const summary = await deps.syncStateRepo.applyPullDeltaAndRecomputeProjections(
                pullResponse.delta,
                pullTimestamp,
                createId,
              );
              removedSuspendedCount = summary.removedSuspendedCount;
              cycleConflictCopyCount += summary.conflictCopyCount;
              totalConflictCopies += summary.conflictCopyCount;

              if (
                summary.upsertedCatalogCount > 0 ||
                summary.removedSuspendedCount > 0 ||
                summary.mergedUserRecordCount > 0 ||
                summary.conflictCopyCount > 0 ||
                summary.recomputedProjectionsCount > 0
              ) {
                mutated = true;
              }
            }
          }

          await deps.outboxRepo.purgeOldSynced(now());
        });

        if (!lockResult.acquired) {
          isSyncing = false;
          const snapshot = await emitSnapshot();
          return makeSkippedResult('LOCK_BUSY', snapshot);
        }
      } finally {
        isSyncing = false;
      }

      if (mutated) {
        deps.onDataMutated?.();
      }

      const snapshot = await emitSnapshot();
      return {
        executed: true,
        pushedCount,
        syncedCount,
        retryableCount,
        deadLetterCount,
        conflictCopyCount: cycleConflictCopyCount,
        removedSuspendedCount,
        authExpired,
        snapshot,
      };
    },
  };
}
