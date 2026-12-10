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
 * Verifies BR-06 / BR-07 / BR-11: separate human scientific and pedagogical approvals.
 */
export function hasDualValidation(
  reviews: readonly ValidationReview[],
  version?: string,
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

  const approvedTracks = new Set<ReviewTrack>();
  for (const review of humanReviews) {
    if (review.outcome === 'APPROVED') {
      approvedTracks.add(review.track);
    }
  }

  const missingTracks = REVIEW_TRACKS.filter((track) => !approvedTracks.has(track));
  if (missingTracks.length > 0) {
    errors.push(
      `BR-06 / BR-07 : Double validation requise, pistes manquantes : ${missingTracks.join(', ')}.`,
    );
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
        const dual = hasDualValidation(reviews, version);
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
        const dual = hasDualValidation(reviews, version);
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
