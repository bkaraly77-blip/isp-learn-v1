import Dexie, { type Table } from 'dexie';
import type {
  AppMetadataRecord,
  AssessmentAttempt,
  AssessmentDefinition,
  CanonicalResource,
  FavoriteAndPlanEntry,
  LearningEvent,
  LearningPath,
  LegacySyncOutboxStatusV1,
  ProgressProjection,
  ReadingPosition,
  ResourceContent,
  StoreName,
  SyncOutboxMetaRecord,
  SyncOutboxStatus,
  TaxonomyNode,
  UserPreferences,
  WatchItemCache,
} from '../domain';
import { generateUuidV4 } from './uuid';

export const ISP_LEARN_DB_NAME = 'isp-learn-local-db';
export const ISP_LEARN_DB_SCHEMA_VERSION = 2;

export const INDEXEDDB_STORE_DEFINITIONS_V1: Record<StoreName, string> = {
  app_metadata: 'key',
  user_preferences: 'id',
  taxonomy_catalog: 'id, kind, code, parentId, order',
  learning_paths: 'id, &slug, status, *domainIds, *competencyIds, updatedAt',
  resources_catalog: 'id, &slug, kind, status, *domainIds, *competencyIds, updatedAt',
  resource_contents: 'resourceId, locale, version',
  assessments_catalog: 'id, resourceId, learningPathId, format, status',
  reading_positions: 'resourceId, lastOpenedAt',
  learning_events: 'id, resourceId, learningPathId, type, occurredAt',
  progress_projections: 'id, scope, targetId, status, recomputedAt',
  assessment_attempts: 'id, assessmentId, resourceId, learningPathId, completedAt',
  favorites_and_plans: 'id, entryType, resourceId, learningPathId, weekIso, status, updatedAt',
  watch_items_cache: 'id, status, publishedAt, *domainIds, cachedAt',
  sync_outbox_meta: 'id, entityStore, entityId, status, createdAt',
};

export const INDEXEDDB_STORE_DEFINITIONS_V2: Record<StoreName, string> = {
  ...INDEXEDDB_STORE_DEFINITIONS_V1,
  reading_positions: 'resourceId, lastOpenedAt, deletedAt',
  favorites_and_plans:
    'id, entryType, resourceId, learningPathId, weekIso, status, updatedAt, deletedAt',
  sync_outbox_meta:
    'id, &idempotencyKey, [status+nextRetryAt], [entityStore+entityId], createdAt',
};

export const INDEXEDDB_STORE_DEFINITIONS: Record<StoreName, string> =
  INDEXEDDB_STORE_DEFINITIONS_V2;

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mapLegacyOutboxStatusToV2(status: string): SyncOutboxStatus {
  const legacyStatus = status as LegacySyncOutboxStatusV1 | SyncOutboxStatus;
  switch (legacyStatus) {
    case 'FAILED':
      return 'FAILED_RETRYABLE';
    case 'DISABLED_IN_J1':
    case 'PENDING':
    case 'IN_FLIGHT':
    case 'SYNCED':
    case 'FAILED_RETRYABLE':
    case 'DEAD_LETTER':
      return legacyStatus;
    default:
      return 'PENDING';
  }
}

/**
 * Local IndexedDB database configured with the 14 official ISP-Learn stores.
 * Starts completely empty with zero fictitious demo records (D-22 / D-23).
 */
export class IspLearnDatabase extends Dexie {
  declare app_metadata: Table<AppMetadataRecord, string>;
  declare user_preferences: Table<UserPreferences, string>;
  declare taxonomy_catalog: Table<TaxonomyNode, string>;
  declare learning_paths: Table<LearningPath, string>;
  declare resources_catalog: Table<CanonicalResource, string>;
  declare resource_contents: Table<ResourceContent, string>;
  declare assessments_catalog: Table<AssessmentDefinition, string>;
  declare reading_positions: Table<ReadingPosition, string>;
  declare learning_events: Table<LearningEvent, string>;
  declare progress_projections: Table<ProgressProjection, string>;
  declare assessment_attempts: Table<AssessmentAttempt, string>;
  declare favorites_and_plans: Table<FavoriteAndPlanEntry, string>;
  declare watch_items_cache: Table<WatchItemCache, string>;
  declare sync_outbox_meta: Table<SyncOutboxMetaRecord, string>;

  constructor(name: string = ISP_LEARN_DB_NAME) {
    super(name);
    this.version(1).stores(INDEXEDDB_STORE_DEFINITIONS_V1);
    this.version(ISP_LEARN_DB_SCHEMA_VERSION)
      .stores(INDEXEDDB_STORE_DEFINITIONS_V2)
      .upgrade(async (tx) => {
        const outboxTable = tx.table<Record<string, unknown>, string>('sync_outbox_meta');
        await outboxTable.toCollection().modify((record) => {
          const createdAt =
            typeof record.createdAt === 'string' && record.createdAt.length > 0
              ? record.createdAt
              : new Date().toISOString();
          const existingKey =
            typeof record.idempotencyKey === 'string' && UUID_V4_PATTERN.test(record.idempotencyKey)
              ? record.idempotencyKey
              : generateUuidV4();

          record.idempotencyKey = existingKey;
          if (record.payload === undefined || record.payload === null || typeof record.payload !== 'object') {
            record.payload = {};
          }
          if (record.baseRevision === undefined) {
            record.baseRevision = null;
          }
          if (typeof record.clientTimestamp !== 'string' || record.clientTimestamp.length === 0) {
            record.clientTimestamp = createdAt;
          }
          record.status = mapLegacyOutboxStatusToV2(
            typeof record.status === 'string' ? record.status : 'PENDING',
          );
          if (typeof record.attemptCount !== 'number' || !Number.isInteger(record.attemptCount)) {
            record.attemptCount = 0;
          }
          if (record.nextRetryAt === undefined) {
            record.nextRetryAt = null;
          }
          if (record.inFlightSince === undefined) {
            record.inFlightSince = null;
          }
          if (record.lastErrorCode === undefined) {
            record.lastErrorCode = null;
          }
          if (record.lastErrorMessage === undefined) {
            record.lastErrorMessage = null;
          }
          if (typeof record.updatedAt !== 'string' || record.updatedAt.length === 0) {
            record.updatedAt = createdAt;
          }
        });
      });
  }
}

let defaultDbInstance: IspLearnDatabase | null = null;

export function getDefaultIspLearnDatabase(): IspLearnDatabase {
  if (!defaultDbInstance) {
    defaultDbInstance = new IspLearnDatabase(ISP_LEARN_DB_NAME);
  }
  return defaultDbInstance;
}
