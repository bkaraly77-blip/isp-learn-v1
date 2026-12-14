import { describe, expect, it } from 'vitest';
import { buildExpressReviewQuestions } from './assessments';
import type { AssessmentDefinition, CanonicalResource, LearningPath } from './entities';

const NOW = '2026-12-14T10:00:00.000Z';

function makeResource(id: string, domainIds: string[]): CanonicalResource {
  return {
    id,
    slug: `slug-${id}`,
    kind: 'LESSON',
    title: { fr: `Ressource ${id}` },
    summary: { fr: 'Résumé' },
    learningObjectives: [{ fr: 'Objectif' }],
    domainIds,
    competencyIds: [],
    estimatedMinutes: 10,
    status: 'PUBLISHED',
    version: '1.0.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };
}

function makeAssessment(
  id: string,
  opts: Partial<AssessmentDefinition> & {
    questions: AssessmentDefinition['questions'];
  },
): AssessmentDefinition {
  return {
    id,
    format: opts.format ?? 'MCQ',
    title: opts.title ?? { fr: `Éval ${id}`, ar: `تقييم ${id}` },
    instructions: opts.instructions ?? { fr: 'Consignes' },
    passingScorePercent: opts.passingScorePercent ?? 50,
    isCertifying: false,
    status: opts.status ?? 'PUBLISHED',
    version: '1.0.0',
    updatedAt: NOW,
    ...opts,
  };
}

function makeQuestion(id: string, promptFr: string, multi = false) {
  return {
    id,
    prompt: { fr: promptFr, ar: `سؤال ${id}` },
    options: [
      { id: `${id}-a`, label: { fr: 'Option A', ar: 'خيار أ' } },
      { id: `${id}-b`, label: { fr: 'Option B', ar: 'خيار ب' } },
    ],
    correctOptionIds: multi ? [`${id}-a`, `${id}-b`] : [`${id}-a`],
    rationale: { fr: `Justification ${id}`, ar: `تعليل ${id}` },
  };
}

describe('buildExpressReviewQuestions', () => {
  it('retourne [] pour un catalogue vide ou count <= 0', () => {
    expect(buildExpressReviewQuestions([], null, [], 3)).toEqual([]);
    expect(
      buildExpressReviewQuestions(
        [makeAssessment('a1', { resourceId: 'r1', questions: [makeQuestion('q1', 'Q1 ?')] })],
        null,
        [makeResource('r1', ['dom-urgences'])],
        0,
      ),
    ).toEqual([]);
  });

  it('priorise les questions du service épinglé (QCM/vignette choix unique d’abord) puis complète à 3', () => {
    const resources = [
      makeResource('r-cardio', ['dom-cardiologie']),
      makeResource('r-umc', ['dom-urgences']),
    ];

    const assessments: AssessmentDefinition[] = [
      makeAssessment('a-cardio-1', {
        resourceId: 'r-cardio',
        format: 'MCQ',
        questions: [
          makeQuestion('q-c1', 'Question Cardio 1 ?'),
          makeQuestion('q-c2', 'Question Cardio 2 ?'),
          makeQuestion('q-c3', 'Question Cardio 3 ?'),
        ],
      }),
      makeAssessment('a-umc-1', {
        resourceId: 'r-umc',
        format: 'CASE_VIGNETTE',
        questions: [makeQuestion('q-u1', 'Vignette UMC 1 ?')],
      }),
      makeAssessment('a-umc-2', {
        resourceId: 'r-umc',
        format: 'FLASHCARD_SELF_CHECK',
        questions: [makeQuestion('q-u2', 'Flashcard UMC 2 ?')],
      }),
    ];

    const picked = buildExpressReviewQuestions(assessments, 'dom-urgences', resources, 3);

    expect(picked).toHaveLength(3);
    // Both UMC items must be selected first, with vignette before flashcard
    expect(picked[0].id).toBe('a-umc-1::q-u1');
    expect(picked[1].id).toBe('a-umc-2::q-u2');
    // Third item comes from the remaining pool (Cardio)
    expect(picked[2].assessmentId).toBe('a-cardio-1');
  });

  it('résout aussi les services via learningPaths, ignore DRAFT/SUSPENDED et déduplique les prompts identiques', () => {
    const resources = [makeResource('r-other', ['dom-chirurgie'])];
    const paths: LearningPath[] = [
      {
        id: 'path-rea',
        slug: 'path-rea',
        title: { fr: 'Réanimation' },
        summary: { fr: 'Résumé' },
        learningObjectives: [{ fr: 'Obj' }],
        completionCriteria: { minRequiredResourceRatio: 1 },
        domainIds: ['dom-reanimation'],
        competencyIds: [],
        items: [],
        estimatedMinutes: 20,
        status: 'PUBLISHED',
        version: '1.0.0',
        updatedAt: NOW,
      },
    ];

    const assessments: AssessmentDefinition[] = [
      makeAssessment('a-draft', {
        status: 'DRAFT',
        learningPathId: 'path-rea',
        questions: [makeQuestion('q-draft', 'Question brouillon ?')],
      }),
      makeAssessment('a-rea', {
        learningPathId: 'path-rea',
        questions: [
          makeQuestion('q-r1', 'Question Réa unique ?'),
          makeQuestion('q-r2', 'question réa unique ?'), // duplicate prompt
        ],
      }),
      makeAssessment('a-chir', {
        resourceId: 'r-other',
        questions: [makeQuestion('q-ch1', 'Question Chirurgie ?')],
      }),
    ];

    const picked = buildExpressReviewQuestions(assessments, 'dom-reanimation', resources, 3, {
      learningPaths: paths,
    });

    expect(picked.map((item) => item.id)).toEqual(['a-rea::q-r1', 'a-chir::q-ch1']);
  });

  it('évite les questions déjà vues via excludeItemIds et complète proprement si le pool est petit', () => {
    const resources = [makeResource('r-umc', ['dom-urgences'])];
    const assessments: AssessmentDefinition[] = [
      makeAssessment('a-1', {
        resourceId: 'r-umc',
        questions: [
          makeQuestion('q1', 'Q1 ?'),
          makeQuestion('q2', 'Q2 ?'),
          makeQuestion('q3', 'Q3 ?'),
          makeQuestion('q4', 'Q4 ?'),
          makeQuestion('q5', 'Q5 ?'),
        ],
      }),
    ];

    const round1 = buildExpressReviewQuestions(assessments, 'dom-urgences', resources, 3, {
      seed: 1,
    });
    expect(round1).toHaveLength(3);

    const round2 = buildExpressReviewQuestions(assessments, 'dom-urgences', resources, 3, {
      excludeItemIds: round1.map((item) => item.id),
      seed: 2,
    });
    expect(round2).toHaveLength(3);

    const freshInRound2 = round2.filter((item) => !round1.some((prev) => prev.id === item.id));
    // There are 2 unseen items left in the 5-item pool, so both unseen items must appear before fallback
    expect(freshInRound2).toHaveLength(2);
    expect(new Set(round2.map((item) => item.id)).size).toBe(3);
  });
});
