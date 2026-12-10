import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IspLearnError,
  assertSafeOutboxPayload,
  type AssessmentAttempt,
  type CanonicalResource,
  type LearningEvent,
  type PersonalNoteEntry,
  type ProgressProjection,
  type UserPreferences,
  type WeeklyPlanItem,
} from '../domain';
import {
  INDEXEDDB_STORE_DEFINITIONS_V1,
  IspLearnDatabase,
  createDexieRepositories,
} from './index';

const NOW = '2026-12-10T14:00:00.000Z';
const LATER = '2026-12-10T14:05:00.000Z';
const LATER_2 = '2026-12-10T14:10:00.000Z';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let activeDbs: Dexie[] = [];

function createDbName(suffix: string): string {
  return `isp-learn-v2-test-${suffix}-${Math.random().toString(36).slice(2, 10)}`;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('Migration Dexie v1 -> v2 strictement additive', () => {
  it('migre toutes les données J1 v1 vers v2 sans aucune perte et enrichit sync_outbox_meta', async () => {
    const dbName = createDbName('upgrade-v1-v2');
    const v1Db = new Dexie(dbName);
    v1Db.version(1).stores(INDEXEDDB_STORE_DEFINITIONS_V1);
    activeDbs.push(v1Db);
    await v1Db.open();

    const prefs: UserPreferences = {
      id: 'default',
      language: 'ar',
      theme: 'dark',
      fontScale: 'lg',
      reducedMotionOverride: true,
      searchHistoryEnabled: false,
      onboardingCompleted: true,
      updatedAt: NOW,
    };

    const resource: CanonicalResource = {
      id: 'res-v1',
      slug: 'hygiene-v1',
      kind: 'LESSON',
      title: { fr: 'Hygiène v1', ar: 'النظافة' },
      summary: { fr: 'Contenu J1.' },
      learningObjectives: [{ fr: 'Maîtriser le protocole.' }],
      domainIds: ['dom-1'],
      competencyIds: [],
      estimatedMinutes: 15,
      status: 'PUBLISHED',
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    };

    const note: PersonalNoteEntry = {
      id: 'note-v1',
      entryType: 'NOTE',
      resourceId: 'res-v1',
      body: 'Note personnelle J1 conservée.',
      createdAt: NOW,
      updatedAt: NOW,
    };

    const event: LearningEvent = {
      id: 'evt-v1',
      resourceId: 'res-v1',
      type: 'RESOURCE_COMPLETED',
      occurredAt: NOW,
    };

    await v1Db.table('user_preferences').put(prefs);
    await v1Db.table('resources_catalog').put(resource);
    await v1Db.table('reading_positions').put({
      resourceId: 'res-v1',
      scrollPercent: 80,
      lastOpenedAt: NOW,
    });
    await v1Db.table('learning_events').put(event);
    await v1Db.table('favorites_and_plans').put(note);
    await v1Db.table('app_metadata').put({ key: 'j1_flag', value: 'kept', updatedAt: NOW });
    await v1Db.table('sync_outbox_meta').bulkPut([
      {
        id: 'legacy-1',
        entityStore: 'user_preferences',
        entityId: 'default',
        operation: 'UPDATE',
        status: 'DISABLED_IN_J1',
        createdAt: NOW,
      },
      {
        id: 'legacy-2',
        entityStore: 'favorites_and_plans',
        entityId: 'note-v1',
        operation: 'CREATE',
        status: 'FAILED',
        createdAt: NOW,
      },
    ]);

    v1Db.close();

    const v2Db = new IspLearnDatabase(dbName);
    activeDbs.push(v2Db);
    await v2Db.open();

    expect(v2Db.verno).toBe(2);
    expect(await v2Db.user_preferences.get('default')).toEqual(prefs);
    expect(await v2Db.resources_catalog.get('res-v1')).toEqual(resource);
    expect((await v2Db.reading_positions.get('res-v1'))?.scrollPercent).toBe(80);
    expect(await v2Db.learning_events.get('evt-v1')).toEqual(event);
    expect(await v2Db.favorites_and_plans.get('note-v1')).toEqual(note);
    expect((await v2Db.app_metadata.get('j1_flag'))?.value).toBe('kept');

    const migratedLegacy1 = await v2Db.sync_outbox_meta.get('legacy-1');
    const migratedLegacy2 = await v2Db.sync_outbox_meta.get('legacy-2');

    expect(migratedLegacy1).toMatchObject({
      id: 'legacy-1',
      status: 'DISABLED_IN_J1',
      attemptCount: 0,
      baseRevision: null,
      nextRetryAt: null,
      inFlightSince: null,
    });
    expect(migratedLegacy1?.idempotencyKey).toMatch(UUID_V4_REGEX);

    expect(migratedLegacy2).toMatchObject({
      id: 'legacy-2',
      status: 'FAILED_RETRYABLE',
      attemptCount: 0,
      baseRevision: null,
      clientTimestamp: NOW,
    });
    expect(migratedLegacy2?.idempotencyKey).toMatch(UUID_V4_REGEX);
    expect(migratedLegacy2?.idempotencyKey).not.toBe(migratedLegacy1?.idempotencyKey);
  });
});

describe('Atomicité transactionnelle, Garde-fou D-18/BR-15, Tombstones & Coalescing', () => {
  it('annule intégralement la transaction si sync_outbox_meta échoue (atomicité rw)', async () => {
    const db = new IspLearnDatabase(createDbName('atomic-rollback'));
    activeDbs.push(db);

    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    vi.spyOn(db.sync_outbox_meta, 'put').mockRejectedValueOnce(new Error('Disk full'));

    const note: PersonalNoteEntry = {
      id: 'note-atomic',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Note de révision anonymisée.',
      createdAt: NOW,
      updatedAt: NOW,
    };

    await expect(repos.personalWorkspace.saveEntry(note)).rejects.toMatchObject({
      name: 'IspLearnError',
      code: 'STORAGE_WRITE_ERROR',
    });

    expect(await db.favorites_and_plans.get('note-atomic')).toBeUndefined();
    expect(await db.sync_outbox_meta.count()).toBe(0);
  });

  it('bloque assertNoPatientData (D-18 / BR-15) avant écriture métier et outbox', async () => {
    const db = new IspLearnDatabase(createDbName('d18-guard'));
    activeDbs.push(db);

    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    const unsafeNote: PersonalNoteEntry = {
      id: 'note-patient',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Patient: Mohamed S. NIN 198801001234567890',
      createdAt: NOW,
      updatedAt: NOW,
    };

    await expect(repos.personalWorkspace.saveEntry(unsafeNote)).rejects.toMatchObject({
      code: 'PATIENT_DATA_DETECTED',
    });

    const unsafePlan: WeeklyPlanItem = {
      id: 'plan-patient',
      entryType: 'WEEKLY_PLAN',
      weekIso: '2026-W50',
      label: 'Appeler 0550123456 pour dossier patient',
      plannedMinutes: 15,
      status: 'PLANNED',
      isOptional: true,
      createdAt: NOW,
      updatedAt: NOW,
    };

    await expect(repos.personalWorkspace.saveEntry(unsafePlan)).rejects.toMatchObject({
      code: 'PATIENT_DATA_DETECTED',
    });

    expect(await db.favorites_and_plans.count()).toBe(0);
    expect(await db.sync_outbox_meta.count()).toBe(0);
  });

  it('interdit le push de app_metadata et progress_projections dans sync_outbox_meta', async () => {
    const db = new IspLearnDatabase(createDbName('never-push'));
    activeDbs.push(db);

    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    expect(() => assertSafeOutboxPayload('app_metadata', { key: 'x', value: 1 })).toThrow(
      IspLearnError,
    );
    expect(() =>
      assertSafeOutboxPayload('progress_projections', { id: 'resource:r1' }),
    ).toThrow(IspLearnError);

    await repos.appMetadata.set({ key: 'local_only_key', value: 'v', updatedAt: NOW });
    const projection: ProgressProjection = {
      id: 'resource:res-1',
      scope: 'RESOURCE',
      targetId: 'res-1',
      status: 'COMPLETED',
      completedRequiredCount: 1,
      totalRequiredCount: 1,
      completedOptionalCount: 0,
      totalOptionalCount: 0,
      completionPercent: 100,
      recomputedAt: NOW,
    };
    await repos.progress.saveProgressProjection(projection);

    expect(await db.sync_outbox_meta.count()).toBe(0);
  });

  it('applique le coalescing sur reading_positions et user_preferences sans fusionner learning_events ni assessment_attempts', async () => {
    const db = new IspLearnDatabase(createDbName('coalescing'));
    activeDbs.push(db);

    let tick = 0;
    const timestamps = [NOW, LATER, LATER_2];
    const repos = createDexieRepositories(db, {
      outboxPolicy: {
        shouldEnqueue: () => true,
        now: () => timestamps[Math.min(tick++, timestamps.length - 1)],
      },
    });

    // 3 mises à jour de reading_positions sur res-1 -> 1 seule entrée PENDING coalescée
    await repos.progress.saveReadingPosition({
      resourceId: 'res-1',
      scrollPercent: 10,
      lastOpenedAt: NOW,
    });
    const firstReadingOutbox = (await repos.outbox.listAll())[0];
    expect(firstReadingOutbox).toBeDefined();

    await repos.progress.saveReadingPosition({
      resourceId: 'res-1',
      scrollPercent: 45,
      lastOpenedAt: LATER,
    });
    await repos.progress.saveReadingPosition({
      resourceId: 'res-1',
      sectionId: 'sec-3',
      scrollPercent: 90,
      lastOpenedAt: LATER_2,
    });

    const afterReading = (await repos.outbox.listAll()).filter(
      (r) => r.entityStore === 'reading_positions',
    );
    expect(afterReading).toHaveLength(1);
    expect(afterReading[0]?.id).toBe(firstReadingOutbox.id);
    expect(afterReading[0]?.idempotencyKey).toBe(firstReadingOutbox.idempotencyKey);
    expect(afterReading[0]?.payload.scrollPercent).toBe(90);

    // 2 mises à jour user_preferences -> 1 seule entrée PENDING coalescée
    await repos.preferences.save({
      id: 'default',
      language: 'fr',
      theme: 'light',
      fontScale: 'md',
      reducedMotionOverride: false,
      searchHistoryEnabled: false,
      onboardingCompleted: false,
      updatedAt: NOW,
    });
    await repos.preferences.save({
      id: 'default',
      language: 'ar',
      theme: 'dark',
      fontScale: 'lg',
      reducedMotionOverride: false,
      searchHistoryEnabled: false,
      onboardingCompleted: true,
      updatedAt: LATER,
    });

    const afterPrefs = (await repos.outbox.listAll()).filter(
      (r) => r.entityStore === 'user_preferences',
    );
    expect(afterPrefs).toHaveLength(1);
    expect(afterPrefs[0]?.payload.language).toBe('ar');

    // Append-only: 2 learning_events + 2 assessment_attempts -> 4 entrées distinctes
    await repos.progress.appendLearningEvent({
      id: 'evt-1',
      resourceId: 'res-1',
      type: 'RESOURCE_STARTED',
      occurredAt: NOW,
    });
    await repos.progress.appendLearningEvent({
      id: 'evt-2',
      resourceId: 'res-1',
      type: 'RESOURCE_COMPLETED',
      occurredAt: LATER,
    });

    const attemptBase: Omit<AssessmentAttempt, 'id' | 'completedAt'> = {
      assessmentId: 'quiz-1',
      resourceId: 'res-1',
      answers: [{ questionId: 'q-1', selectedOptionIds: ['opt-a'] }],
      scorePercent: 100,
      passedFormativeThreshold: true,
      isCertifying: false,
    };
    await repos.progress.saveAssessmentAttempt({ ...attemptBase, id: 'att-1', completedAt: NOW });
    await repos.progress.saveAssessmentAttempt({ ...attemptBase, id: 'att-2', completedAt: LATER });

    const eventsOutbox = (await repos.outbox.listAll()).filter(
      (r) => r.entityStore === 'learning_events',
    );
    const attemptsOutbox = (await repos.outbox.listAll()).filter(
      (r) => r.entityStore === 'assessment_attempts',
    );
    expect(eventsOutbox).toHaveLength(2);
    expect(attemptsOutbox).toHaveLength(2);
  });

  it('gère les tombstones deletedAt sur favorites_and_plans, reading_positions et user_preferences', async () => {
    const db = new IspLearnDatabase(createDbName('tombstones'));
    activeDbs.push(db);

    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => LATER },
    });

    const note: PersonalNoteEntry = {
      id: 'note-del',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Note destinée à être supprimée.',
      createdAt: NOW,
      updatedAt: NOW,
    };
    await repos.personalWorkspace.saveEntry(note);
    await repos.personalWorkspace.deleteEntry('note-del');

    // Masquée des lectures normales mais conservée avec deletedAt en base
    expect(await repos.personalWorkspace.getEntryById('note-del')).toBeNull();
    expect(await repos.personalWorkspace.listEntries()).toEqual([]);
    const rawNote = await db.favorites_and_plans.get('note-del');
    expect(rawNote?.deletedAt).toBe(LATER);

    const outboxRecords = await repos.outbox.listAll();
    const deleteRecord = outboxRecords.find((r) => r.operation === 'DELETE');
    expect(deleteRecord).toMatchObject({
      entityStore: 'favorites_and_plans',
      entityId: 'note-del',
      operation: 'DELETE',
      status: 'PENDING',
    });

    // Support deletedAt sur reading_positions et user_preferences
    await repos.progress.saveReadingPosition({
      resourceId: 'res-1',
      scrollPercent: 50,
      lastOpenedAt: NOW,
      deletedAt: LATER,
    });
    expect(await repos.progress.getReadingPosition('res-1')).toBeNull();
    expect(await repos.progress.listReadingPositions()).toEqual([]);

    await repos.preferences.save({
      id: 'default',
      language: 'fr',
      theme: 'system',
      fontScale: 'md',
      reducedMotionOverride: false,
      searchHistoryEnabled: false,
      onboardingCompleted: false,
      updatedAt: NOW,
      deletedAt: LATER,
    });
    expect(await repos.preferences.get()).toBeNull();
  });
});
