import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AssessmentDefinition,
  CanonicalResource,
  LearningPath,
  ResourceContent,
} from '../domain';
import { IspLearnDatabase, createDexieRepositories } from '../infrastructure';
import { createLocalApplicationService } from './local-service';

const NOW = '2026-12-10T12:30:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

function createTestContext(suffix: string) {
  const db = new IspLearnDatabase(
    `isp-learn-p4-svc-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  const repos = createDexieRepositories(db);
  let seq = 0;
  const service = createLocalApplicationService({
    appMetadata: repos.appMetadata,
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
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

async function seedPhase4Data(repos: ReturnType<typeof createDexieRepositories>) {
  const resource: CanonicalResource = {
    id: 'res-asepsie',
    slug: 'asepsie-base',
    kind: 'LESSON',
    title: { fr: 'Asepsie des soins', ar: 'تعقيم الرعاية' },
    summary: { fr: 'Bonnes pratiques locales.' },
    learningObjectives: [{ fr: 'Appliquer les règles d’asepsie.' }],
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

  const hiddenResource: CanonicalResource = {
    ...resource,
    id: 'res-suspended',
    slug: 'asepsie-suspendue',
    status: 'SUSPENDED',
  };

  const content: ResourceContent = {
    resourceId: 'res-asepsie',
    version: '1.0.0',
    locale: 'fr',
    sections: [
      {
        id: 'sec-1',
        heading: 'Principes',
        bodyMarkdown: 'Friction **hydro-alcoolique** recommandée.',
        order: 1,
      },
    ],
    references: [],
    keyTakeaways: ['Hygiène des mains avant tout geste.'],
    updatedAt: NOW,
  };

  const path: LearningPath = {
    id: 'path-asepsie',
    slug: 'parcours-asepsie',
    title: { fr: 'Parcours Asepsie' },
    summary: { fr: 'Parcours complet.' },
    learningObjectives: [{ fr: 'Maîtriser le socle.' }],
    completionCriteria: { minRequiredResourceRatio: 1 },
    domainIds: ['dom-1'],
    competencyIds: [],
    items: [{ resourceId: 'res-asepsie', order: 1, requirement: 'REQUIRED' }],
    estimatedMinutes: 15,
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };

  const assessment: AssessmentDefinition = {
    id: 'assess-mcq',
    resourceId: 'res-asepsie',
    learningPathId: 'path-asepsie',
    format: 'MCQ',
    title: { fr: 'QCM Asepsie' },
    instructions: { fr: 'Sélectionnez la réponse correcte.' },
    passingScorePercent: 80,
    isCertifying: false,
    questions: [
      {
        id: 'q-1',
        prompt: { fr: 'Quelle durée pour la friction SHA ?' },
        options: [
          { id: 'opt-1', label: { fr: '20 à 30 secondes' } },
          { id: 'opt-2', label: { fr: '3 secondes' } },
        ],
        correctOptionIds: ['opt-1'],
        rationale: { fr: 'Une friction complète dure 20 à 30 secondes.' },
      },
    ],
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
  };

  const hiddenAssessment: AssessmentDefinition = {
    ...assessment,
    id: 'assess-draft',
    status: 'DRAFT',
  };

  await repos.catalog.saveResource(resource);
  await repos.catalog.saveResource(hiddenResource);
  await repos.catalog.saveResourceContent(content);
  await repos.catalog.saveLearningPath(path);
  await repos.catalog.saveAssessment(assessment);
  await repos.catalog.saveAssessment(hiddenAssessment);
}

describe('Phase 4 LocalApplicationService — Assessments, Recommendations & Search', () => {
  it('persists formative assessment attempts, updates IN_PROGRESS without certifying completion (BR-13), and propagates IndexedDB errors (D-23)', async () => {
    const { db, repos, service } = createTestContext('assessments');
    await seedPhase4Data(repos);

    const overviewBefore = await service.getAssessmentsOverview();
    expect(overviewBefore.hasAssessments).toBe(true);
    expect(overviewBefore.assessments.map((item) => item.assessment.id)).toEqual(['assess-mcq']);

    const failedEval = await service.submitAssessmentAttempt({
      assessmentId: 'assess-mcq',
      answers: [{ questionId: 'q-1', selectedOptionIds: ['opt-2'] }],
    });
    expect(failedEval.attempt.scorePercent).toBe(0);
    expect(failedEval.attempt.passedFormativeThreshold).toBe(false);
    expect(failedEval.attempt.isCertifying).toBe(false);

    const readerData = await service.getResourceReaderData('res-asepsie', 'path-asepsie');
    expect(readerData?.progress.status).toBe('IN_PROGRESS');
    expect(readerData?.linkedAssessments.map((a) => a.id)).toEqual(['assess-mcq']);

    vi.spyOn(db.assessment_attempts, 'put').mockRejectedValueOnce(
      new Error('QuotaExceededError'),
    );
    await expect(
      service.submitAssessmentAttempt({
        assessmentId: 'assess-mcq',
        answers: [{ questionId: 'q-1', selectedOptionIds: ['opt-1'] }],
      }),
    ).rejects.toMatchObject({ code: 'STORAGE_WRITE_ERROR' });
  });

  it('persists dismissed recommendations in app_metadata with BR-12 reversibility and backup roundtrip', async () => {
    const { repos, service } = createTestContext('recommendations');
    await seedPhase4Data(repos);

    const home1 = await service.getHomeOverview('2026-W50');
    expect(home1.recommendations).toHaveLength(1);
    const recId = home1.recommendations[0]!.recommendation.id;

    await service.dismissRecommendation(recId);
    const homeDismissed = await service.getHomeOverview('2026-W50');
    expect(homeDismissed.recommendations).toHaveLength(0);
    expect(homeDismissed.dismissedRecommendations.map((r) => r.recommendation.id)).toEqual([recId]);

    const exported = await service.exportBackupJson();
    await repos.backup.clearAllData();
    await service.importBackupJson(exported.json, 'REPLACE');
    const homeRestoredBackup = await service.getHomeOverview('2026-W50');
    expect(homeRestoredBackup.dismissedRecommendations.map((r) => r.recommendation.id)).toEqual([
      recId,
    ]);

    await service.restoreRecommendation(recId);
    const homeRestored = await service.getHomeOverview('2026-W50');
    expect(homeRestored.recommendations.map((r) => r.recommendation.id)).toEqual([recId]);
    expect(homeRestored.dismissedRecommendations).toHaveLength(0);
  });

  it('builds local search corpus excluding hidden statuses and including resource contents and personal notes', async () => {
    const { repos, service } = createTestContext('search');
    await seedPhase4Data(repos);

    await service.savePersonalNote({
      resourceId: 'res-asepsie',
      body: 'Note anonymisée sur la friction.',
    });

    const corpus = await service.getLocalSearchCorpus();
    expect(corpus.resources.map((r) => r.id)).toEqual(['res-asepsie']);
    expect(corpus.assessments.map((a) => a.id)).toEqual(['assess-mcq']);
    expect(corpus.resourceContents).toHaveLength(1);
    expect(corpus.notes).toHaveLength(1);
  });
});
