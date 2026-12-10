import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  exportLocalDataToJson,
  getOrDefaultUserPreferences,
  importLocalDataFromJson,
  recordLearningEventAndRecomputeProgress,
  savePersonalWorkspaceEntry,
  saveReadingPosition,
  updateUserPreferences,
} from '../application';
import {
  IspLearnError,
  OFFICIAL_STORE_NAMES,
  type AssessmentDefinition,
  type CanonicalResource,
  type LearningPath,
  type PersonalNoteEntry,
  type ResourceContent,
  type TaxonomyNode,
  type WeeklyPlanItem,
} from '../domain';
import { IspLearnDatabase, createDexieRepositories } from './index';

const NOW = '2026-12-10T09:30:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

function createTestDatabase(suffix: string): IspLearnDatabase {
  const dbName = `isp-learn-test-${suffix}-${Math.random().toString(36).slice(2, 10)}`;
  const db = new IspLearnDatabase(dbName);
  activeDbs.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

function createSampleCatalogData() {
  const taxonomy: TaxonomyNode[] = [
    {
      id: 'dom-hygiene',
      kind: 'DOMAIN',
      code: 'DOM-01',
      title: { fr: 'Hygiène et prévention', ar: 'النظافة والوقاية' },
      order: 1,
      updatedAt: NOW,
    },
    {
      id: 'comp-asepsie',
      kind: 'COMPETENCY',
      code: 'COMP-01',
      title: { fr: 'Asepsie des soins' },
      parentId: 'dom-hygiene',
      order: 1,
      updatedAt: NOW,
    },
  ];

  const resourceRequired: CanonicalResource = {
    id: 'res-1',
    slug: 'precautions-standard',
    kind: 'LESSON',
    title: { fr: 'Précautions standard en soins infirmiers' },
    summary: { fr: 'Rappel des précautions standard d’hygiène.' },
    learningObjectives: [{ fr: 'Identifier les 5 moments d’hygiène des mains.' }],
    domainIds: ['dom-hygiene'],
    competencyIds: ['comp-asepsie'],
    estimatedMinutes: 20,
    status: 'PUBLISHED',
    version: '1.0.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };

  const resourceOptional: CanonicalResource = {
    id: 'res-2',
    slug: 'annexe-bibliographique-oms',
    kind: 'SHEET',
    title: { fr: 'Fiche mémo complémentaire' },
    summary: { fr: 'Lecture facultative pour approfondissement.' },
    learningObjectives: [{ fr: 'Consulter les repères complémentaires.' }],
    domainIds: ['dom-hygiene'],
    competencyIds: ['comp-asepsie'],
    estimatedMinutes: 10,
    status: 'PUBLISHED',
    version: '1.0.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };

  const content: ResourceContent = {
    resourceId: 'res-1',
    version: '1.0.0',
    locale: 'fr',
    sections: [
      {
        id: 'sec-1',
        heading: 'Hygiène des mains',
        bodyMarkdown: 'Contenu pédagogique de référence.',
        order: 1,
      },
    ],
    references: [
      {
        id: 'ref-1',
        citation: 'OMS — Recommandations pour l’hygiène des mains au cours des soins',
        year: 2009,
      },
    ],
    keyTakeaways: ['Friction hydro-alcoolique selon les indications validées.'],
    updatedAt: NOW,
  };

  const learningPath: LearningPath = {
    id: 'path-hygiene',
    slug: 'parcours-hygiene-base',
    title: { fr: 'Socle Hygiène Hospitalière' },
    summary: { fr: 'Parcours de formation continue en prévention infectieuse.' },
    learningObjectives: [{ fr: 'Appliquer les précautions standard.' }],
    completionCriteria: { minRequiredResourceRatio: 1 },
    domainIds: ['dom-hygiene'],
    competencyIds: ['comp-asepsie'],
    items: [
      { resourceId: 'res-1', order: 1, requirement: 'REQUIRED' },
      { resourceId: 'res-2', order: 2, requirement: 'OPTIONAL' },
    ],
    estimatedMinutes: 30,
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };

  const assessment: AssessmentDefinition = {
    id: 'quiz-1',
    resourceId: 'res-1',
    format: 'MCQ',
    title: { fr: 'Auto-évaluation Précautions standard' },
    instructions: { fr: 'Répondez aux questions formatives.' },
    passingScorePercent: 80,
    isCertifying: false,
    questions: [
      {
        id: 'q-1',
        prompt: { fr: 'Quel produit privilégier sur mains visiblement propres ?' },
        options: [
          { id: 'opt-a', label: { fr: 'Solution hydro-alcoolique' } },
          { id: 'opt-b', label: { fr: 'Eau froide seule' } },
        ],
        correctOptionIds: ['opt-a'],
        rationale: { fr: 'La friction hydro-alcoolique est la référence sur mains sèches et non souillées.' },
      },
    ],
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };

  return {
    taxonomy,
    resourceRequired,
    resourceOptional,
    content,
    learningPath,
    assessment,
  };
}

describe('Dexie IndexedDB Infrastructure (14 Official Stores)', () => {
  it('initializes all 14 official stores completely empty without demo data (D-22)', async () => {
    const db = createTestDatabase('empty-stores');
    await db.open();

    const storeNames = db.tables.map((table) => table.name).sort();
    expect(storeNames).toEqual([...OFFICIAL_STORE_NAMES].sort());

    const repos = createDexieRepositories(db);
    const snapshot = await repos.backup.exportSnapshot();
    for (const storeName of OFFICIAL_STORE_NAMES) {
      expect(snapshot[storeName]).toEqual([]);
    }
  });

  it('persists preferences, catalog, BR-04 separated reading position & learning progress, and blocks patient data in notes', async () => {
    const db = createTestDatabase('crud-usecases');
    const repos = createDexieRepositories(db);

    const initialPrefs = await getOrDefaultUserPreferences(repos.preferences, NOW);
    expect(initialPrefs.searchHistoryEnabled).toBe(false);
    expect(initialPrefs.language).toBe('fr');

    const updatedPrefs = await updateUserPreferences(
      repos.preferences,
      { language: 'ar', theme: 'dark', fontScale: 'lg' },
      NOW,
    );
    expect(updatedPrefs.language).toBe('ar');
    expect((await repos.preferences.get())?.theme).toBe('dark');

    const sample = createSampleCatalogData();
    await repos.catalog.upsertTaxonomyNodes(sample.taxonomy);
    await repos.catalog.saveResource(sample.resourceRequired);
    await repos.catalog.saveResource(sample.resourceOptional);
    await repos.catalog.saveResourceContent(sample.content);
    await repos.catalog.saveLearningPath(sample.learningPath);
    await repos.catalog.saveAssessment(sample.assessment);

    // BR-04: Saving reading position does NOT create learning events or progress projections
    await saveReadingPosition(repos.progress, {
      resourceId: 'res-1',
      sectionId: 'sec-1',
      scrollPercent: 65,
      lastOpenedAt: NOW,
    });
    expect((await repos.progress.getReadingPosition('res-1'))?.scrollPercent).toBe(65);
    expect(await repos.progress.listLearningEvents()).toEqual([]);
    expect(await repos.progress.listProgressProjections()).toEqual([]);

    // Recording RESOURCE_COMPLETED recomputes resource and path projections (optional resource non-blocking)
    const { resourceProjection, updatedPathProjections } =
      await recordLearningEventAndRecomputeProgress(
        { progressRepo: repos.progress, catalogRepo: repos.catalog },
        {
          id: 'evt-complete-1',
          resourceId: 'res-1',
          learningPathId: 'path-hygiene',
          type: 'RESOURCE_COMPLETED',
          occurredAt: NOW,
        },
        NOW,
      );

    expect(resourceProjection.status).toBe('COMPLETED');
    expect(resourceProjection.completionPercent).toBe(100);
    expect(updatedPathProjections).toHaveLength(1);
    expect(updatedPathProjections[0]?.status).toBe('COMPLETED');
    expect(updatedPathProjections[0]?.completedOptionalCount).toBe(0);

    // Personal workspace: clean note succeeds, patient-identifying note is rejected cleanly
    const cleanNote: PersonalNoteEntry = {
      id: 'note-1',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Mémo personnel anonymisé : revoir les 5 indications OMS.',
      createdAt: NOW,
      updatedAt: NOW,
    };
    await savePersonalWorkspaceEntry(repos.personalWorkspace, cleanNote);
    expect(await repos.personalWorkspace.getEntryById('note-1')).toEqual(cleanNote);

    const unsafeNote: PersonalNoteEntry = {
      id: 'note-unsafe',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Patient: Ahmed B., NIN 199016001234567890, tel 0550112233',
      createdAt: NOW,
      updatedAt: NOW,
    };
    await expect(
      savePersonalWorkspaceEntry(repos.personalWorkspace, unsafeNote),
    ).rejects.toMatchObject({
      code: 'PATIENT_DATA_DETECTED',
    });
    expect(await repos.personalWorkspace.getEntryById('note-unsafe')).toBeNull();
  });

  it('propagates IndexedDB write failures explicitly without masking (D-22 / D-23)', async () => {
    const db = createTestDatabase('storage-failure');
    const repos = createDexieRepositories(db);

    vi.spyOn(db.reading_positions, 'put').mockRejectedValueOnce(
      new Error('QuotaExceededError: disk full'),
    );

    await expect(
      saveReadingPosition(repos.progress, {
        resourceId: 'res-1',
        scrollPercent: 40,
        lastOpenedAt: NOW,
      }),
    ).rejects.toMatchObject({
      name: 'IspLearnError',
      code: 'STORAGE_WRITE_ERROR',
    });
  });
});

describe('Zod JSON Export / Import Validation', () => {
  it('exports all 14 stores and restores them cleanly on valid REPLACE import', async () => {
    const db = createTestDatabase('export-import-valid');
    const repos = createDexieRepositories(db);
    const sample = createSampleCatalogData();

    await updateUserPreferences(repos.preferences, { onboardingCompleted: true }, NOW);
    await repos.catalog.saveResource(sample.resourceRequired);
    await repos.catalog.saveLearningPath(sample.learningPath);
    const planItem: WeeklyPlanItem = {
      id: 'wp-1',
      entryType: 'WEEKLY_PLAN',
      weekIso: '2026-W50',
      resourceId: 'res-1',
      label: 'Session révision hygiène',
      plannedMinutes: 20,
      status: 'PLANNED',
      isOptional: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    await savePersonalWorkspaceEntry(repos.personalWorkspace, planItem);

    const exportedJson = await exportLocalDataToJson(
      { backupRepo: repos.backup, serializer: repos.serializer },
      NOW,
    );
    const parsedBundle = JSON.parse(exportedJson) as Record<string, unknown>;
    expect(parsedBundle.schemaVersion).toBe(1);
    expect(parsedBundle.appName).toBe('ISP-Learn');
    expect(parsedBundle.milestone).toBe('J1');

    await repos.backup.clearAllData();
    expect(await repos.catalog.listResources()).toEqual([]);

    const summary = await importLocalDataFromJson(
      { backupRepo: repos.backup, serializer: repos.serializer },
      exportedJson,
      'REPLACE',
    );
    expect(summary.mode).toBe('REPLACE');
    expect(summary.countsByStore.resources_catalog).toBe(1);
    expect(summary.countsByStore.learning_paths).toBe(1);
    expect(summary.countsByStore.favorites_and_plans).toBe(1);
    expect(summary.totalRecordsImported).toBe(4);

    const restoredResource = await repos.catalog.getResourceById('res-1');
    expect(restoredResource?.slug).toBe('precautions-standard');
    expect((await repos.preferences.get())?.onboardingCompleted).toBe(true);
  });

  it('rejects malformed JSON and invalid payloads while leaving existing IndexedDB data intact', async () => {
    const db = createTestDatabase('export-import-invalid');
    const repos = createDexieRepositories(db);

    await updateUserPreferences(repos.preferences, { language: 'ar' }, NOW);
    const validBackupJson = await exportLocalDataToJson(
      { backupRepo: repos.backup, serializer: repos.serializer },
      NOW,
    );

    // 1. Malformed JSON syntax
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        '{ invalid json',
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 2. Unsupported schemaVersion
    const badVersion = JSON.parse(validBackupJson);
    badVersion.schemaVersion = 2;
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(badVersion),
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 3. Unexpected extra field (strictObject)
    const withExtraField = JSON.parse(validBackupJson);
    withExtraField.unexpectedField = 'rogue';
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withExtraField),
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 4. Forbidden 9th editorial status 'REJECTED'
    const sample = createSampleCatalogData();
    const withRejectedStatus = JSON.parse(validBackupJson);
    withRejectedStatus.data.resources_catalog.push({
      ...sample.resourceRequired,
      status: 'REJECTED',
    });
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withRejectedStatus),
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 5. Certifying assessment rejected (BR-13)
    const withCertifyingAssessment = JSON.parse(validBackupJson);
    withCertifyingAssessment.data.assessments_catalog.push({
      ...sample.assessment,
      isCertifying: true,
    });
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withCertifyingAssessment),
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 6. Out-of-bounds scrollPercent rejected
    const withOutOfBoundsScroll = JSON.parse(validBackupJson);
    withOutOfBoundsScroll.data.reading_positions.push({
      resourceId: 'res-1',
      scrollPercent: 150,
      lastOpenedAt: NOW,
    });
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withOutOfBoundsScroll),
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_VALIDATION_ERROR' });

    // 7. Patient data inside imported personal note rejected (D-18 / BR-15)
    const withPatientData = JSON.parse(validBackupJson);
    withPatientData.data.favorites_and_plans.push({
      id: 'note-bad',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Dossier patient CNAS 123456789012',
      createdAt: NOW,
      updatedAt: NOW,
    });
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withPatientData),
      ),
    ).rejects.toBeInstanceOf(IspLearnError);

    // 8. Active Sync Outbox entry rejected in J1
    const withActiveSync = JSON.parse(validBackupJson);
    withActiveSync.data.sync_outbox_meta.push({
      id: 'sync-1',
      entityStore: 'user_preferences',
      entityId: 'default',
      operation: 'UPDATE',
      status: 'PENDING',
      createdAt: NOW,
    });
    await expect(
      importLocalDataFromJson(
        { backupRepo: repos.backup, serializer: repos.serializer },
        JSON.stringify(withActiveSync),
      ),
    ).rejects.toMatchObject({ code: 'SYNC_DISABLED_IN_J1' });

    // Existing database state remains completely untouched after all failed imports
    expect((await repos.preferences.get())?.language).toBe('ar');
  });
});
