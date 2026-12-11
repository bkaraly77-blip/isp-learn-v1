import { describe, expect, it } from 'vitest';
import {
  ALLOWED_EDITORIAL_MEDIA_MIME_TYPES,
  EDITORIAL_MEDIA_BUCKET,
  EDITORIAL_STATUSES,
  assertCanEditEditorialAssessment,
  assertCanEditEditorialResource,
  assertCanTransitionEditorialAssessment,
  buildEditorialMediaStoragePath,
  canAccessAdminConsole,
  canAccessEditorialWorkspace,
  canManageEditorialMedia,
  hasDualValidation,
  sanitizeMediaFileName,
  suggestNextEditorialVersion,
  validateEditorialAssessmentInput,
  validateEditorialAssessmentTransition,
  validateEditorialDraftInput,
  validateEditorialMediaUpload,
  validateEditorialTransition,
  validateReviewSubmission,
  type EditorialAssessmentUpdateInput,
  type ValidationReview,
} from './index';

const NOW = '2026-12-10T14:00:00.000Z';

function makeReview(overrides: Partial<ValidationReview> = {}): ValidationReview {
  return {
    id: 'rev-1',
    resourceId: 'res-1',
    version: '1.0.0',
    track: 'SCIENTIFIC',
    outcome: 'APPROVED',
    reviewerId: 'reviewer-sci-1',
    actorType: 'HUMAN_REVIEWER',
    reviewedAt: NOW,
    ...overrides,
  };
}

describe('Phase 5 Domain — Editorial Workflow (8 Statuses, BR-06/07, BR-09, D-02, D-18)', () => {
  it('enforces dual validation by two distinct human reviewers and rejects self-validation', () => {
    const sameReviewerBothTracks = [
      makeReview({ track: 'SCIENTIFIC', reviewerId: 'reviewer-shared' }),
      makeReview({ id: 'rev-2', track: 'PEDAGOGICAL', reviewerId: 'reviewer-shared' }),
    ];

    const sameActorResult = hasDualValidation(sameReviewerBothTracks, '1.0.0');
    expect(sameActorResult.valid).toBe(false);
    expect(sameActorResult.errors.join(' ')).toMatch(/deux relecteurs humains distincts/i);

    const selfValidated = [
      makeReview({ track: 'SCIENTIFIC', reviewerId: 'author-1' }),
      makeReview({ id: 'rev-2', track: 'PEDAGOGICAL', reviewerId: 'reviewer-ped-1' }),
    ];
    const selfCheck = hasDualValidation(selfValidated, '1.0.0', { authorUserId: 'author-1' });
    expect(selfCheck.valid).toBe(false);
    expect(selfCheck.errors.join(' ')).toMatch(/auto-validation/i);

    const distinctValid = [
      makeReview({ track: 'SCIENTIFIC', reviewerId: 'reviewer-sci-1' }),
      makeReview({ id: 'rev-2', track: 'PEDAGOGICAL', reviewerId: 'reviewer-ped-1' }),
    ];
    expect(hasDualValidation(distinctValid, '1.0.0', { authorUserId: 'author-1' }).valid).toBe(
      true,
    );

    const reviewSelfSubmission = validateReviewSubmission({
      resource: {
        id: 'res-1',
        version: '1.0.0',
        status: 'IN_REVIEW',
        authorUserId: 'author-1',
      },
      track: 'SCIENTIFIC',
      outcome: 'APPROVED',
      reviewerId: 'author-1',
      actorRoles: ['RELECTEUR_SCIENTIFIQUE'],
    });
    expect(reviewSelfSubmission.valid).toBe(false);

    const wrongTrackSubmission = validateReviewSubmission({
      resource: {
        id: 'res-1',
        version: '1.0.0',
        status: 'IN_REVIEW',
        authorUserId: 'author-1',
      },
      track: 'SCIENTIFIC',
      outcome: 'APPROVED',
      reviewerId: 'reviewer-ped-1',
      actorRoles: ['RELECTEUR_PEDAGOGIQUE'],
    });
    expect(wrongTrackSubmission.valid).toBe(false);
  });

  it('enforces all 8 statuses, rapid SUSPENDED / UPDATE_NEEDED transitions, and BR-09 immutability', () => {
    expect(EDITORIAL_STATUSES).toHaveLength(8);

    expect(
      validateEditorialTransition({
        from: 'PUBLISHED',
        to: 'SUSPENDED',
        reason: 'Alerte éditoriale urgente sur schéma.',
      }).ok,
    ).toBe(true);

    expect(
      validateEditorialTransition({
        from: 'PUBLISHED',
        to: 'UPDATE_NEEDED',
        reason: 'Nouvelle recommandation MSP 2026.',
      }).ok,
    ).toBe(true);

    expect(
      validateEditorialTransition({
        from: 'PUBLISHED',
        to: 'SUSPENDED',
        reason: '   ',
      }).ok,
    ).toBe(false);

    expect(
      assertCanEditEditorialResource(
        { status: 'PUBLISHED', authorUserId: 'author-1' },
        'author-1',
        ['RESPONSABLE_EDITORIAL'],
      ).allowed,
    ).toBe(false);

    expect(
      assertCanEditEditorialResource(
        { status: 'ARCHIVED', authorUserId: 'author-1' },
        'admin-1',
        ['ADMINISTRATEUR'],
      ).allowed,
    ).toBe(false);

    expect(suggestNextEditorialVersion('1.2.4')).toBe('1.3.0');
  });

  it('blocks D-02 violations and D-18 / BR-15 real patient identifiers in editorial drafts', () => {
    const missingDisclaimer = validateEditorialDraftInput({
      canonicalSlug: 'asepsie-soins',
      version: '1.0.0',
      kind: 'PROCEDURE',
      titleFr: 'Asepsie des soins',
      summaryFr: 'Synthèse documentaire de formation continue.',
      nonClinicalDisclaimer: false,
      containsRealPatientData: false,
    });
    expect(missingDisclaimer.valid).toBe(false);

    const withNinAndPhone = validateEditorialDraftInput({
      canonicalSlug: 'cas-pediatrie',
      version: '1.0.0',
      kind: 'CASE_STUDY',
      titleFr: 'Cas pédagogique',
      summaryFr: 'Patient NIN 198816001234567890 joignable au 0550123456.',
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });
    expect(withNinAndPhone.valid).toBe(false);
    expect(withNinAndPhone.patientDataRuleCodes).toContain('ALGERIAN_NIN_18_DIGITS');
    expect(withNinAndPhone.patientDataRuleCodes).toContain('PHONE_NUMBER');

    const cleanDraft = validateEditorialDraftInput({
      canonicalSlug: 'friction-hydro-alcoolique',
      version: '1.0.0',
      kind: 'PROCEDURE',
      titleFr: 'Friction hydro-alcoolique',
      titleAr: 'فرك اليدين الكحولي',
      summaryFr: 'Étapes documentaires de la friction.',
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });
    expect(cleanDraft.valid).toBe(true);
  });

  it('enforces role helpers for editorial workspace, heavy media, and admin console', () => {
    expect(canAccessEditorialWorkspace(['APPRENANT'])).toBe(false);
    expect(canAccessEditorialWorkspace(['AUTEUR'])).toBe(true);
    expect(canAccessEditorialWorkspace(['RELECTEUR_SCIENTIFIQUE'])).toBe(true);
    expect(canAccessEditorialWorkspace(['RELECTEUR_PEDAGOGIQUE'])).toBe(true);

    expect(canManageEditorialMedia(['RELECTEUR_SCIENTIFIQUE'])).toBe(false);
    expect(canManageEditorialMedia(['AUTEUR'])).toBe(true);

    expect(canAccessAdminConsole(['APPRENANT'])).toBe(false);
    expect(canAccessAdminConsole(['AUTEUR'])).toBe(false);
    expect(canAccessAdminConsole(['RESPONSABLE_EDITORIAL'])).toBe(true);
    expect(canAccessAdminConsole(['ADMINISTRATEUR'])).toBe(true);
  });

  it('validates linked editorial assessments (D-18/BR-15, transitions & RBAC)', () => {
    const baseInput: EditorialAssessmentUpdateInput = {
      format: 'MCQ',
      titleFr: 'Évaluation : Hygiène des mains',
      titleAr: 'تقييم: نظافة اليدين',
      instructionsFr: 'Choisissez la bonne réponse.',
      instructionsAr: 'اختر الإجابة الصحيحة.',
      passingScorePercent: 70,
      version: '1.0.0',
      questions: [
        {
          id: 'q1',
          prompt: {
            fr: 'Quelle est la durée recommandée pour la FHA ?',
            ar: 'ما هي المدة الموصى بها للفرك الكحولي؟',
          },
          options: [
            { id: 'opt-a', label: { fr: '20 à 30 secondes', ar: '20 إلى 30 ثانية' } },
            { id: 'opt-b', label: { fr: '2 minutes', ar: 'دقيقتان' } },
          ],
          correctOptionIds: ['opt-a'],
          rationale: {
            fr: 'La friction dure 20 à 30 secondes.',
            ar: 'يستغرق الفرك من 20 إلى 30 ثانية.',
          },
        },
      ],
    };

    expect(validateEditorialAssessmentInput(baseInput).valid).toBe(true);

    const patientDataInQuestion = validateEditorialAssessmentInput({
      ...baseInput,
      questions: [
        {
          ...baseInput.questions[0],
          prompt: {
            fr: 'Dossier patient NIN 198816001234567890 : quelle conduite ?',
          },
        },
      ],
    });
    expect(patientDataInQuestion.valid).toBe(false);
    expect(patientDataInQuestion.patientDataRuleCodes).toContain('ALGERIAN_NIN_18_DIGITS');

    const patientDataInOption = validateEditorialAssessmentInput({
      ...baseInput,
      questions: [
        {
          ...baseInput.questions[0],
          options: [
            { id: 'opt-a', label: { fr: 'Appeler le 0550123456' } },
            { id: 'opt-b', label: { fr: 'Autre option' } },
          ],
        },
      ],
    });
    expect(patientDataInOption.valid).toBe(false);
    expect(patientDataInOption.patientDataRuleCodes).toContain('PHONE_NUMBER');

    expect(validateEditorialAssessmentTransition('DRAFT', 'IN_REVIEW').ok).toBe(true);
    expect(validateEditorialAssessmentTransition('IN_REVIEW', 'PUBLISHED').ok).toBe(true);
    expect(validateEditorialAssessmentTransition('PUBLISHED', 'SUSPENDED').ok).toBe(true);
    expect(validateEditorialAssessmentTransition('DRAFT', 'PUBLISHED').ok).toBe(false);
    expect(validateEditorialAssessmentTransition('ARCHIVED', 'DRAFT').ok).toBe(false);

    expect(assertCanEditEditorialAssessment({ status: 'DRAFT' }, ['AUTEUR']).allowed).toBe(true);
    expect(assertCanEditEditorialAssessment({ status: 'IN_REVIEW' }, ['AUTEUR']).allowed).toBe(
      false,
    );
    expect(
      assertCanEditEditorialAssessment({ status: 'IN_REVIEW' }, ['RESPONSABLE_EDITORIAL']).allowed,
    ).toBe(true);
    expect(
      assertCanEditEditorialAssessment({ status: 'PUBLISHED' }, ['ADMINISTRATEUR']).allowed,
    ).toBe(false);

    expect(
      assertCanTransitionEditorialAssessment('DRAFT', 'IN_REVIEW', ['AUTEUR']).allowed,
    ).toBe(true);
    expect(
      assertCanTransitionEditorialAssessment('IN_REVIEW', 'PUBLISHED', ['AUTEUR']).allowed,
    ).toBe(false);
    expect(
      assertCanTransitionEditorialAssessment('IN_REVIEW', 'PUBLISHED', ['RESPONSABLE_EDITORIAL'])
        .allowed,
    ).toBe(true);
    expect(
      assertCanTransitionEditorialAssessment('PUBLISHED', 'SUSPENDED', ['ADMINISTRATEUR'])
        .allowed,
    ).toBe(true);
  });
});

describe('Phase 5 Domain — Heavy P1 Media Validation (editorial-media.ts)', () => {
  it('validates MIME allowlist, size limits, extension match, alt text WCAG, BR-09, and D-18', () => {
    expect(EDITORIAL_MEDIA_BUCKET).toBe('editorial-media-p1');
    expect(ALLOWED_EDITORIAL_MEDIA_MIME_TYPES).toEqual([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
    ]);

    expect(sanitizeMediaFileName('../../etc/Fiche Asepsie.PDF')).toBe('fiche-asepsie.pdf');
    expect(
      buildEditorialMediaStoragePath({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        assetId: 'asset-1',
        fileName: 'Schema HD.png',
      }),
    ).toBe('resources/res-1/v1.0.0/asset-1-schema-hd.png');

    // Valid PDF
    expect(
      validateEditorialMediaUpload({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        resourceStatus: 'DRAFT',
        fileName: 'guide-asepsie.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2 * 1024 * 1024,
        titleFr: 'Guide complet asepsie',
        containsRealPatientData: false,
      }).valid,
    ).toBe(true);

    // Rejected SVG / scriptable MIME
    expect(
      validateEditorialMediaUpload({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        resourceStatus: 'DRAFT',
        fileName: 'schema.svg',
        mimeType: 'image/svg+xml',
        sizeBytes: 4096,
        titleFr: 'Schéma vectoriel',
        altTextFr: 'Description',
        containsRealPatientData: false,
      }).valid,
    ).toBe(false);

    // Oversized image (> 5 Mo)
    expect(
      validateEditorialMediaUpload({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        resourceStatus: 'DRAFT',
        fileName: 'schema.png',
        mimeType: 'image/png',
        sizeBytes: 6 * 1024 * 1024,
        titleFr: 'Schéma HD',
        altTextFr: 'Schéma des zones anatomiques.',
        containsRealPatientData: false,
      }).valid,
    ).toBe(false);

    // Missing alt text for image (WCAG 2.2 AA)
    expect(
      validateEditorialMediaUpload({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        resourceStatus: 'DRAFT',
        fileName: 'schema.webp',
        mimeType: 'image/webp',
        sizeBytes: 200_000,
        titleFr: 'Schéma HD',
        containsRealPatientData: false,
      }).valid,
    ).toBe(false);

    // Patient data detected in title / filename (D-18 / BR-15)
    const patientMedia = validateEditorialMediaUpload({
      resourceId: 'res-1',
      resourceVersion: '1.0.0',
      resourceStatus: 'DRAFT',
      fileName: 'dossier-patient-cnas-99887766.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 100_000,
      titleFr: 'Dossier patient : CNAS 123456789012',
      containsRealPatientData: false,
    });
    expect(patientMedia.valid).toBe(false);
    expect(patientMedia.patientDataRuleCodes.length).toBeGreaterThan(0);

    // Immutable PUBLISHED resource (BR-09)
    expect(
      validateEditorialMediaUpload({
        resourceId: 'res-1',
        resourceVersion: '1.0.0',
        resourceStatus: 'PUBLISHED',
        fileName: 'guide.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 100_000,
        titleFr: 'Guide officiel',
        containsRealPatientData: false,
      }).valid,
    ).toBe(false);
  });
});
