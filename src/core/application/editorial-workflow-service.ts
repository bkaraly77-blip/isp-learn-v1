import {
  assertCanEditEditorialAssessment,
  assertCanEditEditorialResource,
  assertCanTransitionEditorialAssessment,
  canAccessEditorialWorkspace,
  canManageEditorialMedia,
  canModifyPublishedVersionInPlace,
  detectPotentialPatientData,
  hasPermission,
  isAllowedEditorialMediaMimeType,
  resolveReviewRejection,
  suggestNextEditorialVersion,
  validateEditorialAssessmentInput,
  validateEditorialAssessmentTransition,
  validateEditorialDraftInput,
  validateEditorialMediaUpload,
  validateEditorialTransition,
  validateReviewSubmission,
  type EditorialAssessmentRecord,
  type EditorialAssessmentUpdateInput,
  type EditorialDraftInput,
  type EditorialMediaAsset,
  type EditorialResourceRecord,
  type EditorialStatus,
  type IsoDateTimeString,
  type IspRole,
  type RejectionTargetStatus,
  type ReviewOutcome,
  type ReviewTrack,
  type ValidationReview,
} from '../domain';
import type {
  EditorialAdapterMode,
  EditorialPortResult,
  EditorialWorkflowPort,
} from './editorial-workflow-port';
import type {
  MediaPortResult,
  MediaStoragePort,
  SignedMediaUrlResult,
} from './media-storage-port';

export interface EditorialActorContext {
  userId: string;
  roles: readonly IspRole[];
}

export interface EditorialWorkflowServiceDeps {
  editorialPort: EditorialWorkflowPort;
  mediaPort: MediaStoragePort;
  isOnline?: () => boolean;
  now?: () => IsoDateTimeString;
}

export interface SubmitReviewCommand {
  resource: EditorialResourceRecord;
  track: ReviewTrack;
  outcome: ReviewOutcome;
  reason?: string;
  recommendedTargetStatus?: RejectionTargetStatus;
}

export interface TransitionStatusCommand {
  resource: EditorialResourceRecord;
  toStatus: EditorialStatus;
  reason?: string;
  noErrorVerified?: boolean;
  substantialModification?: boolean;
}

export interface TransitionAssessmentStatusCommand {
  assessment: EditorialAssessmentRecord;
  toStatus: EditorialStatus;
}

export interface UploadMediaCommand {
  resource: EditorialResourceRecord;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  content: Blob | ArrayBuffer | Uint8Array;
  titleFr: string;
  titleAr?: string;
  altTextFr?: string;
  altTextAr?: string;
  containsRealPatientData: boolean;
}

export interface EditorialWorkflowService {
  readonly mode: EditorialAdapterMode;
  listResources(
    actor: EditorialActorContext,
  ): Promise<EditorialPortResult<EditorialResourceRecord[]>>;
  listReviews(
    actor: EditorialActorContext,
    resourceId: string,
    version?: string,
  ): Promise<EditorialPortResult<ValidationReview[]>>;
  createDraft(
    actor: EditorialActorContext,
    input: EditorialDraftInput,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  updateDraft(
    actor: EditorialActorContext,
    resource: EditorialResourceRecord,
    input: EditorialDraftInput,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  submitForReview(
    actor: EditorialActorContext,
    resource: EditorialResourceRecord,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  submitReview(
    actor: EditorialActorContext,
    command: SubmitReviewCommand,
  ): Promise<EditorialPortResult<ValidationReview>>;
  transitionStatus(
    actor: EditorialActorContext,
    command: TransitionStatusCommand,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  createNewVersionFromPublished(
    actor: EditorialActorContext,
    sourceResource: EditorialResourceRecord,
    requestedVersion?: string,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  listAssessmentsForResource(
    actor: EditorialActorContext,
    resourceId: string,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord[]>>;
  updateAssessment(
    actor: EditorialActorContext,
    assessment: EditorialAssessmentRecord,
    input: EditorialAssessmentUpdateInput,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord>>;
  transitionAssessmentStatus(
    actor: EditorialActorContext,
    command: TransitionAssessmentStatusCommand,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord>>;
  listMediaAssets(
    actor: EditorialActorContext,
    resourceId: string,
    resourceVersion?: string,
  ): Promise<MediaPortResult<EditorialMediaAsset[]>>;
  uploadMediaAsset(
    actor: EditorialActorContext,
    command: UploadMediaCommand,
  ): Promise<MediaPortResult<EditorialMediaAsset>>;
  deleteMediaAsset(
    actor: EditorialActorContext,
    resource: EditorialResourceRecord,
    assetId: string,
  ): Promise<MediaPortResult<void>>;
  getSignedMediaUrl(
    actor: EditorialActorContext,
    storagePath: string,
  ): Promise<MediaPortResult<SignedMediaUrlResult>>;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function defaultNow(): IsoDateTimeString {
  return new Date().toISOString();
}

export function createEditorialWorkflowService(
  deps: EditorialWorkflowServiceDeps,
): EditorialWorkflowService {
  const isOnline = deps.isOnline ?? defaultIsOnline;
  const now = deps.now ?? defaultNow;

  function ensureEditorialPreconditions<T>(
    actor: EditorialActorContext,
  ): EditorialPortResult<T> | null {
    if (deps.editorialPort.mode === 'LOCAL_NOOP') {
      return {
        kind: 'NOT_CONFIGURED',
        message: 'Mode local uniquement : aucun serveur éditorial connecté n’est configuré.',
      };
    }
    if (!isOnline()) {
      return {
        kind: 'OFFLINE',
        message: 'Appareil hors ligne : l’espace éditorial nécessite une connexion réseau.',
      };
    }
    if (actor.userId.trim().length === 0) {
      return {
        kind: 'AUTH_REQUIRED',
        message: 'Connexion requise pour accéder à l’espace éditorial.',
      };
    }
    if (!canAccessEditorialWorkspace(actor.roles)) {
      return {
        kind: 'FORBIDDEN',
        message: 'Votre profil ne dispose pas d’un rôle éditorial autorisé.',
      };
    }
    return null;
  }

  function ensureMediaPreconditions<T>(
    actor: EditorialActorContext,
  ): MediaPortResult<T> | null {
    if (deps.mediaPort.mode === 'LOCAL_NOOP') {
      return {
        kind: 'NOT_CONFIGURED',
        message: 'Mode local uniquement : le stockage distant des médias P1 n’est pas configuré.',
      };
    }
    if (!isOnline()) {
      return {
        kind: 'OFFLINE',
        message: 'Appareil hors ligne : la gestion des médias lourds P1 nécessite une connexion.',
      };
    }
    if (actor.userId.trim().length === 0) {
      return {
        kind: 'AUTH_REQUIRED',
        message: 'Connexion requise pour accéder aux médias lourds P1.',
      };
    }
    if (!canAccessEditorialWorkspace(actor.roles)) {
      return {
        kind: 'FORBIDDEN',
        message: 'Rôle éditorial requis pour consulter ou gérer les médias P1.',
      };
    }
    return null;
  }

  return {
    mode: deps.editorialPort.mode,

    async listResources(actor) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord[]>(actor);
      if (guard) {
        return guard;
      }
      return deps.editorialPort.listResources();
    },

    async listReviews(actor, resourceId, version) {
      const guard = ensureEditorialPreconditions<ValidationReview[]>(actor);
      if (guard) {
        return guard;
      }
      return deps.editorialPort.listReviews(resourceId, version);
    },

    async createDraft(actor, input) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord>(actor);
      if (guard) {
        return guard;
      }
      if (!hasPermission(actor.roles, 'CREATE_EDIT_OWN_DRAFT')) {
        return {
          kind: 'FORBIDDEN',
          message: 'Seuls les auteurs, responsables éditoriaux et administrateurs peuvent créer un brouillon.',
        };
      }

      const validation = validateEditorialDraftInput(input);
      if (!validation.valid) {
        return {
          kind: 'ERROR',
          code:
            validation.patientDataRuleCodes.length > 0
              ? 'PATIENT_DATA_DETECTED'
              : 'VALIDATION_ERROR',
          message: validation.errors.join(' '),
        };
      }

      return deps.editorialPort.createDraft({
        ...input,
        authorUserId: actor.userId,
      });
    },

    async updateDraft(actor, resource, input) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord>(actor);
      if (guard) {
        return guard;
      }

      const editCheck = assertCanEditEditorialResource(resource, actor.userId, actor.roles);
      if (!editCheck.allowed) {
        return editCheck.code === 'UNAUTHORIZED_ROLE'
          ? { kind: 'FORBIDDEN', message: editCheck.message }
          : { kind: 'ERROR', code: editCheck.code, message: editCheck.message };
      }

      const validation = validateEditorialDraftInput(input);
      if (!validation.valid) {
        return {
          kind: 'ERROR',
          code:
            validation.patientDataRuleCodes.length > 0
              ? 'PATIENT_DATA_DETECTED'
              : 'VALIDATION_ERROR',
          message: validation.errors.join(' '),
        };
      }

      return deps.editorialPort.updateDraft({
        ...input,
        resourceId: resource.id,
      });
    },

    async submitForReview(actor, resource) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord>(actor);
      if (guard) {
        return guard;
      }
      if (!hasPermission(actor.roles, 'SUBMIT_FOR_REVIEW')) {
        return {
          kind: 'FORBIDDEN',
          message: 'Permission SUBMIT_FOR_REVIEW requise pour soumettre en relecture.',
        };
      }
      if (
        resource.authorUserId !== actor.userId &&
        !hasPermission(actor.roles, 'MANAGE_EDITORIAL_PUBLICATION')
      ) {
        return {
          kind: 'FORBIDDEN',
          message: 'Vous ne pouvez soumettre que vos propres brouillons.',
        };
      }

      const draftValidation = validateEditorialDraftInput({
        canonicalSlug: resource.canonicalSlug,
        version: resource.version,
        kind: resource.kind,
        titleFr: resource.titleFr,
        titleAr: resource.titleAr,
        summaryFr: resource.summaryFr,
        summaryAr: resource.summaryAr,
        bodyMarkdownFr: resource.bodyMarkdownFr,
        bodyMarkdownAr: resource.bodyMarkdownAr,
        ...(resource.domainIds ? { domainIds: resource.domainIds } : {}),
        nonClinicalDisclaimer: resource.nonClinicalDisclaimer,
        containsRealPatientData: resource.containsRealPatientData,
      });
      if (!draftValidation.valid) {
        return {
          kind: 'ERROR',
          code:
            draftValidation.patientDataRuleCodes.length > 0
              ? 'PATIENT_DATA_DETECTED'
              : 'VALIDATION_ERROR',
          message: draftValidation.errors.join(' '),
        };
      }

      const transition = validateEditorialTransition({
        from: resource.status,
        to: 'IN_REVIEW',
        actorType: 'HUMAN_REVIEWER',
      });
      if (!transition.ok) {
        return {
          kind: 'ERROR',
          code: transition.code,
          message: transition.message,
        };
      }

      return deps.editorialPort.transitionStatus({
        resourceId: resource.id,
        toStatus: 'IN_REVIEW',
      });
    },

    async submitReview(actor, command) {
      const guard = ensureEditorialPreconditions<ValidationReview>(actor);
      if (guard) {
        return guard;
      }

      const validation = validateReviewSubmission({
        resource: command.resource,
        track: command.track,
        outcome: command.outcome,
        reviewerId: actor.userId,
        actorRoles: actor.roles,
        actorType: 'HUMAN_REVIEWER',
        reason: command.reason,
        recommendedTargetStatus: command.recommendedTargetStatus,
      });

      if (!validation.valid) {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: validation.errors.join(' '),
        };
      }

      if (command.outcome === 'REJECTED') {
        const targetStatus = command.recommendedTargetStatus ?? 'REVISION_REQUIRED';
        const rejectionCheck = resolveReviewRejection(
          {
            id: 'pending-review',
            resourceId: command.resource.id,
            version: command.resource.version,
            track: command.track,
            outcome: 'REJECTED',
            reviewerId: actor.userId,
            actorType: 'HUMAN_REVIEWER',
            reason: command.reason,
            recommendedTargetStatus: targetStatus,
            reviewedAt: now(),
          },
          targetStatus,
        );
        if (!rejectionCheck.ok) {
          return {
            kind: 'ERROR',
            code: rejectionCheck.code,
            message: rejectionCheck.message,
          };
        }
      }

      const createdReview = await deps.editorialPort.submitReview({
        resourceId: command.resource.id,
        version: command.resource.version,
        track: command.track,
        outcome: command.outcome,
        reviewerId: actor.userId,
        ...(command.reason?.trim() ? { reason: command.reason.trim() } : {}),
        ...(command.outcome === 'REJECTED'
          ? {
              recommendedTargetStatus: command.recommendedTargetStatus ?? 'REVISION_REQUIRED',
            }
          : {}),
      });

      if (createdReview.kind === 'OK' && command.outcome === 'REJECTED') {
        const targetStatus = command.recommendedTargetStatus ?? 'REVISION_REQUIRED';
        await deps.editorialPort.transitionStatus({
          resourceId: command.resource.id,
          toStatus: targetStatus,
          reason: command.reason?.trim() ?? 'Révision demandée lors de la relecture.',
        });
      }

      return createdReview;
    },

    async transitionStatus(actor, command) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord>(actor);
      if (guard) {
        return guard;
      }

      const requiresSuspendPerm = command.toStatus === 'SUSPENDED';
      const requiresGovernancePerm =
        command.toStatus === 'READY_FOR_PUBLICATION' ||
        command.toStatus === 'PUBLISHED' ||
        command.toStatus === 'UPDATE_NEEDED' ||
        command.toStatus === 'ARCHIVED' ||
        command.toStatus === 'REVISION_REQUIRED';

      if (requiresSuspendPerm && !hasPermission(actor.roles, 'SUSPEND_PUBLISHED_CONTENT')) {
        return {
          kind: 'FORBIDDEN',
          message: 'Permission SUSPEND_PUBLISHED_CONTENT requise pour suspendre une ressource.',
        };
      }

      if (
        requiresGovernancePerm &&
        !hasPermission(actor.roles, 'MANAGE_EDITORIAL_PUBLICATION')
      ) {
        return {
          kind: 'FORBIDDEN',
          message: 'Seul le responsable éditorial ou l’administrateur peut exécuter cette transition.',
        };
      }

      if (command.reason && command.reason.trim().length > 0) {
        const scan = detectPotentialPatientData(command.reason, 'transition.reason');
        if (!scan.safe) {
          return {
            kind: 'ERROR',
            code: 'PATIENT_DATA_DETECTED',
            message:
              'D-18 / BR-15 : Donnée potentiellement identifiante interdite dans le motif de transition.',
          };
        }
      }

      let reviews: ValidationReview[] = [];
      if (
        command.toStatus === 'READY_FOR_PUBLICATION' ||
        command.toStatus === 'PUBLISHED'
      ) {
        const reviewsResult = await deps.editorialPort.listReviews(
          command.resource.id,
          command.resource.version,
        );
        if (reviewsResult.kind !== 'OK') {
          return reviewsResult;
        }
        reviews = reviewsResult.data;
      }

      const transition = validateEditorialTransition({
        from: command.resource.status,
        to: command.toStatus,
        actorType: 'HUMAN_REVIEWER',
        authorUserId: command.resource.authorUserId,
        reason: command.reason,
        reviews,
        version: command.resource.version,
        substantialModification: command.substantialModification,
        noErrorVerified: command.noErrorVerified,
      });

      if (!transition.ok) {
        return {
          kind: 'ERROR',
          code: transition.code,
          message: transition.message,
        };
      }

      return deps.editorialPort.transitionStatus({
        resourceId: command.resource.id,
        toStatus: command.toStatus,
        ...(command.reason?.trim() ? { reason: command.reason.trim() } : {}),
        ...(command.toStatus === 'PUBLISHED' && !command.resource.publishedAt
          ? { publishedAt: now() }
          : {}),
      });
    },

    async createNewVersionFromPublished(actor, sourceResource, requestedVersion) {
      const guard = ensureEditorialPreconditions<EditorialResourceRecord>(actor);
      if (guard) {
        return guard;
      }
      if (
        !hasPermission(actor.roles, 'CREATE_EDIT_OWN_DRAFT') &&
        !hasPermission(actor.roles, 'MANAGE_EDITORIAL_PUBLICATION')
      ) {
        return {
          kind: 'FORBIDDEN',
          message: 'Rôle éditorial insuffisant pour créer une nouvelle version brouillon.',
        };
      }

      const nextVersion =
        requestedVersion?.trim() || suggestNextEditorialVersion(sourceResource.version);

      const transition = validateEditorialTransition({
        from: sourceResource.status,
        to: 'DRAFT',
        actorType: 'HUMAN_REVIEWER',
        isNewVersion: true,
      });
      if (!transition.ok) {
        return {
          kind: 'ERROR',
          code: transition.code,
          message: transition.message,
        };
      }

      return deps.editorialPort.createNewVersionFromPublished({
        sourceResourceId: sourceResource.id,
        newVersion: nextVersion,
        authorUserId: actor.userId,
      });
    },

    async listAssessmentsForResource(actor, resourceId) {
      const guard = ensureEditorialPreconditions<EditorialAssessmentRecord[]>(actor);
      if (guard) {
        return guard;
      }
      if (resourceId.trim().length === 0) {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: 'L’identifiant de la ressource éditoriale est obligatoire.',
        };
      }
      return deps.editorialPort.listAssessmentsForResource(resourceId);
    },

    async updateAssessment(actor, assessment, input) {
      const guard = ensureEditorialPreconditions<EditorialAssessmentRecord>(actor);
      if (guard) {
        return guard;
      }

      const editCheck = assertCanEditEditorialAssessment(assessment, actor.roles);
      if (!editCheck.allowed) {
        return editCheck.code === 'UNAUTHORIZED_ROLE'
          ? { kind: 'FORBIDDEN', message: editCheck.message }
          : { kind: 'ERROR', code: editCheck.code, message: editCheck.message };
      }

      const validation = validateEditorialAssessmentInput(input);
      if (!validation.valid) {
        return {
          kind: 'ERROR',
          code:
            validation.patientDataRuleCodes.length > 0
              ? 'PATIENT_DATA_DETECTED'
              : 'VALIDATION_ERROR',
          message: validation.errors.join(' '),
        };
      }

      return deps.editorialPort.updateAssessment({
        ...input,
        assessmentId: assessment.id,
      });
    },

    async transitionAssessmentStatus(actor, command) {
      const guard = ensureEditorialPreconditions<EditorialAssessmentRecord>(actor);
      if (guard) {
        return guard;
      }

      const roleCheck = assertCanTransitionEditorialAssessment(
        command.assessment.status,
        command.toStatus,
        actor.roles,
      );
      if (!roleCheck.allowed) {
        return {
          kind: 'FORBIDDEN',
          message: roleCheck.message,
        };
      }

      const transition = validateEditorialAssessmentTransition(
        command.assessment.status,
        command.toStatus,
      );
      if (!transition.ok) {
        return {
          kind: 'ERROR',
          code: transition.code,
          message: transition.message,
        };
      }

      if (command.toStatus === 'IN_REVIEW' || command.toStatus === 'PUBLISHED') {
        const validation = validateEditorialAssessmentInput({
          format: command.assessment.format,
          titleFr: command.assessment.titleFr,
          ...(command.assessment.titleAr ? { titleAr: command.assessment.titleAr } : {}),
          instructionsFr: command.assessment.instructionsFr,
          ...(command.assessment.instructionsAr
            ? { instructionsAr: command.assessment.instructionsAr }
            : {}),
          passingScorePercent: command.assessment.passingScorePercent,
          questions: command.assessment.questions,
          version: command.assessment.version,
        });
        if (!validation.valid) {
          return {
            kind: 'ERROR',
            code:
              validation.patientDataRuleCodes.length > 0
                ? 'PATIENT_DATA_DETECTED'
                : 'VALIDATION_ERROR',
            message: validation.errors.join(' '),
          };
        }
        if (command.assessment.questions.length === 0) {
          return {
            kind: 'ERROR',
            code: 'VALIDATION_ERROR',
            message: 'Une évaluation QCM doit contenir au moins une question avant soumission ou publication.',
          };
        }
      }

      return deps.editorialPort.transitionAssessmentStatus({
        assessmentId: command.assessment.id,
        toStatus: command.toStatus,
      });
    },

    async listMediaAssets(actor, resourceId, resourceVersion) {
      const guard = ensureMediaPreconditions<EditorialMediaAsset[]>(actor);
      if (guard) {
        return guard;
      }
      return deps.mediaPort.listAssets(resourceId, resourceVersion);
    },

    async uploadMediaAsset(actor, command) {
      const guard = ensureMediaPreconditions<EditorialMediaAsset>(actor);
      if (guard) {
        return guard;
      }
      if (!canManageEditorialMedia(actor.roles)) {
        return {
          kind: 'FORBIDDEN',
          message: 'Rôle auteur ou responsable éditorial requis pour déposer un média P1.',
        };
      }

      const editCheck = assertCanEditEditorialResource(
        command.resource,
        actor.userId,
        actor.roles,
      );
      if (!editCheck.allowed) {
        return editCheck.code === 'UNAUTHORIZED_ROLE'
          ? { kind: 'FORBIDDEN', message: editCheck.message }
          : { kind: 'ERROR', code: editCheck.code, message: editCheck.message };
      }

      const validation = validateEditorialMediaUpload({
        resourceId: command.resource.id,
        resourceVersion: command.resource.version,
        resourceStatus: command.resource.status,
        fileName: command.fileName,
        mimeType: command.mimeType,
        sizeBytes: command.sizeBytes,
        titleFr: command.titleFr,
        titleAr: command.titleAr,
        altTextFr: command.altTextFr,
        altTextAr: command.altTextAr,
        containsRealPatientData: command.containsRealPatientData,
      });

      if (!validation.valid || !isAllowedEditorialMediaMimeType(command.mimeType)) {
        return {
          kind: 'ERROR',
          code:
            validation.patientDataRuleCodes.length > 0
              ? 'PATIENT_DATA_DETECTED'
              : 'MEDIA_VALIDATION_ERROR',
          message: validation.errors.join(' '),
        };
      }

      return deps.mediaPort.uploadAsset({
        resourceId: command.resource.id,
        resourceVersion: command.resource.version,
        fileName: command.fileName.trim(),
        mimeType: command.mimeType,
        sizeBytes: command.sizeBytes,
        content: command.content,
        titleFr: command.titleFr.trim(),
        ...(command.titleAr?.trim() ? { titleAr: command.titleAr.trim() } : {}),
        ...(command.altTextFr?.trim() ? { altTextFr: command.altTextFr.trim() } : {}),
        ...(command.altTextAr?.trim() ? { altTextAr: command.altTextAr.trim() } : {}),
        uploadedBy: actor.userId,
        containsRealPatientData: false,
      });
    },

    async deleteMediaAsset(actor, resource, assetId) {
      const guard = ensureMediaPreconditions<void>(actor);
      if (guard) {
        return guard;
      }
      if (!canModifyPublishedVersionInPlace(resource.status)) {
        return {
          kind: 'ERROR',
          code: 'PUBLISHED_VERSION_IMMUTABLE',
          message:
            'BR-09 : Les pièces jointes d’une ressource publiée ou archivée sont immuables.',
        };
      }
      const editCheck = assertCanEditEditorialResource(resource, actor.userId, actor.roles);
      if (!editCheck.allowed) {
        return editCheck.code === 'UNAUTHORIZED_ROLE'
          ? { kind: 'FORBIDDEN', message: editCheck.message }
          : { kind: 'ERROR', code: editCheck.code, message: editCheck.message };
      }

      return deps.mediaPort.deleteAsset(assetId);
    },

    async getSignedMediaUrl(actor, storagePath) {
      const guard = ensureMediaPreconditions<SignedMediaUrlResult>(actor);
      if (guard) {
        return guard;
      }
      return deps.mediaPort.getSignedDownloadUrl(storagePath);
    },
  };
}
