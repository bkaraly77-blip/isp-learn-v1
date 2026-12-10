import {
  IspLearnError,
  NON_CLINICAL_NOTICE_FR,
  assertCanonicalResourceUniqueness,
  assertNoPatientData,
  computeLearningPathProgress,
  computeResourceProgress,
  createDefaultUserPreferences,
  type FavoriteAndPlanEntry,
  type ImportSummary,
  type IsoDateTimeString,
  type LearningEvent,
  type LocalDataExportBundle,
  type ProgressProjection,
  type ReadingPosition,
  type UserPreferences,
} from '../domain';
import type {
  BackupSerializer,
  CatalogRepository,
  LearningProgressRepository,
  LocalBackupRepository,
  PersonalWorkspaceRepository,
  UserPreferencesRepository,
} from './repositories';

export async function getOrDefaultUserPreferences(
  repo: UserPreferencesRepository,
  nowIso: IsoDateTimeString,
): Promise<UserPreferences> {
  const existing = await repo.get();
  return existing ?? createDefaultUserPreferences(nowIso);
}

export async function updateUserPreferences(
  repo: UserPreferencesRepository,
  patch: Partial<Omit<UserPreferences, 'id' | 'updatedAt'>>,
  nowIso: IsoDateTimeString,
): Promise<UserPreferences> {
  const current = await getOrDefaultUserPreferences(repo, nowIso);
  const updated: UserPreferences = {
    ...current,
    ...patch,
    id: 'default',
    updatedAt: nowIso,
  };
  await repo.save(updated);
  return updated;
}

/**
 * BR-04: Saves reading position strictly into reading_positions without touching learning progress.
 */
export async function saveReadingPosition(
  repo: LearningProgressRepository,
  position: ReadingPosition,
): Promise<void> {
  if (!Number.isFinite(position.scrollPercent) || position.scrollPercent < 0 || position.scrollPercent > 100) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'La position de lecture (scrollPercent) doit être comprise entre 0 et 100.',
    );
  }
  await repo.saveReadingPosition(position);
}

export interface RecordLearningEventDeps {
  progressRepo: LearningProgressRepository;
  catalogRepo: CatalogRepository;
}

export async function recordLearningEventAndRecomputeProgress(
  deps: RecordLearningEventDeps,
  event: LearningEvent,
  nowIso: IsoDateTimeString,
): Promise<{
  resourceProjection: ProgressProjection;
  updatedPathProjections: ProgressProjection[];
}> {
  await deps.progressRepo.appendLearningEvent(event);

  const resourceEvents = await deps.progressRepo.listLearningEvents({
    resourceId: event.resourceId,
  });
  const resourceProjection = computeResourceProgress(event.resourceId, resourceEvents, nowIso);
  await deps.progressRepo.saveProgressProjection(resourceProjection);

  const allPaths = await deps.catalogRepo.listLearningPaths();
  const affectedPaths = allPaths.filter(
    (path) =>
      path.id === event.learningPathId ||
      path.items.some((item) => item.resourceId === event.resourceId),
  );

  const updatedPathProjections: ProgressProjection[] = [];
  if (affectedPaths.length > 0) {
    const allEvents = await deps.progressRepo.listLearningEvents();
    for (const path of affectedPaths) {
      const pathProjection = computeLearningPathProgress(path, allEvents, nowIso);
      await deps.progressRepo.saveProgressProjection(pathProjection);
      updatedPathProjections.push(pathProjection);
    }
  }

  return {
    resourceProjection,
    updatedPathProjections,
  };
}

/**
 * D-18 / BR-15: Validates personal workspace entries against real patient data before saving.
 */
export async function savePersonalWorkspaceEntry(
  repo: PersonalWorkspaceRepository,
  entry: FavoriteAndPlanEntry,
): Promise<void> {
  if (entry.entryType === 'NOTE') {
    assertNoPatientData(entry.body, 'body');
  } else if (entry.entryType === 'WEEKLY_PLAN') {
    assertNoPatientData(entry.label, 'label');
  }
  await repo.saveEntry(entry);
}

export interface LocalBackupUseCaseDeps {
  backupRepo: LocalBackupRepository;
  serializer: BackupSerializer;
}

export async function exportLocalDataToJson(
  deps: LocalBackupUseCaseDeps,
  nowIso: IsoDateTimeString,
): Promise<string> {
  const data = await deps.backupRepo.exportSnapshot();
  const bundle: LocalDataExportBundle = {
    schemaVersion: 1,
    appName: 'ISP-Learn',
    milestone: 'J1',
    exportedAt: nowIso,
    nonClinicalNotice: NON_CLINICAL_NOTICE_FR,
    data,
  };
  return deps.serializer.serializeBundle(bundle);
}

export async function importLocalDataFromJson(
  deps: LocalBackupUseCaseDeps,
  rawJson: string,
  mode: 'REPLACE' | 'MERGE' = 'REPLACE',
): Promise<ImportSummary> {
  const bundle = deps.serializer.parseAndValidateBundle(rawJson);

  assertCanonicalResourceUniqueness(
    bundle.data.resources_catalog,
    bundle.data.learning_paths,
  );

  for (const entry of bundle.data.favorites_and_plans) {
    if (entry.entryType === 'NOTE') {
      assertNoPatientData(entry.body, `favorites_and_plans[${entry.id}].body`);
    } else if (entry.entryType === 'WEEKLY_PLAN') {
      assertNoPatientData(entry.label, `favorites_and_plans[${entry.id}].label`);
    }
  }

  for (const outboxRecord of bundle.data.sync_outbox_meta) {
    if (outboxRecord.status !== 'DISABLED_IN_J1') {
      throw new IspLearnError(
        'SYNC_DISABLED_IN_J1',
        'Outbox Sync est désactivé en Jalon 1 : aucune entrée sync active ne peut être importée.',
        { details: [`sync_outbox_meta[${outboxRecord.id}].status=${outboxRecord.status}`] },
      );
    }
  }

  return deps.backupRepo.importSnapshot(bundle.data, mode);
}
