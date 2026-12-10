import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  CanonicalResource,
  LearningPath,
  ResourceContent,
  TaxonomyNode,
} from '../domain';
import { IspLearnDatabase, createDexieRepositories } from '../infrastructure';
import { createLocalApplicationService } from './local-service';

const NOW = '2026-12-10T10:00:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

function createServiceForTest(suffix: string) {
  const db = new IspLearnDatabase(
    `isp-learn-app-svc-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  const repos = createDexieRepositories(db);
  let seq = 0;
  const service = createLocalApplicationService({
    preferences: repos.preferences,
    catalog: repos.catalog,
    progress: repos.progress,
    personalWorkspace: repos.personalWorkspace,
    backup: repos.backup,
    serializer: repos.serializer,
    now: () => NOW,
    createId: (prefix) => `${prefix}-${++seq}`,
  });
  return { db, repos, service };
}

afterEach(async () => {
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

async function seedCatalog(repos: ReturnType<typeof createDexieRepositories>) {
  const domain: TaxonomyNode = {
    id: 'dom-1',
    kind: 'DOMAIN',
    code: 'DOM-01',
    title: { fr: 'Hygiène des soins', ar: 'نظافة الرعاية' },
    order: 1,
    updatedAt: NOW,
  };

  const resPublishedReq: CanonicalResource = {
    id: 'res-pub',
    slug: 'lavage-mains',
    kind: 'LESSON',
    title: { fr: 'Hygiène des mains', ar: 'نظافة اليدين' },
    summary: { fr: 'Précautions standard.' },
    learningObjectives: [{ fr: 'Maîtriser la friction hydro-alcoolique.' }],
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

  const resOptional: CanonicalResource = {
    id: 'res-opt',
    slug: 'fiche-annexe',
    kind: 'SHEET',
    title: { fr: 'Annexe facultative' },
    summary: { fr: 'Ressource complémentaire.' },
    learningObjectives: [{ fr: 'Consulter les repères.' }],
    domainIds: ['dom-1'],
    competencyIds: [],
    estimatedMinutes: 5,
    status: 'UPDATE_NEEDED',
    version: '1.0.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };

  const resSuspended: CanonicalResource = {
    id: 'res-susp',
    slug: 'ressource-suspendue',
    kind: 'LESSON',
    title: { fr: 'Ressource suspendue' },
    summary: { fr: 'Ne doit pas apparaître.' },
    learningObjectives: [{ fr: 'Masquée côté apprenant.' }],
    domainIds: ['dom-1'],
    competencyIds: [],
    estimatedMinutes: 10,
    status: 'SUSPENDED',
    version: '1.0.0',
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };

  const resDraft: CanonicalResource = {
    id: 'res-draft',
    slug: 'ressource-brouillon',
    kind: 'LESSON',
    title: { fr: 'Brouillon interne' },
    summary: { fr: 'Ne doit pas apparaître.' },
    learningObjectives: [{ fr: 'Masquée.' }],
    domainIds: ['dom-1'],
    competencyIds: [],
    estimatedMinutes: 10,
    status: 'DRAFT',
    version: '0.1.0',
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };

  const content: ResourceContent = {
    resourceId: 'res-pub',
    version: '1.0.0',
    locale: 'fr',
    sections: [
      {
        id: 'sec-1',
        heading: 'Section 1',
        bodyMarkdown: 'Contenu validé.',
        order: 1,
      },
    ],
    references: [{ id: 'ref-1', citation: 'OMS 2009', year: 2009 }],
    keyTakeaways: ['Point clé 1'],
    updatedAt: NOW,
  };

  const path: LearningPath = {
    id: 'path-1',
    slug: 'parcours-hygiene',
    title: { fr: 'Parcours Hygiène', ar: 'مسار النظافة' },
    summary: { fr: 'Socle de prévention infectieuse.' },
    learningObjectives: [{ fr: 'Appliquer les précautions standard.' }],
    completionCriteria: { minRequiredResourceRatio: 1 },
    domainIds: ['dom-1'],
    competencyIds: [],
    items: [
      { resourceId: 'res-pub', order: 1, requirement: 'REQUIRED' },
      { resourceId: 'res-opt', order: 2, requirement: 'OPTIONAL' },
      { resourceId: 'res-susp', order: 3, requirement: 'REQUIRED' },
    ],
    estimatedMinutes: 20,
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };

  await repos.catalog.upsertTaxonomyNodes([domain]);
  await repos.catalog.saveResource(resPublishedReq);
  await repos.catalog.saveResource(resOptional);
  await repos.catalog.saveResource(resSuspended);
  await repos.catalog.saveResource(resDraft);
  await repos.catalog.saveResourceContent(content);
  await repos.catalog.saveLearningPath(path);
}

describe('LocalApplicationService — règles métier et projections réelles', () => {
  it('retourne un état vide honnête (0 partout) quand IndexedDB est vide (D-22)', async () => {
    const { service } = createServiceForTest('empty');

    const home = await service.getHomeOverview('2026-W50');
    expect(home.hasCatalogContent).toBe(false);
    expect(home.totalPaths).toBe(0);
    expect(home.totalResources).toBe(0);
    expect(home.overallCompletionPercent).toBe(0);

    const catalog = await service.getCatalogOverview();
    expect(catalog.paths).toEqual([]);
    expect(catalog.allResources).toEqual([]);

    const progress = await service.getProgressOverview();
    expect(progress.hasCatalogContent).toBe(false);
    expect(progress.totalEvents).toBe(0);
  });

  it('filtre les statuts non visibles (SUSPENDED/DRAFT) et sépare position de lecture vs progression (BR-04, BR-03)', async () => {
    const { repos, service } = createServiceForTest('visibility-progress');
    await seedCatalog(repos);

    const catalog = await service.getCatalogOverview();
    expect(catalog.allResources.map((item) => item.resource.id).sort()).toEqual([
      'res-opt',
      'res-pub',
    ]);
    expect(await service.getResourceReaderData('res-susp')).toBeNull();

    // BR-04: Sauvegarder une position de lecture ne change pas la progression
    await service.updateReadingPosition({
      resourceId: 'res-pub',
      sectionId: 'sec-1',
      scrollPercent: 60,
    });
    const readerBefore = await service.getResourceReaderData('res-pub', 'path-1');
    expect(readerBefore?.readingPosition?.scrollPercent).toBe(60);
    expect(readerBefore?.progress.status).toBe('NOT_STARTED');

    // Marquer la ressource obligatoire terminée complète le parcours (facultative non bloquante BR-03)
    const result = await service.markResourceStatus({
      resourceId: 'res-pub',
      learningPathId: 'path-1',
      action: 'COMPLETE',
    });
    expect(result.resourceProjection.status).toBe('COMPLETED');
    expect(result.updatedPathProjections[0]?.status).toBe('COMPLETED');
    expect(result.updatedPathProjections[0]?.completedOptionalCount).toBe(0);
  });

  it('bloque les données patients (D-18 / BR-15), gère BR-05 sans pénalité et exporte/importe JSON Zod', async () => {
    const { repos, service } = createServiceForTest('workspace-backup');
    await seedCatalog(repos);

    await expect(
      service.savePersonalNote({
        resourceId: 'res-pub',
        body: 'Patient: Karim M., tel 0550112233',
      }),
    ).rejects.toMatchObject({ code: 'PATIENT_DATA_DETECTED' });

    await expect(
      service.saveWeeklyPlanItem({
        weekIso: '2026-W50',
        label: 'Dossier patient CNAS 123456789012',
        plannedMinutes: 20,
      }),
    ).rejects.toMatchObject({ code: 'PATIENT_DATA_DETECTED' });

    const createdPlan = await service.saveWeeklyPlanItem({
      weekIso: '2026-W50',
      label: 'Révision hygiène des mains',
      plannedMinutes: 25,
      resourceId: 'res-pub',
    });
    expect(createdPlan.isOptional).toBe(true);

    const skippedPlan = await service.updateWeeklyPlanItemStatus(createdPlan.id, 'SKIPPED');
    expect(skippedPlan.status).toBe('SKIPPED');

    const weekly = await service.getWeeklyPlanOverview('2026-W50');
    expect(weekly.summary.skippedCount).toBe(1);
    expect(weekly.summary.penaltyCount).toBe(0);
    expect(weekly.summary.hasOverduePenalty).toBe(false);

    const exported = await service.exportBackupJson();
    await repos.backup.clearAllData();
    expect((await service.getCatalogOverview()).allResources).toEqual([]);

    const summary = await service.importBackupJson(exported.json, 'REPLACE');
    expect(summary.countsByStore.resources_catalog).toBe(4);
    expect((await service.getWeeklyPlanOverview('2026-W50')).items).toHaveLength(1);
  });
});
