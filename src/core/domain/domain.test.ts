import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_STATUSES,
  IspLearnError,
  OFFICIAL_STORE_NAMES,
  assertCanonicalResourceUniqueness,
  assertNoPatientData,
  assertNonCertifyingAssessment,
  assertNonClinicalResource,
  canModifyPublishedVersionInPlace,
  canModifyOrSkipWeeklyPlanItem,
  computeLearningPathProgress,
  computeResourceProgress,
  computeWeeklyPlanSummary,
  createDefaultUserPreferences,
  createNonCertifyingAttestation,
  detectPotentialPatientData,
  hasDualValidation,
  isEditorialStatus,
  isVisibleToLearners,
  resolveReviewRejection,
  validateEditorialTransition,
  validateLearningPathDefinition,
  validateRecommendationExplainability,
  type CanonicalResource,
  type LearningEvent,
  type LearningPath,
  type ValidationReview,
  type WeeklyPlanItem,
} from './index';

const domainSources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-10T09:00:00.000Z';

function makeHumanReview(
  track: 'SCIENTIFIC' | 'PEDAGOGICAL',
  outcome: 'APPROVED' | 'REJECTED' = 'APPROVED',
  reason?: string,
): ValidationReview {
  return {
    id: `rev-${track}-${outcome}`,
    resourceId: 'res-1',
    version: '1.0.0',
    track,
    outcome,
    reviewerId: `reviewer-${track.toLowerCase()}`,
    actorType: 'HUMAN_REVIEWER',
    ...(reason ? { reason } : {}),
    reviewedAt: NOW,
  };
}

describe('Pure Domain Isolation Guard', () => {
  it('contains zero imports or references to browser, React, Dexie, or Zod', () => {
    const entries = Object.entries(domainSources);
    expect(entries.length).toBeGreaterThan(0);

    const forbiddenPatterns = [
      /\bfrom\s+['"]react['"]/,
      /\bfrom\s+['"]dexie['"]/,
      /\bfrom\s+['"]zod['"]/,
      /\bwindow\b/,
      /\blocalStorage\b/,
      /\bnavigator\b/,
      /\bfetch\s*\(/,
    ];

    for (const [file, content] of entries) {
      for (const pattern of forbiddenPatterns) {
        expect(content, `${file} matched forbidden pattern ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it('exposes the exact 14 official store names', () => {
    expect(OFFICIAL_STORE_NAMES).toEqual([
      'app_metadata',
      'user_preferences',
      'taxonomy_catalog',
      'learning_paths',
      'resources_catalog',
      'resource_contents',
      'assessments_catalog',
      'reading_positions',
      'learning_events',
      'progress_projections',
      'assessment_attempts',
      'favorites_and_plans',
      'watch_items_cache',
      'sync_outbox_meta',
    ]);
  });
});

describe('Editorial Cycle (8 Official Statuses & BR-06..11)', () => {
  it('defines exactly 8 statuses and excludes REJECTED as a status', () => {
    expect(EDITORIAL_STATUSES).toHaveLength(8);
    expect(EDITORIAL_STATUSES).toEqual([
      'DRAFT',
      'IN_REVIEW',
      'REVISION_REQUIRED',
      'READY_FOR_PUBLICATION',
      'PUBLISHED',
      'UPDATE_NEEDED',
      'SUSPENDED',
      'ARCHIVED',
    ]);
    expect(isEditorialStatus('PUBLISHED')).toBe(true);
    expect(isEditorialStatus('REJECTED')).toBe(false);
  });

  it('requires separate human scientific and pedagogical reviews before READY_FOR_PUBLICATION and PUBLISHED (BR-06, BR-07, BR-11)', () => {
    const onlyScientific = [makeHumanReview('SCIENTIFIC')];
    expect(hasDualValidation(onlyScientific, '1.0.0')).toMatchObject({
      valid: false,
      missingTracks: ['PEDAGOGICAL'],
    });

    const missingSecondTrack = validateEditorialTransition({
      from: 'IN_REVIEW',
      to: 'READY_FOR_PUBLICATION',
      reviews: onlyScientific,
      version: '1.0.0',
    });
    expect(missingSecondTrack.ok).toBe(false);

    const aiApproval: ValidationReview = {
      ...makeHumanReview('PEDAGOGICAL'),
      actorType: 'AI_ASSISTANT',
    };
    const withAiReview = validateEditorialTransition({
      from: 'IN_REVIEW',
      to: 'READY_FOR_PUBLICATION',
      reviews: [makeHumanReview('SCIENTIFIC'), aiApproval],
      version: '1.0.0',
    });
    expect(withAiReview.ok).toBe(false);

    const n8nPublish = validateEditorialTransition({
      from: 'READY_FOR_PUBLICATION',
      to: 'PUBLISHED',
      actorType: 'N8N_AUTOMATION',
      reviews: [makeHumanReview('SCIENTIFIC'), makeHumanReview('PEDAGOGICAL')],
      version: '1.0.0',
    });
    expect(n8nPublish.ok).toBe(false);

    const dualHuman = [makeHumanReview('SCIENTIFIC'), makeHumanReview('PEDAGOGICAL')];
    expect(
      validateEditorialTransition({
        from: 'IN_REVIEW',
        to: 'READY_FOR_PUBLICATION',
        reviews: dualHuman,
        version: '1.0.0',
      }).ok,
    ).toBe(true);

    expect(
      validateEditorialTransition({
        from: 'READY_FOR_PUBLICATION',
        to: 'PUBLISHED',
        reviews: dualHuman,
        version: '1.0.0',
      }).ok,
    ).toBe(true);
  });

  it('redirects REJECTED review outcome only to REVISION_REQUIRED or ARCHIVED with mandatory reason', () => {
    const rejectedWithoutReason = makeHumanReview('SCIENTIFIC', 'REJECTED', '   ');
    expect(resolveReviewRejection(rejectedWithoutReason, 'REVISION_REQUIRED').ok).toBe(false);

    const rejectedWithReason = makeHumanReview(
      'SCIENTIFIC',
      'REJECTED',
      'Référence clinique obsolète à actualiser.',
    );
    expect(resolveReviewRejection(rejectedWithReason, 'REVISION_REQUIRED')).toEqual({
      ok: true,
      from: 'IN_REVIEW',
      to: 'REVISION_REQUIRED',
    });
    expect(resolveReviewRejection(rejectedWithReason, 'ARCHIVED')).toEqual({
      ok: true,
      from: 'IN_REVIEW',
      to: 'ARCHIVED',
    });

    const nonHumanRejection: ValidationReview = {
      ...rejectedWithReason,
      actorType: 'AI_ASSISTANT',
    };
    expect(resolveReviewRejection(nonHumanRejection, 'REVISION_REQUIRED').ok).toBe(false);
  });

  it('enforces SUSPENDED learner withdrawal, conditional return to PUBLISHED, and PUBLISHED immutability (BR-08, BR-09, BR-10)', () => {
    expect(isVisibleToLearners('PUBLISHED')).toBe(true);
    expect(isVisibleToLearners('UPDATE_NEEDED')).toBe(true);
    expect(isVisibleToLearners('SUSPENDED')).toBe(false);
    expect(isVisibleToLearners('DRAFT')).toBe(false);

    expect(canModifyPublishedVersionInPlace('PUBLISHED')).toBe(false);
    expect(canModifyPublishedVersionInPlace('ARCHIVED')).toBe(false);
    expect(canModifyPublishedVersionInPlace('DRAFT')).toBe(true);

    // PUBLISHED -> DRAFT disallowed in place; allowed only as new version
    expect(
      validateEditorialTransition({
        from: 'PUBLISHED',
        to: 'DRAFT',
        isNewVersion: false,
      }).ok,
    ).toBe(false);
    expect(
      validateEditorialTransition({
        from: 'PUBLISHED',
        to: 'DRAFT',
        isNewVersion: true,
      }).ok,
    ).toBe(true);

    // SUSPENDED -> PUBLISHED requires explicit verification of no error
    expect(
      validateEditorialTransition({
        from: 'SUSPENDED',
        to: 'PUBLISHED',
        noErrorVerified: false,
      }).ok,
    ).toBe(false);
    expect(
      validateEditorialTransition({
        from: 'SUSPENDED',
        to: 'PUBLISHED',
        noErrorVerified: true,
      }).ok,
    ).toBe(true);

    // Substantial modification under UPDATE_NEEDED requires new DRAFT + revalidation
    expect(
      validateEditorialTransition({
        from: 'UPDATE_NEEDED',
        to: 'PUBLISHED',
        substantialModification: true,
      }).ok,
    ).toBe(false);
    expect(
      validateEditorialTransition({
        from: 'UPDATE_NEEDED',
        to: 'PUBLISHED',
        substantialModification: false,
      }).ok,
    ).toBe(true);

    // ARCHIVED is terminal
    expect(
      validateEditorialTransition({
        from: 'ARCHIVED',
        to: 'DRAFT',
        isNewVersion: true,
      }).ok,
    ).toBe(false);
  });
});

describe('Deterministic Progression Calculations (BR-01..05)', () => {
  it('computes resource progress deterministically regardless of event ordering and strictly without ReadingPosition (BR-04)', () => {
    const eventsUnordered: LearningEvent[] = [
      {
        id: 'evt-2',
        resourceId: 'res-a',
        type: 'RESOURCE_COMPLETED',
        occurredAt: '2026-12-10T08:15:00.000Z',
      },
      {
        id: 'evt-1',
        resourceId: 'res-a',
        type: 'RESOURCE_STARTED',
        occurredAt: '2026-12-10T08:05:00.000Z',
      },
    ];

    const completed = computeResourceProgress('res-a', eventsUnordered, NOW);
    expect(completed.status).toBe('COMPLETED');
    expect(completed.completionPercent).toBe(100);
    expect(completed.completedRequiredCount).toBe(1);
    expect(completed.lastActivityAt).toBe('2026-12-10T08:15:00.000Z');

    const withReset: LearningEvent[] = [
      ...eventsUnordered,
      {
        id: 'evt-3',
        resourceId: 'res-a',
        type: 'RESOURCE_RESET',
        occurredAt: '2026-12-10T08:30:00.000Z',
      },
    ];
    const resetProjection = computeResourceProgress('res-a', withReset, NOW);
    expect(resetProjection.status).toBe('NOT_STARTED');
    expect(resetProjection.completionPercent).toBe(0);
  });

  it('computes learning path progress with non-blocking optional items (BR-02, BR-03)', () => {
    const path: LearningPath = {
      id: 'path-1',
      slug: 'hygiene-hospitaliere',
      title: { fr: 'Hygiène hospitalière' },
      summary: { fr: 'Prévention des infections associées aux soins.' },
      learningObjectives: [{ fr: 'Maîtriser les précautions standard.' }],
      completionCriteria: { minRequiredResourceRatio: 1 },
      domainIds: ['dom-1'],
      competencyIds: ['comp-1'],
      items: [
        { resourceId: 'res-req-1', order: 1, requirement: 'REQUIRED' },
        { resourceId: 'res-req-2', order: 2, requirement: 'REQUIRED' },
        { resourceId: 'res-opt-1', order: 3, requirement: 'OPTIONAL' },
      ],
      estimatedMinutes: 45,
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: NOW,
    };

    const onlyOptionalStarted: LearningEvent[] = [
      {
        id: 'e-opt',
        resourceId: 'res-opt-1',
        learningPathId: 'path-1',
        type: 'RESOURCE_STARTED',
        occurredAt: '2026-12-10T08:00:00.000Z',
      },
    ];
    const p1 = computeLearningPathProgress(path, onlyOptionalStarted, NOW);
    expect(p1.status).toBe('IN_PROGRESS');
    expect(p1.completionPercent).toBe(0);
    expect(p1.totalRequiredCount).toBe(2);
    expect(p1.totalOptionalCount).toBe(1);

    const allRequiredDoneOptionalUntouched: LearningEvent[] = [
      {
        id: 'e-1',
        resourceId: 'res-req-1',
        type: 'RESOURCE_COMPLETED',
        occurredAt: '2026-12-10T08:10:00.000Z',
      },
      {
        id: 'e-2',
        resourceId: 'res-req-2',
        type: 'RESOURCE_COMPLETED',
        occurredAt: '2026-12-10T08:20:00.000Z',
      },
    ];
    const p2 = computeLearningPathProgress(path, allRequiredDoneOptionalUntouched, NOW);
    expect(p2.status).toBe('COMPLETED');
    expect(p2.completionPercent).toBe(100);
    expect(p2.completedRequiredCount).toBe(2);
    expect(p2.completedOptionalCount).toBe(0);
  });

  it('computes weekly plan summary without any overdue penalty (BR-05)', () => {
    const items: WeeklyPlanItem[] = [
      {
        id: 'wp-1',
        entryType: 'WEEKLY_PLAN',
        weekIso: '2026-W50',
        resourceId: 'res-1',
        label: 'Révision précautions standard',
        plannedMinutes: 20,
        status: 'DONE',
        isOptional: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'wp-2',
        entryType: 'WEEKLY_PLAN',
        weekIso: '2026-W50',
        resourceId: 'res-2',
        label: 'Lecture fiche cathéter',
        plannedMinutes: 15,
        status: 'SKIPPED',
        isOptional: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];

    expect(canModifyOrSkipWeeklyPlanItem(items[1])).toEqual({
      allowed: true,
      penalty: 0,
      hasOverduePenalty: false,
    });

    const summary = computeWeeklyPlanSummary(items, '2026-W50');
    expect(summary).toEqual({
      weekIso: '2026-W50',
      totalCount: 2,
      plannedCount: 0,
      doneCount: 1,
      skippedCount: 1,
      totalPlannedMinutes: 35,
      completedMinutes: 20,
      penaltyCount: 0,
      hasOverduePenalty: false,
    });
  });
});

describe('Business Rules (D-02, D-18 / BR-15, BR-01, BR-12..14)', () => {
  it('defaults search history to disabled and language to fr (D-18 / BR-15 / C-10)', () => {
    const prefs = createDefaultUserPreferences(NOW);
    expect(prefs).toEqual({
      id: 'default',
      language: 'fr',
      theme: 'system',
      fontScale: 'md',
      reducedMotionOverride: false,
      searchHistoryEnabled: false,
      onboardingCompleted: false,
      updatedAt: NOW,
    });
  });

  it('blocks real patient identifiers while permitting anonymized clinical education notes (D-18 / BR-15)', () => {
    const safeText =
      'Cas fictif anonymisé : patiente adulte, TA 140/90 mmHg, surveillance infirmière post-opératoire.';
    expect(detectPotentialPatientData(safeText, 'note')).toEqual({
      safe: true,
      findings: [],
    });
    expect(() => assertNoPatientData(safeText, 'note')).not.toThrow();

    const withNin = 'Vérifier dossier NIN 198816001234567890 avant sortie.';
    expect(() => assertNoPatientData(withNin, 'note')).toThrowError(IspLearnError);

    const withPhone = 'Appeler la famille au 0551 23 45 67';
    expect(detectPotentialPatientData(withPhone, 'note').safe).toBe(false);

    const withPatientLabel = 'Nom du patient: Benali Ahmed, chambre 4';
    expect(detectPotentialPatientData(withPatientLabel, 'note').safe).toBe(false);

    const withArabicMarker = 'اسم المريض: فلان بن فلان';
    expect(detectPotentialPatientData(withArabicMarker, 'note').safe).toBe(false);

    const withEmail = 'Envoyer bilan à contact.patient@example.dz';
    expect(detectPotentialPatientData(withEmail, 'note').safe).toBe(false);
  });

  it('enforces canonical resource uniqueness (BR-01), non-clinical disclaimers (D-02), and non-certifying attestations (BR-13/14)', () => {
    const baseResource: CanonicalResource = {
      id: 'res-1',
      slug: 'asepsie-soins',
      kind: 'PROCEDURE',
      title: { fr: 'Asepsie des soins' },
      summary: { fr: 'Procédure pédagogique standard.' },
      learningObjectives: [{ fr: 'Identifier les étapes clés.' }],
      domainIds: ['dom-1'],
      competencyIds: ['comp-1'],
      estimatedMinutes: 15,
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    };

    expect(() => assertNonClinicalResource(baseResource)).not.toThrow();
    expect(() =>
      assertCanonicalResourceUniqueness([baseResource, { ...baseResource, id: 'res-2' }]),
    ).toThrowError(IspLearnError);

    const invalidPath: LearningPath = {
      id: 'path-dup',
      slug: 'dup',
      title: { fr: 'Parcours test' },
      summary: { fr: 'Résumé' },
      learningObjectives: [],
      completionCriteria: { minRequiredResourceRatio: 1 },
      domainIds: ['dom-1'],
      competencyIds: ['comp-1'],
      items: [
        { resourceId: 'res-1', order: 1, requirement: 'REQUIRED' },
        { resourceId: 'res-1', order: 2, requirement: 'OPTIONAL' },
      ],
      estimatedMinutes: 10,
      status: 'DRAFT',
      version: '1.0.0',
      updatedAt: NOW,
    };
    expect(validateLearningPathDefinition(invalidPath).valid).toBe(false);

    assertNonCertifyingAssessment({ isCertifying: false });
    const attestation = createNonCertifyingAttestation('att-1', 'path-1', NOW);
    expect(attestation.isCertifying).toBe(false);
    expect(attestation.disclaimer).toContain('non certifiante');

    expect(
      validateRecommendationExplainability({
        id: 'rec-1',
        targetResourceId: 'res-1',
        reasonCode: 'GAP_HYGIENE',
        explanation: { fr: 'Complète votre parcours Hygiène hospitalière.' },
        dismissible: true,
        reversible: true,
      }).valid,
    ).toBe(true);
  });
});
