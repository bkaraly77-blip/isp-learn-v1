import { describe, expect, it } from 'vitest';
import {
  ASSESSMENT_FORMATS,
  IspLearnError,
  computeLocalRecommendations,
  computeLearningPathProgress,
  computeResourceProgress,
  evaluateFormativeAssessment,
  normalizeSearchText,
  searchLocalCorpus,
  validateRecommendationExplainability,
  type AssessmentAttempt,
  type AssessmentDefinition,
  type CanonicalResource,
  type LearningPath,
  type LocalSearchCorpus,
  type WeeklyPlanItem,
} from './index';

const NOW = '2026-12-10T12:00:00.000Z';

function makeResource(overrides: Partial<CanonicalResource> & { id: string }): CanonicalResource {
  return {
    slug: overrides.id,
    kind: 'LESSON',
    title: { fr: `Ressource ${overrides.id}`, ar: `مورد ${overrides.id}` },
    summary: { fr: 'Résumé pédagogique.' },
    learningObjectives: [{ fr: 'Objectif 1' }],
    domainIds: ['dom-1'],
    competencyIds: [],
    estimatedMinutes: 15,
    status: 'PUBLISHED',
    version: '1.0.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
    ...overrides,
  };
}

function makeAssessment(
  format: AssessmentDefinition['format'],
  overrides: Partial<AssessmentDefinition> = {},
): AssessmentDefinition {
  return {
    id: `assess-${format.toLowerCase()}`,
    resourceId: 'res-1',
    format,
    title: { fr: `Évaluation ${format}`, ar: `تقييم ${format}` },
    instructions: { fr: 'Consignes formatives.' },
    passingScorePercent: 75,
    isCertifying: false,
    questions: [
      {
        id: 'q-1',
        prompt: { fr: 'Question unique' },
        options: [
          { id: 'a', label: { fr: 'Bonne réponse' } },
          { id: 'b', label: { fr: 'Distributeur' } },
        ],
        correctOptionIds: ['a'],
        rationale: { fr: 'Explication Q1.' },
      },
      {
        id: 'q-2',
        prompt: { fr: 'Question multiple' },
        options: [
          { id: 'a', label: { fr: 'Option A' } },
          { id: 'b', label: { fr: 'Option B' } },
          { id: 'c', label: { fr: 'Option C' } },
        ],
        correctOptionIds: ['a', 'c'],
        rationale: { fr: 'Explication Q2.' },
      },
    ],
    status: 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
    ...overrides,
  };
}

describe('Phase 4 Domain — Formative Assessments (EVA-01, BR-13/14)', () => {
  it('supports all 4 EVA-01 formats deterministically without certification', () => {
    expect(ASSESSMENT_FORMATS).toEqual([
      'MCQ',
      'CASE_VIGNETTE',
      'FLASHCARD_SELF_CHECK',
      'CLINICAL_REASONING_SCENARIO',
    ]);

    for (const format of ASSESSMENT_FORMATS) {
      const assessment = makeAssessment(format);
      const perfect = evaluateFormativeAssessment(
        assessment,
        [
          { questionId: 'q-1', selectedOptionIds: ['a', 'a', 'unknown-id'] },
          { questionId: 'q-2', selectedOptionIds: ['c', 'a'] },
        ],
        { attemptId: `att-${format}`, completedAt: NOW },
      );

      expect(perfect.correctCount).toBe(2);
      expect(perfect.totalQuestions).toBe(2);
      expect(perfect.attempt.scorePercent).toBe(100);
      expect(perfect.attempt.passedFormativeThreshold).toBe(true);
      expect(perfect.attempt.isCertifying).toBe(false);
      expect(perfect.questionResults[0]?.selectedOptionIds).toEqual(['a']);

      const partial = evaluateFormativeAssessment(
        assessment,
        [
          { questionId: 'q-1', selectedOptionIds: ['a'] },
          { questionId: 'q-2', selectedOptionIds: ['a'] },
        ],
        { attemptId: `att-partial-${format}`, completedAt: NOW },
      );

      expect(partial.correctCount).toBe(1);
      expect(partial.attempt.scorePercent).toBe(50);
      expect(partial.attempt.passedFormativeThreshold).toBe(false);
    }
  });

  it('rejects certifying assessments (BR-13) and empty question lists', () => {
    const certifying = {
      ...makeAssessment('MCQ'),
      isCertifying: true as unknown as false,
    };
    expect(() =>
      evaluateFormativeAssessment(certifying, [], { attemptId: 'att-1', completedAt: NOW }),
    ).toThrowError(IspLearnError);

    const emptyQuestions = makeAssessment('MCQ', { questions: [] });
    expect(() =>
      evaluateFormativeAssessment(emptyQuestions, [], { attemptId: 'att-2', completedAt: NOW }),
    ).toThrowError(IspLearnError);
  });
});

describe('Phase 4 Domain — Explainable Local Recommendations (BR-12, D-22)', () => {
  it('returns zero recommendations on empty catalog (D-22)', () => {
    const result = computeLocalRecommendations({
      weekIso: '2026-W50',
      paths: [],
      resources: [],
      weeklyPlanItems: [],
      assessments: [],
      attempts: [],
    });

    expect(result.active).toEqual([]);
    expect(result.dismissed).toEqual([]);
  });

  it('ranks recommendations strictly from real goals, progress, and formative attempts with reversible dismissal (BR-12)', () => {
    const resPlan = makeResource({ id: 'res-plan', title: { fr: 'Hygiène planifiée' } });
    const resInProgress = makeResource({ id: 'res-prog', title: { fr: 'Asepsie en cours' } });
    const resDone = makeResource({ id: 'res-done', title: { fr: 'Base terminée' } });
    const resRetry = makeResource({ id: 'res-retry', title: { fr: 'Surveillance à revoir' } });
    const resPathNext = makeResource({ id: 'res-path-next', title: { fr: 'Étape parcours' } });
    const resSuspended = makeResource({ id: 'res-susp', status: 'SUSPENDED' });

    const path: LearningPath = {
      id: 'path-1',
      slug: 'path-1',
      title: { fr: 'Parcours Soins' },
      summary: { fr: 'Résumé' },
      learningObjectives: [{ fr: 'Obj' }],
      completionCriteria: { minRequiredResourceRatio: 1 },
      domainIds: ['dom-1'],
      competencyIds: [],
      items: [
        { resourceId: 'res-done', order: 1, requirement: 'REQUIRED' },
        { resourceId: 'res-path-next', order: 2, requirement: 'REQUIRED' },
      ],
      estimatedMinutes: 30,
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: NOW,
    };

    const events = [
      {
        id: 'evt-done',
        resourceId: 'res-done',
        learningPathId: 'path-1',
        type: 'RESOURCE_COMPLETED' as const,
        occurredAt: NOW,
      },
      {
        id: 'evt-1',
        resourceId: 'res-prog',
        type: 'RESOURCE_STARTED' as const,
        occurredAt: NOW,
      },
    ];

    const resEntries = [resPlan, resInProgress, resDone, resRetry, resPathNext, resSuspended].map(
      (resource) => ({
        resource,
        progress: computeResourceProgress(resource.id, events, NOW),
      }),
    );

    const pathEntry = {
      path,
      progress: computeLearningPathProgress(path, events, NOW),
      items: [
        { item: path.items[0]!, resource: resDone, progress: resEntries[2]!.progress },
        { item: path.items[1]!, resource: resPathNext, progress: resEntries[4]!.progress },
      ],
    };

    const planItems: WeeklyPlanItem[] = [
      {
        id: 'wp-1',
        entryType: 'WEEKLY_PLAN',
        weekIso: '2026-W50',
        resourceId: 'res-plan',
        label: 'Session asepsie',
        plannedMinutes: 20,
        status: 'PLANNED',
        isOptional: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];

    const assessment = makeAssessment('MCQ', {
      id: 'assess-retry',
      resourceId: 'res-retry',
      passingScorePercent: 80,
    });
    const attempts: AssessmentAttempt[] = [
      {
        id: 'att-1',
        assessmentId: 'assess-retry',
        resourceId: 'res-retry',
        answers: [],
        scorePercent: 50,
        passedFormativeThreshold: false,
        isCertifying: false,
        completedAt: NOW,
      },
    ];

    const result = computeLocalRecommendations({
      weekIso: '2026-W50',
      paths: [pathEntry],
      resources: resEntries,
      weeklyPlanItems: planItems,
      assessments: [assessment],
      attempts,
    });

    expect(result.active.map((r) => r.reasonCode)).toEqual([
      'WEEKLY_PLAN_LINKED',
      'CONTINUE_IN_PROGRESS_RESOURCE',
      'ASSESSMENT_REINFORCEMENT',
      'NEXT_REQUIRED_IN_ACTIVE_PATH',
    ]);
    expect(result.active.some((r) => r.targetResourceId === 'res-susp')).toBe(false);

    for (const rec of result.active) {
      expect(validateRecommendationExplainability(rec).valid).toBe(true);
      expect(rec.evidence.fr.length).toBeGreaterThan(0);
    }

    const firstId = result.active[0]!.id;
    const afterDismiss = computeLocalRecommendations({
      weekIso: '2026-W50',
      paths: [pathEntry],
      resources: resEntries,
      weeklyPlanItems: planItems,
      assessments: [assessment],
      attempts,
      dismissedIds: [firstId],
    });

    expect(afterDismiss.active.some((r) => r.id === firstId)).toBe(false);
    expect(afterDismiss.dismissed.map((r) => r.id)).toEqual([firstId]);
  });
});

describe('Phase 4 Domain — Local Search (FR/AR, BR-15)', () => {
  it('normalizes FR accents and AR diacritics/alef forms and excludes hidden editorial statuses', () => {
    expect(normalizeSearchText('Précautions Éléments')).toBe('precautions elements');
    expect(normalizeSearchText('أَحْمَدُ إِسْعاف')).toBe('احمد اسعاف');

    const corpus: LocalSearchCorpus = {
      taxonomy: [
        {
          id: 'dom-1',
          kind: 'DOMAIN',
          code: 'DOM-01',
          title: { fr: 'Hygiène hospitalière', ar: 'النظافة الاستشفائية' },
          order: 1,
          updatedAt: NOW,
        },
      ],
      paths: [
        {
          id: 'path-pub',
          slug: 'path-pub',
          title: { fr: 'Parcours Précautions Standard', ar: 'مسار الاحتياطات القياسية' },
          summary: { fr: 'Prévention des infections.' },
          learningObjectives: [{ fr: 'Friction hydro-alcoolique.' }],
          completionCriteria: { minRequiredResourceRatio: 1 },
          domainIds: ['dom-1'],
          competencyIds: [],
          items: [],
          estimatedMinutes: 20,
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
      ],
      resources: [
        makeResource({
          id: 'res-visible',
          title: { fr: 'Hygiène des mains', ar: 'نظافة اليدين' },
          summary: { fr: 'Les 5 indications OMS.' },
        }),
        makeResource({
          id: 'res-hidden',
          title: { fr: 'Hygiène secrète suspendue' },
          status: 'SUSPENDED',
        }),
      ],
      resourceContents: [
        {
          resourceId: 'res-visible',
          version: '1.0.0',
          locale: 'fr',
          sections: [
            {
              id: 'sec-1',
              heading: 'Friction',
              bodyMarkdown: '**Solution hydro-alcoolique** pendant 30 secondes.',
              order: 1,
            },
          ],
          references: [],
          keyTakeaways: ['Protocole asepsie'],
          updatedAt: NOW,
        },
      ],
      assessments: [
        makeAssessment('MCQ', {
          id: 'assess-1',
          resourceId: 'res-visible',
          title: { fr: 'Quiz Hygiène', ar: 'اختبار النظافة' },
        }),
      ],
      notes: [
        {
          id: 'note-1',
          entryType: 'NOTE',
          resourceId: 'res-visible',
          body: 'Mémo personnel friction 30s.',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'note-hidden',
          entryType: 'NOTE',
          resourceId: 'res-hidden',
          body: 'Note sur ressource suspendue friction.',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    };

    const frResults = searchLocalCorpus('hygiene', corpus);
    expect(frResults.map((r) => r.id)).toContain('resource:res-visible');
    expect(frResults.map((r) => r.id)).toContain('assessment:assess-1');
    expect(frResults.map((r) => r.id)).not.toContain('resource:res-hidden');

    const arResults = searchLocalCorpus('نظافة اليدين', corpus, {
      kindFilter: 'RESOURCE',
      locale: 'ar',
    });
    expect(arResults.map((r) => r.id)).toEqual(['resource:res-visible']);

    const arAllResults = searchLocalCorpus('نظافة اليدين', corpus, { locale: 'ar' });
    expect(arAllResults.map((r) => r.id)).toEqual(['resource:res-visible', 'note:note-1']);

    const noteOnly = searchLocalCorpus('friction', corpus, { kindFilter: 'NOTE' });
    expect(noteOnly.map((r) => r.id)).toEqual(['note:note-1']);

    expect(searchLocalCorpus('   ', corpus)).toEqual([]);
  });
});
