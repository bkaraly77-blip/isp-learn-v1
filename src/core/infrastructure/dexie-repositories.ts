import type { Table } from 'dexie';
import type {
  AppMetadataRepository,
  BackupSerializer,
  CatalogRepository,
  LearningEventFilter,
  LearningProgressRepository,
  LocalBackupRepository,
  OutboxRepository,
  PersonalWorkspaceRepository,
  SyncStateRepository,
  UserPreferencesRepository,
  WatchCacheRepository,
} from '../application';
import {
  IspLearnError,
  OFFICIAL_STORE_NAMES,
  assertSafeOutboxPayload,
  compareOutboxRecordsCausalOrder,
  isCoalescableStore,
  type AppMetadataRecord,
  type AssessmentAttempt,
  type AssessmentDefinition,
  type CanonicalResource,
  type FavoriteAndPlanEntry,
  type ImportSummary,
  type IsoDateTimeString,
  type LearningEvent,
  type LearningPath,
  type LocalStoreSnapshot,
  type ProgressProjection,
  type ReadingPosition,
  type ResourceContent,
  type StoreName,
  type SyncOutboxMetaRecord,
  type SyncOutboxOperation,
  type SyncablePushStore,
  type TaxonomyKind,
  type TaxonomyNode,
  type UserPreferences,
} from '../domain';
import type { IspLearnDatabase } from './database';
import { DexieOutboxRepository, DexieSyncStateRepository } from './dexie-sync-repositories';
import { DexieWatchCacheRepository } from './dexie-watch-repository';
import { ZodBackupSerializer } from './json-backup-serializer';
import {
  appMetadataRecordSchema,
  assessmentAttemptSchema,
  assessmentDefinitionSchema,
  canonicalResourceSchema,
  favoriteAndPlanEntrySchema,
  learningEventSchema,
  learningPathSchema,
  localStoreSnapshotSchema,
  parseOrThrow,
  progressProjectionSchema,
  readingPositionSchema,
  resourceContentSchema,
  syncOutboxMetaRecordV2Schema,
  taxonomyNodeSchema,
  userPreferencesSchema,
} from './schemas';
import { generateUuidV4 } from './uuid';

export interface OutboxWritePolicy {
  shouldEnqueue: () => boolean;
  now?: () => IsoDateTimeString;
  createId?: () => string;
}

interface OutboxEnqueueInput {
  entityStore: SyncablePushStore;
  entityId: string;
  operation: SyncOutboxOperation;
  payload: Record<string, unknown>;
  baseRevision: string | null;
  nowIso: IsoDateTimeString;
  createId: () => string;
}

async function enqueueOrCoalesceInTransaction(
  outboxTable: Table<SyncOutboxMetaRecord, string>,
  input: OutboxEnqueueInput,
): Promise<void> {
  assertSafeOutboxPayload(input.entityStore, input.payload);

  if (isCoalescableStore(input.entityStore)) {
    const existingForEntity = await outboxTable
      .where('[entityStore+entityId]')
      .equals([input.entityStore, input.entityId])
      .toArray();
    const pending = existingForEntity
      .filter((row) => row.status === 'PENDING')
      .sort(compareOutboxRecordsCausalOrder);

    if (pending.length > 0) {
      const oldest = pending[0];
      const coalesced = parseOrThrow(
        syncOutboxMetaRecordV2Schema,
        {
          ...oldest,
          operation: input.operation,
          payload: input.payload,
          clientTimestamp: input.nowIso,
          updatedAt: input.nowIso,
        },
        'VALIDATION_ERROR',
        'Entrée Outbox coalescée invalide.',
      );
      await outboxTable.put(coalesced);

      if (pending.length > 1) {
        await outboxTable.bulkDelete(pending.slice(1).map((row) => row.id));
      }
      return;
    }
  }

  const record = parseOrThrow(
    syncOutboxMetaRecordV2Schema,
    {
      id: input.createId(),
      idempotencyKey: input.createId(),
      entityStore: input.entityStore,
      entityId: input.entityId,
      operation: input.operation,
      payload: input.payload,
      baseRevision: input.baseRevision,
      clientTimestamp: input.nowIso,
      status: 'PENDING',
      attemptCount: 0,
      nextRetryAt: null,
      inFlightSince: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    },
    'VALIDATION_ERROR',
    'Entrée Outbox Sync invalide.',
  );

  await outboxTable.put(record);
}

function defaultPolicyNow(): IsoDateTimeString {
  return new Date().toISOString();
}

async function wrapStorageRead<T>(operation: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_READ_ERROR',
      `Échec de lecture IndexedDB (${operation}).`,
      { cause: error },
    );
  }
}

async function wrapStorageWrite<T>(operation: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_WRITE_ERROR',
      `Échec d’écriture IndexedDB (${operation}).`,
      { cause: error },
    );
  }
}

export class DexieUserPreferencesRepository implements UserPreferencesRepository {
  private readonly db: IspLearnDatabase;
  private readonly outboxPolicy?: OutboxWritePolicy;

  constructor(db: IspLearnDatabase, outboxPolicy?: OutboxWritePolicy) {
    this.db = db;
    this.outboxPolicy = outboxPolicy;
  }

  async get(): Promise<UserPreferences | null> {
    return wrapStorageRead('user_preferences.get', async () => {
      const record = await this.db.user_preferences.get('default');
      if (!record || record.deletedAt) {
        return null;
      }
      return record;
    });
  }

  async save(preferences: UserPreferences): Promise<void> {
    const validated = parseOrThrow(
      userPreferencesSchema,
      preferences,
      'VALIDATION_ERROR',
      'Préférences utilisateur invalides.',
    );
    assertSafeOutboxPayload('user_preferences', validated as unknown as Record<string, unknown>);

    await wrapStorageWrite('user_preferences.put', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.user_preferences.put(validated);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? validated.updatedAt ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.user_preferences, this.db.sync_outbox_meta],
        async () => {
          const existing = await this.db.user_preferences.get(validated.id);
          const nextRecord: UserPreferences = {
            ...validated,
            deletedAt: validated.deletedAt ?? null,
            serverRevision: validated.serverRevision ?? existing?.serverRevision ?? null,
          };
          await this.db.user_preferences.put(nextRecord);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'user_preferences',
            entityId: nextRecord.id,
            operation: nextRecord.deletedAt
              ? 'DELETE'
              : existing && !existing.deletedAt
                ? 'UPDATE'
                : 'CREATE',
            payload: nextRecord as unknown as Record<string, unknown>,
            baseRevision: existing?.serverRevision ?? null,
            nowIso,
            createId,
          });
        },
      );
    });
  }
}

export class DexieCatalogRepository implements CatalogRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async listTaxonomy(kind?: TaxonomyKind): Promise<TaxonomyNode[]> {
    return wrapStorageRead('taxonomy_catalog.list', async () => {
      const nodes = kind
        ? await this.db.taxonomy_catalog.where('kind').equals(kind).toArray()
        : await this.db.taxonomy_catalog.toArray();
      return nodes.sort((a, b) => a.order - b.order);
    });
  }

  async upsertTaxonomyNodes(nodes: readonly TaxonomyNode[]): Promise<void> {
    const validated = nodes.map((node) =>
      parseOrThrow(taxonomyNodeSchema, node, 'VALIDATION_ERROR', 'Nœud de taxonomie invalide.'),
    );
    await wrapStorageWrite('taxonomy_catalog.bulkPut', async () => {
      await this.db.taxonomy_catalog.bulkPut(validated);
    });
  }

  async listLearningPaths(): Promise<LearningPath[]> {
    return wrapStorageRead('learning_paths.toArray', () => this.db.learning_paths.toArray());
  }

  async getLearningPathById(id: string): Promise<LearningPath | null> {
    return wrapStorageRead('learning_paths.get', async () => {
      const found = await this.db.learning_paths.get(id);
      return found ?? null;
    });
  }

  async saveLearningPath(path: LearningPath): Promise<void> {
    const validated = parseOrThrow(
      learningPathSchema,
      path,
      'VALIDATION_ERROR',
      'Parcours de formation invalide.',
    );
    await wrapStorageWrite('learning_paths.put', async () => {
      await this.db.learning_paths.put(validated);
    });
  }

  async listResources(): Promise<CanonicalResource[]> {
    return wrapStorageRead('resources_catalog.toArray', () =>
      this.db.resources_catalog.toArray(),
    );
  }

  async getResourceById(id: string): Promise<CanonicalResource | null> {
    return wrapStorageRead('resources_catalog.get', async () => {
      const found = await this.db.resources_catalog.get(id);
      return found ?? null;
    });
  }

  async saveResource(resource: CanonicalResource): Promise<void> {
    const validated = parseOrThrow(
      canonicalResourceSchema,
      resource,
      'VALIDATION_ERROR',
      'Ressource canonique invalide.',
    );
    await wrapStorageWrite('resources_catalog.put', async () => {
      await this.db.resources_catalog.put(validated);
    });
  }

  async getResourceContent(resourceId: string): Promise<ResourceContent | null> {
    return wrapStorageRead('resource_contents.get', async () => {
      const found = await this.db.resource_contents.get(resourceId);
      return found ?? null;
    });
  }

  async listResourceContents(): Promise<ResourceContent[]> {
    return wrapStorageRead('resource_contents.toArray', () =>
      this.db.resource_contents.toArray(),
    );
  }

  async saveResourceContent(content: ResourceContent): Promise<void> {
    const validated = parseOrThrow(
      resourceContentSchema,
      content,
      'VALIDATION_ERROR',
      'Contenu de ressource invalide.',
    );
    await wrapStorageWrite('resource_contents.put', async () => {
      await this.db.resource_contents.put(validated);
    });
  }

  async listAssessments(): Promise<AssessmentDefinition[]> {
    return wrapStorageRead('assessments_catalog.toArray', () =>
      this.db.assessments_catalog.toArray(),
    );
  }

  async getAssessmentById(id: string): Promise<AssessmentDefinition | null> {
    return wrapStorageRead('assessments_catalog.get', async () => {
      const found = await this.db.assessments_catalog.get(id);
      return found ?? null;
    });
  }

  async saveAssessment(assessment: AssessmentDefinition): Promise<void> {
    const validated = parseOrThrow(
      assessmentDefinitionSchema,
      assessment,
      'VALIDATION_ERROR',
      'Évaluation invalide.',
    );
    await wrapStorageWrite('assessments_catalog.put', async () => {
      await this.db.assessments_catalog.put(validated);
    });
  }
}

export class DexieLearningProgressRepository implements LearningProgressRepository {
  private readonly db: IspLearnDatabase;
  private readonly outboxPolicy?: OutboxWritePolicy;

  constructor(db: IspLearnDatabase, outboxPolicy?: OutboxWritePolicy) {
    this.db = db;
    this.outboxPolicy = outboxPolicy;
  }

  async getReadingPosition(resourceId: string): Promise<ReadingPosition | null> {
    return wrapStorageRead('reading_positions.get', async () => {
      const found = await this.db.reading_positions.get(resourceId);
      if (!found || found.deletedAt) {
        return null;
      }
      return found;
    });
  }

  async listReadingPositions(): Promise<ReadingPosition[]> {
    return wrapStorageRead('reading_positions.list', async () => {
      const rows = await this.db.reading_positions.toArray();
      return rows
        .filter((row) => !row.deletedAt)
        .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
    });
  }

  async saveReadingPosition(position: ReadingPosition): Promise<void> {
    const validated = parseOrThrow(
      readingPositionSchema,
      position,
      'VALIDATION_ERROR',
      'Position de lecture invalide.',
    );
    assertSafeOutboxPayload('reading_positions', validated as unknown as Record<string, unknown>);

    await wrapStorageWrite('reading_positions.put', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.reading_positions.put(validated);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? validated.lastOpenedAt ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.reading_positions, this.db.sync_outbox_meta],
        async () => {
          const existing = await this.db.reading_positions.get(validated.resourceId);
          const nextRecord: ReadingPosition = {
            ...validated,
            deletedAt: validated.deletedAt ?? null,
            serverRevision: validated.serverRevision ?? existing?.serverRevision ?? null,
          };
          await this.db.reading_positions.put(nextRecord);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'reading_positions',
            entityId: nextRecord.resourceId,
            operation: nextRecord.deletedAt
              ? 'DELETE'
              : existing && !existing.deletedAt
                ? 'UPDATE'
                : 'CREATE',
            payload: nextRecord as unknown as Record<string, unknown>,
            baseRevision: existing?.serverRevision ?? null,
            nowIso,
            createId,
          });
        },
      );
    });
  }

  async appendLearningEvent(event: LearningEvent): Promise<void> {
    const validated = parseOrThrow(
      learningEventSchema,
      event,
      'VALIDATION_ERROR',
      'Événement d’apprentissage invalide.',
    );
    assertSafeOutboxPayload('learning_events', validated as unknown as Record<string, unknown>);

    await wrapStorageWrite('learning_events.put', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.learning_events.put(validated);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? validated.occurredAt ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.learning_events, this.db.sync_outbox_meta],
        async () => {
          await this.db.learning_events.put(validated);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'learning_events',
            entityId: validated.id,
            operation: 'CREATE',
            payload: validated as unknown as Record<string, unknown>,
            baseRevision: null,
            nowIso,
            createId,
          });
        },
      );
    });
  }

  async listLearningEvents(filter?: LearningEventFilter): Promise<LearningEvent[]> {
    return wrapStorageRead('learning_events.list', async () => {
      let rows: LearningEvent[];
      if (filter?.resourceId) {
        rows = await this.db.learning_events
          .where('resourceId')
          .equals(filter.resourceId)
          .toArray();
        if (filter.learningPathId) {
          rows = rows.filter((row) => row.learningPathId === filter.learningPathId);
        }
      } else if (filter?.learningPathId) {
        rows = await this.db.learning_events
          .where('learningPathId')
          .equals(filter.learningPathId)
          .toArray();
      } else {
        rows = await this.db.learning_events.toArray();
      }
      return rows.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    });
  }

  async getProgressProjection(id: string): Promise<ProgressProjection | null> {
    return wrapStorageRead('progress_projections.get', async () => {
      const found = await this.db.progress_projections.get(id);
      return found ?? null;
    });
  }

  async listProgressProjections(): Promise<ProgressProjection[]> {
    return wrapStorageRead('progress_projections.toArray', () =>
      this.db.progress_projections.toArray(),
    );
  }

  async saveProgressProjection(projection: ProgressProjection): Promise<void> {
    const validated = parseOrThrow(
      progressProjectionSchema,
      projection,
      'VALIDATION_ERROR',
      'Projection de progression invalide.',
    );
    await wrapStorageWrite('progress_projections.put', async () => {
      await this.db.progress_projections.put(validated);
    });
  }

  async saveAssessmentAttempt(attempt: AssessmentAttempt): Promise<void> {
    const validated = parseOrThrow(
      assessmentAttemptSchema,
      attempt,
      'VALIDATION_ERROR',
      'Tentative d’évaluation invalide.',
    );
    assertSafeOutboxPayload('assessment_attempts', validated as unknown as Record<string, unknown>);

    await wrapStorageWrite('assessment_attempts.put', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.assessment_attempts.put(validated);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? validated.completedAt ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.assessment_attempts, this.db.sync_outbox_meta],
        async () => {
          await this.db.assessment_attempts.put(validated);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'assessment_attempts',
            entityId: validated.id,
            operation: 'CREATE',
            payload: validated as unknown as Record<string, unknown>,
            baseRevision: null,
            nowIso,
            createId,
          });
        },
      );
    });
  }

  async listAssessmentAttempts(assessmentId?: string): Promise<AssessmentAttempt[]> {
    return wrapStorageRead('assessment_attempts.list', async () => {
      const rows = assessmentId
        ? await this.db.assessment_attempts
            .where('assessmentId')
            .equals(assessmentId)
            .toArray()
        : await this.db.assessment_attempts.toArray();
      return rows.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
    });
  }
}

export class DexiePersonalWorkspaceRepository implements PersonalWorkspaceRepository {
  private readonly db: IspLearnDatabase;
  private readonly outboxPolicy?: OutboxWritePolicy;

  constructor(db: IspLearnDatabase, outboxPolicy?: OutboxWritePolicy) {
    this.db = db;
    this.outboxPolicy = outboxPolicy;
  }

  async listEntries(
    entryType?: FavoriteAndPlanEntry['entryType'],
  ): Promise<FavoriteAndPlanEntry[]> {
    return wrapStorageRead('favorites_and_plans.list', async () => {
      const entries = entryType
        ? await this.db.favorites_and_plans.where('entryType').equals(entryType).toArray()
        : await this.db.favorites_and_plans.toArray();
      return entries
        .filter((entry) => !entry.deletedAt)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    });
  }

  async getEntryById(id: string): Promise<FavoriteAndPlanEntry | null> {
    return wrapStorageRead('favorites_and_plans.get', async () => {
      const found = await this.db.favorites_and_plans.get(id);
      if (!found || found.deletedAt) {
        return null;
      }
      return found;
    });
  }

  async saveEntry(entry: FavoriteAndPlanEntry): Promise<void> {
    const validated = parseOrThrow(
      favoriteAndPlanEntrySchema,
      entry,
      'VALIDATION_ERROR',
      'Entrée favori/note/programme invalide.',
    );
    assertSafeOutboxPayload('favorites_and_plans', validated as unknown as Record<string, unknown>);

    await wrapStorageWrite('favorites_and_plans.put', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.favorites_and_plans.put(validated);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? validated.updatedAt ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.favorites_and_plans, this.db.sync_outbox_meta],
        async () => {
          const existing = await this.db.favorites_and_plans.get(validated.id);
          const nextRecord: FavoriteAndPlanEntry = {
            ...validated,
            deletedAt: null,
            serverRevision: validated.serverRevision ?? existing?.serverRevision ?? null,
          };
          await this.db.favorites_and_plans.put(nextRecord);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'favorites_and_plans',
            entityId: nextRecord.id,
            operation: existing && !existing.deletedAt ? 'UPDATE' : 'CREATE',
            payload: nextRecord as unknown as Record<string, unknown>,
            baseRevision: existing?.serverRevision ?? null,
            nowIso,
            createId,
          });
        },
      );
    });
  }

  async deleteEntry(id: string): Promise<void> {
    await wrapStorageWrite('favorites_and_plans.delete', async () => {
      if (!this.outboxPolicy?.shouldEnqueue()) {
        await this.db.favorites_and_plans.delete(id);
        return;
      }

      const nowIso = this.outboxPolicy.now?.() ?? defaultPolicyNow();
      const createId = this.outboxPolicy.createId ?? generateUuidV4;

      await this.db.transaction(
        'rw',
        [this.db.favorites_and_plans, this.db.sync_outbox_meta],
        async () => {
          const existing = await this.db.favorites_and_plans.get(id);
          if (!existing || existing.deletedAt) {
            return;
          }
          const tombstoned = parseOrThrow(
            favoriteAndPlanEntrySchema,
            {
              ...existing,
              deletedAt: nowIso,
              updatedAt: nowIso,
            },
            'VALIDATION_ERROR',
            'Tombstone invalide lors de la suppression.',
          );
          assertSafeOutboxPayload(
            'favorites_and_plans',
            tombstoned as unknown as Record<string, unknown>,
          );
          await this.db.favorites_and_plans.put(tombstoned);
          await enqueueOrCoalesceInTransaction(this.db.sync_outbox_meta, {
            entityStore: 'favorites_and_plans',
            entityId: id,
            operation: 'DELETE',
            payload: tombstoned as unknown as Record<string, unknown>,
            baseRevision: existing.serverRevision ?? null,
            nowIso,
            createId,
          });
        },
      );
    });
  }
}

export class DexieLocalBackupRepository implements LocalBackupRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async exportSnapshot(): Promise<LocalStoreSnapshot> {
    return wrapStorageRead('exportSnapshot', async () => {
      return this.db.transaction('r', this.db.tables, async () => {
        const [
          app_metadata,
          user_preferences,
          taxonomy_catalog,
          learning_paths,
          resources_catalog,
          resource_contents,
          assessments_catalog,
          reading_positions,
          learning_events,
          progress_projections,
          assessment_attempts,
          favorites_and_plans,
          watch_items_cache,
          sync_outbox_meta,
        ] = await Promise.all([
          this.db.app_metadata.toArray(),
          this.db.user_preferences.toArray(),
          this.db.taxonomy_catalog.toArray(),
          this.db.learning_paths.toArray(),
          this.db.resources_catalog.toArray(),
          this.db.resource_contents.toArray(),
          this.db.assessments_catalog.toArray(),
          this.db.reading_positions.toArray(),
          this.db.learning_events.toArray(),
          this.db.progress_projections.toArray(),
          this.db.assessment_attempts.toArray(),
          this.db.favorites_and_plans.toArray(),
          this.db.watch_items_cache.toArray(),
          this.db.sync_outbox_meta.toArray(),
        ]);

        return {
          app_metadata,
          user_preferences,
          taxonomy_catalog,
          learning_paths,
          resources_catalog,
          resource_contents,
          assessments_catalog,
          reading_positions,
          learning_events,
          progress_projections,
          assessment_attempts,
          favorites_and_plans,
          watch_items_cache,
          sync_outbox_meta,
        };
      });
    });
  }

  async importSnapshot(
    data: LocalStoreSnapshot,
    mode: 'REPLACE' | 'MERGE',
  ): Promise<ImportSummary> {
    const validated = parseOrThrow(
      localStoreSnapshotSchema,
      data,
      'IMPORT_VALIDATION_ERROR',
      'Les données d’importation ne respectent pas le schéma des 14 tables.',
    );

    const countsByStore = {} as Record<StoreName, number>;
    let totalRecordsImported = 0;

    await wrapStorageWrite('importSnapshot', async () => {
      await this.db.transaction('rw', this.db.tables, async () => {
        if (mode === 'REPLACE') {
          await Promise.all(this.db.tables.map((table) => table.clear()));
        }

        for (const storeName of OFFICIAL_STORE_NAMES) {
          const rows = validated[storeName];
          countsByStore[storeName] = rows.length;
          totalRecordsImported += rows.length;
          if (rows.length > 0) {
            await this.db.table(storeName).bulkPut(rows);
          }
        }
      });
    });

    return {
      mode,
      countsByStore,
      totalRecordsImported,
    };
  }

  async clearAllData(): Promise<void> {
    await wrapStorageWrite('clearAllData', async () => {
      await this.db.transaction('rw', this.db.tables, async () => {
        await Promise.all(this.db.tables.map((table) => table.clear()));
      });
    });
  }
}

export class DexieAppMetadataRepository implements AppMetadataRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async get(key: string): Promise<AppMetadataRecord | null> {
    return wrapStorageRead('app_metadata.get', async () => {
      const found = await this.db.app_metadata.get(key);
      return found ?? null;
    });
  }

  async set(record: AppMetadataRecord): Promise<void> {
    const validated = parseOrThrow(
      appMetadataRecordSchema,
      record,
      'VALIDATION_ERROR',
      'Métadonnée applicative invalide.',
    );
    await wrapStorageWrite('app_metadata.put', async () => {
      await this.db.app_metadata.put(validated);
    });
  }
}

export interface InfrastructureRepositories {
  appMetadata: AppMetadataRepository;
  preferences: UserPreferencesRepository;
  catalog: CatalogRepository;
  progress: LearningProgressRepository;
  personalWorkspace: PersonalWorkspaceRepository;
  backup: LocalBackupRepository;
  serializer: BackupSerializer;
  outbox: OutboxRepository;
  syncState: SyncStateRepository;
  watchCache: WatchCacheRepository;
}

export interface CreateDexieRepositoriesOptions {
  outboxPolicy?: OutboxWritePolicy;
}

export function createDexieRepositories(
  db: IspLearnDatabase,
  options: CreateDexieRepositoriesOptions = {},
): InfrastructureRepositories {
  return {
    appMetadata: new DexieAppMetadataRepository(db),
    preferences: new DexieUserPreferencesRepository(db, options.outboxPolicy),
    catalog: new DexieCatalogRepository(db),
    progress: new DexieLearningProgressRepository(db, options.outboxPolicy),
    personalWorkspace: new DexiePersonalWorkspaceRepository(db, options.outboxPolicy),
    backup: new DexieLocalBackupRepository(db),
    serializer: new ZodBackupSerializer(),
    outbox: new DexieOutboxRepository(db),
    syncState: new DexieSyncStateRepository(db),
    watchCache: new DexieWatchCacheRepository(db),
  };
}
