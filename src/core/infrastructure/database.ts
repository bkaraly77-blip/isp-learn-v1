import Dexie, { type Table } from 'dexie';
import type {
  AppMetadataRecord,
  AssessmentAttempt,
  AssessmentDefinition,
  CanonicalResource,
  FavoriteAndPlanEntry,
  LearningEvent,
  LearningPath,
  ProgressProjection,
  ReadingPosition,
  ResourceContent,
  StoreName,
  SyncOutboxMetaRecord,
  TaxonomyNode,
  UserPreferences,
  WatchItemCache,
} from '../domain';

export const ISP_LEARN_DB_NAME = 'isp-learn-local-db';
export const ISP_LEARN_DB_SCHEMA_VERSION = 1;

export const INDEXEDDB_STORE_DEFINITIONS: Record<StoreName, string> = {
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
    this.version(ISP_LEARN_DB_SCHEMA_VERSION).stores(INDEXEDDB_STORE_DEFINITIONS);
  }
}

let defaultDbInstance: IspLearnDatabase | null = null;

export function getDefaultIspLearnDatabase(): IspLearnDatabase {
  if (!defaultDbInstance) {
    defaultDbInstance = new IspLearnDatabase(ISP_LEARN_DB_NAME);
  }
  return defaultDbInstance;
}
