import type {
  AppMetadataRepository,
  BackupSerializer,
  CatalogRepository,
  LearningEventFilter,
  LearningProgressRepository,
  LocalBackupRepository,
  PersonalWorkspaceRepository,
  UserPreferencesRepository,
} from '../application';
import {
  IspLearnError,
  OFFICIAL_STORE_NAMES,
  type AppMetadataRecord,
  type AssessmentAttempt,
  type AssessmentDefinition,
  type CanonicalResource,
  type FavoriteAndPlanEntry,
  type ImportSummary,
  type LearningEvent,
  type LearningPath,
  type LocalStoreSnapshot,
  type ProgressProjection,
  type ReadingPosition,
  type ResourceContent,
  type StoreName,
  type TaxonomyKind,
  type TaxonomyNode,
  type UserPreferences,
} from '../domain';
import type { IspLearnDatabase } from './database';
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
  taxonomyNodeSchema,
  userPreferencesSchema,
} from './schemas';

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

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async get(): Promise<UserPreferences | null> {
    return wrapStorageRead('user_preferences.get', async () => {
      const record = await this.db.user_preferences.get('default');
      return record ?? null;
    });
  }

  async save(preferences: UserPreferences): Promise<void> {
    const validated = parseOrThrow(
      userPreferencesSchema,
      preferences,
      'VALIDATION_ERROR',
      'Préférences utilisateur invalides.',
    );
    await wrapStorageWrite('user_preferences.put', async () => {
      await this.db.user_preferences.put(validated);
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

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async getReadingPosition(resourceId: string): Promise<ReadingPosition | null> {
    return wrapStorageRead('reading_positions.get', async () => {
      const found = await this.db.reading_positions.get(resourceId);
      return found ?? null;
    });
  }

  async listReadingPositions(): Promise<ReadingPosition[]> {
    return wrapStorageRead('reading_positions.list', async () => {
      const rows = await this.db.reading_positions.toArray();
      return rows.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
    });
  }

  async saveReadingPosition(position: ReadingPosition): Promise<void> {
    const validated = parseOrThrow(
      readingPositionSchema,
      position,
      'VALIDATION_ERROR',
      'Position de lecture invalide.',
    );
    await wrapStorageWrite('reading_positions.put', async () => {
      await this.db.reading_positions.put(validated);
    });
  }

  async appendLearningEvent(event: LearningEvent): Promise<void> {
    const validated = parseOrThrow(
      learningEventSchema,
      event,
      'VALIDATION_ERROR',
      'Événement d’apprentissage invalide.',
    );
    await wrapStorageWrite('learning_events.put', async () => {
      await this.db.learning_events.put(validated);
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
    await wrapStorageWrite('assessment_attempts.put', async () => {
      await this.db.assessment_attempts.put(validated);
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

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async listEntries(
    entryType?: FavoriteAndPlanEntry['entryType'],
  ): Promise<FavoriteAndPlanEntry[]> {
    return wrapStorageRead('favorites_and_plans.list', async () => {
      const entries = entryType
        ? await this.db.favorites_and_plans.where('entryType').equals(entryType).toArray()
        : await this.db.favorites_and_plans.toArray();
      return entries.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    });
  }

  async getEntryById(id: string): Promise<FavoriteAndPlanEntry | null> {
    return wrapStorageRead('favorites_and_plans.get', async () => {
      const found = await this.db.favorites_and_plans.get(id);
      return found ?? null;
    });
  }

  async saveEntry(entry: FavoriteAndPlanEntry): Promise<void> {
    const validated = parseOrThrow(
      favoriteAndPlanEntrySchema,
      entry,
      'VALIDATION_ERROR',
      'Entrée favori/note/programme invalide.',
    );
    await wrapStorageWrite('favorites_and_plans.put', async () => {
      await this.db.favorites_and_plans.put(validated);
    });
  }

  async deleteEntry(id: string): Promise<void> {
    await wrapStorageWrite('favorites_and_plans.delete', async () => {
      await this.db.favorites_and_plans.delete(id);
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
}

export function createDexieRepositories(db: IspLearnDatabase): InfrastructureRepositories {
  return {
    appMetadata: new DexieAppMetadataRepository(db),
    preferences: new DexieUserPreferencesRepository(db),
    catalog: new DexieCatalogRepository(db),
    progress: new DexieLearningProgressRepository(db),
    personalWorkspace: new DexiePersonalWorkspaceRepository(db),
    backup: new DexieLocalBackupRepository(db),
    serializer: new ZodBackupSerializer(),
  };
}
