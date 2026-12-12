import { ASSESSMENT_FORMATS } from './assessments';
import { detectPotentialPatientData } from './business-rules';
import type {
  AssessmentFormat,
  AssessmentQuestion,
  IsoDateTimeString,
  ResourceKind,
} from './entities';
import {
  canSubmitValidationTrack,
  hasPermission,
  type IspRole,
} from './rbac-audit';

export const EDITORIAL_STATUSES = [
  'DRAFT',
  'IN_REVIEW',
  'REVISION_REQUIRED',
  'READY_FOR_PUBLICATION',
  'PUBLISHED',
  'UPDATE_NEEDED',
  'SUSPENDED',
  'ARCHIVED',
] as const;

export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const REVIEW_TRACKS = ['SCIENTIFIC', 'PEDAGOGICAL'] as const;
export type ReviewTrack = (typeof REVIEW_TRACKS)[number];

/**
 * REJECTED is strictly a review outcome (ValidationReview), never a 9th status.
 */
export const REVIEW_OUTCOMES = ['APPROVED', 'REJECTED'] as const;
export type ReviewOutcome = (typeof REVIEW_OUTCOMES)[number];

export const REJECTION_TARGET_STATUSES = ['REVISION_REQUIRED', 'ARCHIVED'] as const;
export type RejectionTargetStatus = (typeof REJECTION_TARGET_STATUSES)[number];

export const REVIEWER_ACTOR_TYPES = [
  'HUMAN_REVIEWER',
  'AI_ASSISTANT',
  'N8N_AUTOMATION',
] as const;
export type ReviewerActorType = (typeof REVIEWER_ACTOR_TYPES)[number];

export interface ValidationReview {
  id: string;
  resourceId: string;
  version: string;
  track: ReviewTrack;
  outcome: ReviewOutcome;
  reviewerId: string;
  actorType: ReviewerActorType;
  reason?: string;
  recommendedTargetStatus?: RejectionTargetStatus;
  reviewedAt: string;
}

export interface EditorialTransitionContext {
  from: EditorialStatus;
  to: EditorialStatus;
  actorType?: ReviewerActorType;
  authorUserId?: string;
  reason?: string;
  reviews?: readonly ValidationReview[];
  version?: string;
  isNewVersion?: boolean;
  substantialModification?: boolean;
  noErrorVerified?: boolean;
}

export type EditorialTransitionResult =
  | {
      ok: true;
      from: EditorialStatus;
      to: EditorialStatus;
    }
  | {
      ok: false;
      from: EditorialStatus;
      to: EditorialStatus;
      code: string;
      message: string;
    };

export interface DualValidationResult {
  valid: boolean;
  missingTracks: ReviewTrack[];
  errors: string[];
}

export function isEditorialStatus(value: unknown): value is EditorialStatus {
  return (
    typeof value === 'string' && (EDITORIAL_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Learners only see PUBLISHED and UPDATE_NEEDED content.
 * SUSPENDED triggers immediate withdrawal from learner visibility.
 */
export function isVisibleToLearners(status: EditorialStatus): boolean {
  return status === 'PUBLISHED' || status === 'UPDATE_NEEDED';
}

/**
 * Published and archived versions are immutable in place (BR-09).
 */
export function canModifyPublishedVersionInPlace(status: EditorialStatus): boolean {
  return status !== 'PUBLISHED' && status !== 'ARCHIVED';
}

/**
 * Verifies BR-06 / BR-07 / BR-11: separate human scientific and pedagogical approvals
 * by two distinct reviewers (never self-validated by the resource author).
 */
export function hasDualValidation(
  reviews: readonly ValidationReview[],
  version?: string,
  options?: { authorUserId?: string },
): DualValidationResult {
  const relevantReviews = version
    ? reviews.filter((review) => review.version === version)
    : [...reviews];

  const errors: string[] = [];
  const nonHumanReviews = relevantReviews.filter(
    (review) => review.actorType !== 'HUMAN_REVIEWER',
  );
  if (nonHumanReviews.length > 0) {
    errors.push(
      'BR-11 : L’IA et l’automatisation n8n ne peuvent jamais valider ni publier seules.',
    );
  }

  const humanReviews = relevantReviews.filter(
    (review) => review.actorType === 'HUMAN_REVIEWER',
  );
  const rejectedReviews = humanReviews.filter((review) => review.outcome === 'REJECTED');
  if (rejectedReviews.length > 0) {
    errors.push(
      'Une revue humaine a retourné REJECTED : la ressource doit passer en REVISION_REQUIRED ou ARCHIVED.',
    );
  }

  const authorUserId = options?.authorUserId?.trim();
  const approvedByTrack: Record<ReviewTrack, ValidationReview[]> = {
    SCIENTIFIC: [],
    PEDAGOGICAL: [],
  };

  for (const review of humanReviews) {
    if (review.outcome !== 'APPROVED') {
      continue;
    }
    if (authorUserId && review.reviewerId === authorUserId) {
      errors.push(
        'BR-06 / BR-07 : L’auto-validation d’une ressource par son propre auteur est interdite.',
      );
      continue;
    }
    approvedByTrack[review.track].push(review);
  }

  const missingTracks = REVIEW_TRACKS.filter(
    (track) => approvedByTrack[track].length === 0,
  );
  if (missingTracks.length > 0) {
    errors.push(
      `BR-06 / BR-07 : Double validation requise, pistes manquantes : ${missingTracks.join(', ')}.`,
    );
  } else {
    const hasDistinctReviewerPair = approvedByTrack.SCIENTIFIC.some((sci) =>
      approvedByTrack.PEDAGOGICAL.some(
        (ped) =>
          sci.reviewerId.trim().length > 0 &&
          ped.reviewerId.trim().length > 0 &&
          sci.reviewerId !== ped.reviewerId,
      ),
    );
    if (!hasDistinctReviewerPair) {
      errors.push(
        'BR-06 / BR-07 : Les validations scientifique et pédagogique doivent être signées par deux relecteurs humains distincts.',
      );
    }
  }

  return {
    valid: errors.length === 0,
    missingTracks,
    errors,
  };
}

/**
 * Resolves a REJECTED review outcome into REVISION_REQUIRED or ARCHIVED with mandatory reason.
 */
export function resolveReviewRejection(
  review: ValidationReview,
  targetStatus: RejectionTargetStatus,
): EditorialTransitionResult {
  if (review.outcome !== 'REJECTED') {
    return {
      ok: false,
      from: 'IN_REVIEW',
      to: targetStatus,
      code: 'INVALID_REJECTION_OUTCOME',
      message: 'Seul un résultat de revue REJECTED peut déclencher cette redirection.',
    };
  }

  if (review.actorType !== 'HUMAN_REVIEWER') {
    return {
      ok: false,
      from: 'IN_REVIEW',
      to: targetStatus,
      code: 'NON_HUMAN_ACTOR_FORBIDDEN',
      message: 'BR-11 : Seul un relecteur humain peut rejeter une ressource.',
    };
  }

  if (targetStatus !== 'REVISION_REQUIRED' && targetStatus !== 'ARCHIVED') {
    return {
      ok: false,
      from: 'IN_REVIEW',
      to: targetStatus,
      code: 'INVALID_REJECTION_TARGET',
      message: 'Un rejet redirige uniquement vers REVISION_REQUIRED ou ARCHIVED.',
    };
  }

  if (!review.reason || review.reason.trim().length === 0) {
    return {
      ok: false,
      from: 'IN_REVIEW',
      to: targetStatus,
      code: 'MISSING_REJECTION_REASON',
      message: 'Un motif explicite est obligatoire lors d’un rejet éditorial.',
    };
  }

  return {
    ok: true,
    from: 'IN_REVIEW',
    to: targetStatus,
  };
}

function hasReason(reason?: string): boolean {
  return typeof reason === 'string' && reason.trim().length > 0;
}

function fail(
  from: EditorialStatus,
  to: EditorialStatus,
  code: string,
  message: string,
): EditorialTransitionResult {
  return { ok: false, from, to, code, message };
}

function ok(from: EditorialStatus, to: EditorialStatus): EditorialTransitionResult {
  return { ok: true, from, to };
}

/**
 * Validates editorial status transitions according to ISP-Learn v1.0 (8 statuses, BR-06..11).
 */
export function validateEditorialTransition(
  context: EditorialTransitionContext,
): EditorialTransitionResult {
  const {
    from,
    to,
    actorType = 'HUMAN_REVIEWER',
    authorUserId,
    reason,
    reviews = [],
    version,
    isNewVersion = false,
    substantialModification = false,
    noErrorVerified = false,
  } = context;

  if (from === to) {
    return fail(from, to, 'SELF_TRANSITION', 'La transition vers le même statut est interdite.');
  }

  if (
    actorType === 'N8N_AUTOMATION' &&
    (to === 'READY_FOR_PUBLICATION' ||
      to === 'PUBLISHED' ||
      to === 'UPDATE_NEEDED' ||
      to === 'SUSPENDED' ||
      to === 'ARCHIVED')
  ) {
    return fail(
      from,
      to,
      'NON_HUMAN_ACTOR_FORBIDDEN',
      'BR-11 : L’automatisation n8n est strictement bornée à DRAFT ou IN_REVIEW et ne peut jamais publier ni valider.',
    );
  }

  switch (from) {
    case 'DRAFT': {
      if (to === 'IN_REVIEW') {
        return ok(from, to);
      }
      if (to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(from, to, 'MISSING_REASON', 'Un motif est requis pour archiver un brouillon.');
      }
      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'IN_REVIEW': {
      if (actorType !== 'HUMAN_REVIEWER') {
        return fail(
          from,
          to,
          'NON_HUMAN_ACTOR_FORBIDDEN',
          'BR-11 : L’IA et n8n ne peuvent ni valider ni publier seuls.',
        );
      }

      if (to === 'READY_FOR_PUBLICATION') {
        const dual = hasDualValidation(reviews, version, { authorUserId });
        if (!dual.valid) {
          return fail(from, to, 'DUAL_VALIDATION_REQUIRED', dual.errors.join(' '));
        }
        return ok(from, to);
      }

      if (to === 'REVISION_REQUIRED' || to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(
              from,
              to,
              'MISSING_REASON',
              `Un motif obligatoire est requis pour passer de ${from} à ${to}.`,
            );
      }

      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'REVISION_REQUIRED': {
      if (to === 'DRAFT' || to === 'IN_REVIEW') {
        return ok(from, to);
      }
      if (to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(from, to, 'MISSING_REASON', 'Un motif obligatoire est requis pour archiver.');
      }
      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'READY_FOR_PUBLICATION': {
      if (to === 'PUBLISHED') {
        if (actorType !== 'HUMAN_REVIEWER') {
          return fail(
            from,
            to,
            'NON_HUMAN_ACTOR_FORBIDDEN',
            'BR-11 : La publication nécessite une action humaine explicite.',
          );
        }
        const dual = hasDualValidation(reviews, version, { authorUserId });
        if (!dual.valid) {
          return fail(from, to, 'DUAL_VALIDATION_REQUIRED', dual.errors.join(' '));
        }
        return ok(from, to);
      }

      if (to === 'REVISION_REQUIRED' || to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(
              from,
              to,
              'MISSING_REASON',
              `Un motif obligatoire est requis pour passer de ${from} à ${to}.`,
            );
      }

      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'PUBLISHED': {
      if (to === 'DRAFT') {
        if (!isNewVersion) {
          return fail(
            from,
            to,
            'PUBLISHED_VERSION_IMMUTABLE',
            'BR-09 : Une version publiée est immuable ; créez une nouvelle version DRAFT.',
          );
        }
        return ok(from, to);
      }

      if (to === 'UPDATE_NEEDED' || to === 'SUSPENDED' || to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(
              from,
              to,
              'MISSING_REASON',
              `Un motif obligatoire est requis pour passer de ${from} à ${to}.`,
            );
      }

      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'UPDATE_NEEDED': {
      if (to === 'PUBLISHED') {
        if (actorType !== 'HUMAN_REVIEWER') {
          return fail(
            from,
            to,
            'NON_HUMAN_ACTOR_FORBIDDEN',
            'BR-11 : L’IA et n8n ne peuvent ni valider ni publier seuls.',
          );
        }
        if (substantialModification) {
          return fail(
            from,
            to,
            'REVALIDATION_REQUIRED',
            'BR-08 / BR-10 : Une modification substantielle exige une nouvelle version DRAFT et une revalidation complète.',
          );
        }
        return ok(from, to);
      }

      if (to === 'DRAFT') {
        if (!isNewVersion) {
          return fail(
            from,
            to,
            'NEW_VERSION_REQUIRED',
            'BR-09 : Le retour en DRAFT doit créer une nouvelle version distincte.',
          );
        }
        return ok(from, to);
      }

      if (to === 'SUSPENDED' || to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(
              from,
              to,
              'MISSING_REASON',
              `Un motif obligatoire est requis pour passer de ${from} à ${to}.`,
            );
      }

      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'SUSPENDED': {
      if (to === 'PUBLISHED') {
        if (actorType !== 'HUMAN_REVIEWER') {
          return fail(
            from,
            to,
            'NON_HUMAN_ACTOR_FORBIDDEN',
            'BR-11 : Seul un humain peut lever une suspension.',
          );
        }
        if (!noErrorVerified) {
          return fail(
            from,
            to,
            'ERROR_FREE_VERIFICATION_REQUIRED',
            'Le retour direct de SUSPENDED vers PUBLISHED exige la vérification d’absence d’erreur ; sinon, créez une nouvelle version DRAFT.',
          );
        }
        return ok(from, to);
      }

      if (to === 'DRAFT') {
        if (!isNewVersion) {
          return fail(
            from,
            to,
            'NEW_VERSION_REQUIRED',
            'Après suspension avec correction, une nouvelle version DRAFT avec revalidation est obligatoire.',
          );
        }
        return ok(from, to);
      }

      if (to === 'ARCHIVED') {
        return hasReason(reason)
          ? ok(from, to)
          : fail(from, to, 'MISSING_REASON', 'Un motif obligatoire est requis pour archiver.');
      }

      return fail(from, to, 'FORBIDDEN_TRANSITION', `Transition ${from} -> ${to} non autorisée.`);
    }

    case 'ARCHIVED': {
      return fail(
        from,
        to,
        'TERMINAL_STATUS',
        'ARCHIVED est un statut terminal : aucune transition sortante n’est autorisée.',
      );
    }
  }
}

export interface EditorialResourceRecord {
  id: string;
  canonicalSlug: string;
  version: string;
  kind: ResourceKind;
  titleFr: string;
  titleAr?: string;
  summaryFr: string;
  summaryAr?: string;
  bodyMarkdownFr?: string;
  bodyMarkdownAr?: string;
  domainIds?: string[];
  status: EditorialStatus;
  statusReason?: string;
  authorUserId: string;
  nonClinicalDisclaimer: true;
  containsRealPatientData: false;
  publishedAt?: IsoDateTimeString;
  createdAt: IsoDateTimeString;
  updatedAt: IsoDateTimeString;
}

export interface EditorialDraftInput {
  canonicalSlug: string;
  version: string;
  kind: ResourceKind;
  titleFr: string;
  titleAr?: string;
  summaryFr: string;
  summaryAr?: string;
  bodyMarkdownFr?: string;
  bodyMarkdownAr?: string;
  domainIds?: string[];
  nonClinicalDisclaimer: boolean;
  containsRealPatientData: boolean;
}

/**
 * Normalizes editorial domain / hospital service IDs by trimming, dropping blanks,
 * and deduplicating while preserving selection order.
 */
export function normalizeEditorialDomainIds(domainIds?: readonly string[]): string[] {
  if (!Array.isArray(domainIds)) {
    return [];
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of domainIds) {
    if (typeof raw !== 'string') {
      continue;
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    normalized.push(trimmed);
  }
  return normalized;
}

export interface EditorialDraftValidationResult {
  valid: boolean;
  errors: string[];
  patientDataRuleCodes: string[];
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i;

/**
 * Validates editorial draft metadata and content against D-02 and D-18 / BR-15 before persistence or submission.
 */
export function validateEditorialDraftInput(
  input: EditorialDraftInput,
): EditorialDraftValidationResult {
  const errors: string[] = [];
  const patientDataRuleCodes = new Set<string>();

  if (input.nonClinicalDisclaimer !== true) {
    errors.push('D-02 : La confirmation du caractère strictement non clinique est obligatoire.');
  }

  if (input.containsRealPatientData !== false) {
    errors.push('D-18 / BR-15 : Aucune donnée patient réelle n’est autorisée.');
    patientDataRuleCodes.add('EXPLICIT_PATIENT_DATA_FLAG');
  }

  const trimmedSlug = input.canonicalSlug.trim();
  if (!SLUG_PATTERN.test(trimmedSlug) || trimmedSlug.length > 120) {
    errors.push(
      'Le slug canonique doit contenir uniquement des lettres minuscules, chiffres et tirets (1 à 120 caractères).',
    );
  }

  const trimmedVersion = input.version.trim();
  if (!VERSION_PATTERN.test(trimmedVersion) || trimmedVersion.length > 32) {
    errors.push('La version éditoriale doit respecter le format sémantique (ex. 1.0.0).');
  }

  if (input.titleFr.trim().length === 0 || input.titleFr.trim().length > 240) {
    errors.push('Le titre en français est obligatoire (1 à 240 caractères).');
  }

  if (input.summaryFr.trim().length === 0) {
    errors.push('Le résumé pédagogique en français est obligatoire.');
  }

  const textFields: readonly [string, string | undefined][] = [
    ['canonicalSlug', input.canonicalSlug],
    ['titleFr', input.titleFr],
    ['titleAr', input.titleAr],
    ['summaryFr', input.summaryFr],
    ['summaryAr', input.summaryAr],
    ['bodyMarkdownFr', input.bodyMarkdownFr],
    ['bodyMarkdownAr', input.bodyMarkdownAr],
  ];

  for (const [fieldName, value] of textFields) {
    if (!value || value.trim().length === 0) {
      continue;
    }
    const scan = detectPotentialPatientData(value, `editorial.${fieldName}`);
    if (!scan.safe) {
      for (const finding of scan.findings) {
        patientDataRuleCodes.add(finding.rule);
      }
      errors.push(
        `D-18 / BR-15 : Identifiant patient potentiel détecté dans ${fieldName} (${scan.findings.map((f) => f.rule).join(', ')}).`,
      );
    }
  }

  for (const domainId of normalizeEditorialDomainIds(input.domainIds)) {
    const scan = detectPotentialPatientData(domainId, 'editorial.domainIds');
    if (!scan.safe) {
      for (const finding of scan.findings) {
        patientDataRuleCodes.add(finding.rule);
      }
      errors.push(
        `D-18 / BR-15 : Identifiant patient potentiel détecté dans domainIds (${scan.findings.map((f) => f.rule).join(', ')}).`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    patientDataRuleCodes: [...patientDataRuleCodes],
  };
}

export interface ReviewSubmissionValidationInput {
  resource: Pick<EditorialResourceRecord, 'id' | 'version' | 'status' | 'authorUserId'>;
  track: ReviewTrack;
  outcome: ReviewOutcome;
  reviewerId: string;
  actorRoles: readonly IspRole[];
  actorType?: ReviewerActorType;
  reason?: string;
  recommendedTargetStatus?: RejectionTargetStatus;
}

/**
 * Validates a human validation review submission (BR-06, BR-07, BR-11, D-18).
 */
export function validateReviewSubmission(
  input: ReviewSubmissionValidationInput,
): DualValidationResult {
  const errors: string[] = [];
  const actorType = input.actorType ?? 'HUMAN_REVIEWER';

  if (actorType !== 'HUMAN_REVIEWER') {
    errors.push('BR-11 : Seul un relecteur humain peut soumettre une revue de validation.');
  }

  if (!canSubmitValidationTrack(input.actorRoles, input.track)) {
    errors.push(
      `BR-06 / BR-07 : Rôle insuffisant pour la piste de relecture ${input.track}.`,
    );
  }

  if (input.resource.status !== 'IN_REVIEW') {
    errors.push(
      'Une revue de validation ne peut être enregistrée que lorsque la ressource est au statut IN_REVIEW.',
    );
  }

  if (input.reviewerId.trim().length === 0) {
    errors.push('L’identifiant du relecteur est obligatoire.');
  } else if (input.reviewerId === input.resource.authorUserId) {
    errors.push(
      'BR-06 / BR-07 : L’auteur d’une ressource ne peut pas auto-valider son propre contenu.',
    );
  }

  if (input.outcome === 'REJECTED') {
    if (!input.reason || input.reason.trim().length === 0) {
      errors.push('Un motif explicite est obligatoire lors d’un rejet éditorial.');
    }
    if (
      input.recommendedTargetStatus &&
      input.recommendedTargetStatus !== 'REVISION_REQUIRED' &&
      input.recommendedTargetStatus !== 'ARCHIVED'
    ) {
      errors.push('Un rejet redirige uniquement vers REVISION_REQUIRED ou ARCHIVED.');
    }
  }

  if (input.reason && input.reason.trim().length > 0) {
    const scan = detectPotentialPatientData(input.reason, 'review.reason');
    if (!scan.safe) {
      errors.push(
        `D-18 / BR-15 : Donnée potentiellement identifiante interdite dans le commentaire de revue (${scan.findings.map((f) => f.rule).join(', ')}).`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    missingTracks: [],
    errors,
  };
}

/**
 * Enforces BR-09 immutability and role ownership before editing an editorial draft.
 */
export function assertCanEditEditorialResource(
  resource: Pick<EditorialResourceRecord, 'status' | 'authorUserId'>,
  actorUserId: string,
  actorRoles: readonly IspRole[],
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (!canModifyPublishedVersionInPlace(resource.status)) {
    return {
      allowed: false,
      code: 'PUBLISHED_VERSION_IMMUTABLE',
      message:
        'BR-09 : Une version publiée ou archivée est immuable ; créez une nouvelle version brouillon.',
    };
  }

  if (hasPermission(actorRoles, 'MANAGE_EDITORIAL_PUBLICATION')) {
    return { allowed: true };
  }

  if (
    hasPermission(actorRoles, 'CREATE_EDIT_OWN_DRAFT') &&
    resource.authorUserId === actorUserId &&
    (resource.status === 'DRAFT' || resource.status === 'REVISION_REQUIRED')
  ) {
    return { allowed: true };
  }

  return {
    allowed: false,
    code: 'UNAUTHORIZED_ROLE',
    message:
      'Seul l’auteur (en statut DRAFT ou REVISION_REQUIRED) ou le responsable éditorial peut modifier ce brouillon.',
  };
}

/**
 * Suggests the next semantic minor version when branching from an immutable PUBLISHED resource (BR-09).
 */
export function suggestNextEditorialVersion(currentVersion: string): string {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[a-z0-9.-]+)?$/i.exec(currentVersion.trim());
  if (!match) {
    return '1.1.0';
  }
  const major = Number.parseInt(match[1] ?? '1', 10);
  const minor = Number.parseInt(match[2] ?? '0', 10);
  return `${major}.${minor + 1}.0`;
}

export interface EditorialAssessmentRecord {
  id: string;
  resourceId?: string;
  learningPathId?: string;
  format: AssessmentFormat;
  titleFr: string;
  titleAr?: string;
  instructionsFr: string;
  instructionsAr?: string;
  passingScorePercent: number;
  questions: AssessmentQuestion[];
  status: EditorialStatus;
  version: string;
  updatedAt: IsoDateTimeString;
}

export interface EditorialAssessmentUpdateInput {
  format: AssessmentFormat;
  titleFr: string;
  titleAr?: string;
  instructionsFr: string;
  instructionsAr?: string;
  passingScorePercent: number;
  questions: AssessmentQuestion[];
  version: string;
}

export interface EditorialAssessmentValidationResult {
  valid: boolean;
  errors: string[];
  patientDataRuleCodes: string[];
}

function scanEditorialAssessmentTextField(
  fieldName: string,
  value: string | undefined,
  errors: string[],
  patientDataRuleCodes: Set<string>,
): void {
  if (!value || value.trim().length === 0) {
    return;
  }
  const scan = detectPotentialPatientData(value, `editorialAssessment.${fieldName}`);
  if (!scan.safe) {
    for (const finding of scan.findings) {
      patientDataRuleCodes.add(finding.rule);
    }
    errors.push(
      `D-18 / BR-15 : Identifiant patient potentiel détecté dans ${fieldName} (${scan.findings.map((f) => f.rule).join(', ')}).`,
    );
  }
}

/**
 * Validates linked editorial assessment metadata, questions, and D-18 / BR-15 compliance.
 */
export function validateEditorialAssessmentInput(
  input: EditorialAssessmentUpdateInput,
): EditorialAssessmentValidationResult {
  const errors: string[] = [];
  const patientDataRuleCodes = new Set<string>();

  if (!(ASSESSMENT_FORMATS as readonly string[]).includes(input.format)) {
    errors.push('Le format d’évaluation formative est invalide.');
  }

  const trimmedVersion = input.version.trim();
  if (!VERSION_PATTERN.test(trimmedVersion) || trimmedVersion.length > 32) {
    errors.push('La version de l’évaluation doit respecter le format sémantique (ex. 1.0.0).');
  }

  const trimmedTitleFr = input.titleFr.trim();
  if (trimmedTitleFr.length === 0 || trimmedTitleFr.length > 240) {
    errors.push('Le titre en français de l’évaluation est obligatoire (1 à 240 caractères).');
  }

  if (input.instructionsFr.trim().length === 0) {
    errors.push('Les consignes en français de l’évaluation sont obligatoires.');
  }

  if (
    !Number.isFinite(input.passingScorePercent) ||
    input.passingScorePercent < 0 ||
    input.passingScorePercent > 100
  ) {
    errors.push('Le seuil de réussite formatif doit être compris entre 0 et 100 %.');
  }

  scanEditorialAssessmentTextField('titleFr', input.titleFr, errors, patientDataRuleCodes);
  scanEditorialAssessmentTextField('titleAr', input.titleAr, errors, patientDataRuleCodes);
  scanEditorialAssessmentTextField(
    'instructionsFr',
    input.instructionsFr,
    errors,
    patientDataRuleCodes,
  );
  scanEditorialAssessmentTextField(
    'instructionsAr',
    input.instructionsAr,
    errors,
    patientDataRuleCodes,
  );

  input.questions.forEach((question, qIndex) => {
    const qPrefix = `questions[${qIndex}]`;
    if (question.id.trim().length === 0) {
      errors.push(`Question ${qIndex + 1} : identifiant manquant.`);
    }
    if (question.prompt.fr.trim().length === 0) {
      errors.push(`Question ${qIndex + 1} : l’énoncé en français est obligatoire.`);
    }
    if (question.rationale.fr.trim().length === 0) {
      errors.push(`Question ${qIndex + 1} : la justification en français est obligatoire.`);
    }
    if (question.options.length === 0) {
      errors.push(`Question ${qIndex + 1} : au moins une proposition de réponse est requise.`);
    }

    const optionIds = new Set<string>();
    question.options.forEach((option, oIndex) => {
      if (option.id.trim().length === 0) {
        errors.push(`Question ${qIndex + 1}, option ${oIndex + 1} : identifiant manquant.`);
      } else {
        optionIds.add(option.id);
      }
      if (option.label.fr.trim().length === 0) {
        errors.push(`Question ${qIndex + 1}, option ${oIndex + 1} : libellé FR obligatoire.`);
      }
      scanEditorialAssessmentTextField(
        `${qPrefix}.options[${oIndex}].label.fr`,
        option.label.fr,
        errors,
        patientDataRuleCodes,
      );
      scanEditorialAssessmentTextField(
        `${qPrefix}.options[${oIndex}].label.ar`,
        option.label.ar,
        errors,
        patientDataRuleCodes,
      );
    });

    if (question.correctOptionIds.length === 0) {
      errors.push(`Question ${qIndex + 1} : au moins une bonne réponse est requise.`);
    } else {
      for (const correctId of question.correctOptionIds) {
        if (!optionIds.has(correctId)) {
          errors.push(
            `Question ${qIndex + 1} : l’identifiant correct "${correctId}" ne correspond à aucune option.`,
          );
        }
      }
    }

    scanEditorialAssessmentTextField(
      `${qPrefix}.prompt.fr`,
      question.prompt.fr,
      errors,
      patientDataRuleCodes,
    );
    scanEditorialAssessmentTextField(
      `${qPrefix}.prompt.ar`,
      question.prompt.ar,
      errors,
      patientDataRuleCodes,
    );
    scanEditorialAssessmentTextField(
      `${qPrefix}.rationale.fr`,
      question.rationale.fr,
      errors,
      patientDataRuleCodes,
    );
    scanEditorialAssessmentTextField(
      `${qPrefix}.rationale.ar`,
      question.rationale.ar,
      errors,
      patientDataRuleCodes,
    );
  });

  return {
    valid: errors.length === 0,
    errors,
    patientDataRuleCodes: [...patientDataRuleCodes],
  };
}

const ALLOWED_ASSESSMENT_TRANSITIONS: Readonly<
  Record<EditorialStatus, readonly EditorialStatus[]>
> = {
  DRAFT: ['IN_REVIEW', 'ARCHIVED'],
  IN_REVIEW: [
    'PUBLISHED',
    'READY_FOR_PUBLICATION',
    'REVISION_REQUIRED',
    'SUSPENDED',
    'ARCHIVED',
  ],
  REVISION_REQUIRED: ['DRAFT', 'IN_REVIEW', 'ARCHIVED'],
  READY_FOR_PUBLICATION: ['PUBLISHED', 'REVISION_REQUIRED', 'SUSPENDED', 'ARCHIVED'],
  PUBLISHED: ['UPDATE_NEEDED', 'SUSPENDED', 'ARCHIVED'],
  UPDATE_NEEDED: ['PUBLISHED', 'SUSPENDED', 'ARCHIVED'],
  SUSPENDED: ['PUBLISHED', 'DRAFT', 'ARCHIVED'],
  ARCHIVED: [],
};

/**
 * Validates editorial status transitions for linked formative assessments (DRAFT -> IN_REVIEW -> PUBLISHED / SUSPENDED).
 */
export function validateEditorialAssessmentTransition(
  from: EditorialStatus,
  to: EditorialStatus,
): EditorialTransitionResult {
  if (from === to) {
    return fail(
      from,
      to,
      'SELF_TRANSITION',
      'La transition vers le même statut est interdite.',
    );
  }
  if (from === 'ARCHIVED') {
    return fail(
      from,
      to,
      'TERMINAL_STATUS',
      'ARCHIVED est un statut terminal : aucune transition sortante n’est autorisée.',
    );
  }
  if (!ALLOWED_ASSESSMENT_TRANSITIONS[from].includes(to)) {
    return fail(
      from,
      to,
      'FORBIDDEN_TRANSITION',
      `Transition d’évaluation ${from} -> ${to} non autorisée.`,
    );
  }
  return ok(from, to);
}

/**
 * Enforces BR-09 immutability and RBAC permissions before editing a linked editorial assessment.
 */
export function assertCanEditEditorialAssessment(
  assessment: Pick<EditorialAssessmentRecord, 'status'>,
  actorRoles: readonly IspRole[],
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (!canModifyPublishedVersionInPlace(assessment.status)) {
    return {
      allowed: false,
      code: 'PUBLISHED_VERSION_IMMUTABLE',
      message:
        'BR-09 : Une évaluation publiée ou archivée est immuable en place.',
    };
  }

  if (hasPermission(actorRoles, 'MANAGE_EDITORIAL_PUBLICATION')) {
    return { allowed: true };
  }

  if (
    hasPermission(actorRoles, 'CREATE_EDIT_OWN_DRAFT') &&
    (assessment.status === 'DRAFT' || assessment.status === 'REVISION_REQUIRED')
  ) {
    return { allowed: true };
  }

  return {
    allowed: false,
    code: 'UNAUTHORIZED_ROLE',
    message:
      'Seul un auteur (en statut DRAFT ou REVISION_REQUIRED) ou le responsable éditorial peut modifier cette évaluation.',
  };
}

/**
 * Enforces RBAC role rules on linked assessment lifecycle transitions (RESPONSABLE_EDITORIAL / ADMINISTRATEUR can publish).
 */
export function assertCanTransitionEditorialAssessment(
  from: EditorialStatus,
  to: EditorialStatus,
  actorRoles: readonly IspRole[],
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (to === 'IN_REVIEW') {
    if (
      hasPermission(actorRoles, 'MANAGE_EDITORIAL_PUBLICATION') ||
      (hasPermission(actorRoles, 'SUBMIT_FOR_REVIEW') &&
        (from === 'DRAFT' || from === 'REVISION_REQUIRED'))
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      code: 'UNAUTHORIZED_ROLE',
      message: 'Permission SUBMIT_FOR_REVIEW requise pour soumettre cette évaluation en relecture.',
    };
  }

  if (to === 'DRAFT') {
    if (
      hasPermission(actorRoles, 'MANAGE_EDITORIAL_PUBLICATION') ||
      (hasPermission(actorRoles, 'CREATE_EDIT_OWN_DRAFT') && from === 'REVISION_REQUIRED')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      code: 'UNAUTHORIZED_ROLE',
      message: 'Rôle insuffisant pour repasser cette évaluation en brouillon.',
    };
  }

  if (to === 'SUSPENDED') {
    if (hasPermission(actorRoles, 'SUSPEND_PUBLISHED_CONTENT')) {
      return { allowed: true };
    }
    return {
      allowed: false,
      code: 'UNAUTHORIZED_ROLE',
      message:
        'Seul le responsable éditorial ou l’administrateur peut suspendre une évaluation.',
    };
  }

  if (
    to === 'PUBLISHED' ||
    to === 'READY_FOR_PUBLICATION' ||
    to === 'REVISION_REQUIRED' ||
    to === 'UPDATE_NEEDED' ||
    to === 'ARCHIVED'
  ) {
    if (hasPermission(actorRoles, 'MANAGE_EDITORIAL_PUBLICATION')) {
      return { allowed: true };
    }
    return {
      allowed: false,
      code: 'UNAUTHORIZED_ROLE',
      message:
        'Seul le responsable éditorial ou l’administrateur peut publier ou exécuter cette transition sur l’évaluation.',
    };
  }

  return {
    allowed: false,
    code: 'UNAUTHORIZED_ROLE',
    message: 'Rôle insuffisant pour cette transition d’évaluation.',
  };
}
