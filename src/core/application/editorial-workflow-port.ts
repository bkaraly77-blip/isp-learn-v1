import type {
  EditorialAssessmentRecord,
  EditorialAssessmentUpdateInput,
  EditorialDraftInput,
  EditorialResourceRecord,
  EditorialStatus,
  RejectionTargetStatus,
  ReviewOutcome,
  ReviewTrack,
  ValidationReview,
} from '../domain';

export type EditorialAdapterMode = 'LOCAL_NOOP' | 'REMOTE_SUPABASE';

export type EditorialPortResult<T> =
  | {
      kind: 'OK';
      data: T;
    }
  | {
      kind: 'NOT_CONFIGURED';
      message: string;
    }
  | {
      kind: 'OFFLINE';
      message: string;
    }
  | {
      kind: 'AUTH_REQUIRED';
      message: string;
    }
  | {
      kind: 'FORBIDDEN';
      message: string;
    }
  | {
      kind: 'ERROR';
      code: string;
      message: string;
    };

export interface CreateEditorialDraftInput extends EditorialDraftInput {
  authorUserId: string;
}

export interface UpdateEditorialDraftInput extends EditorialDraftInput {
  resourceId: string;
}

export interface SubmitValidationReviewInput {
  resourceId: string;
  version: string;
  track: ReviewTrack;
  outcome: ReviewOutcome;
  reviewerId: string;
  reason?: string;
  recommendedTargetStatus?: RejectionTargetStatus;
}

export interface EditorialStatusTransitionInput {
  resourceId: string;
  toStatus: EditorialStatus;
  reason?: string;
  publishedAt?: string;
}

export interface CreateNewEditorialVersionInput {
  sourceResourceId: string;
  newVersion: string;
  authorUserId: string;
}

export interface UpdateEditorialAssessmentInput extends EditorialAssessmentUpdateInput {
  assessmentId: string;
}

export interface EditorialAssessmentStatusTransitionInput {
  assessmentId: string;
  toStatus: EditorialStatus;
}

/**
 * Application port for the 8-status editorial workflow (M11-M13) and BR-06/BR-07/BR-09 rules.
 */
export interface EditorialWorkflowPort {
  readonly mode: EditorialAdapterMode;
  listResources(): Promise<EditorialPortResult<EditorialResourceRecord[]>>;
  listReviews(resourceId: string, version?: string): Promise<EditorialPortResult<ValidationReview[]>>;
  createDraft(input: CreateEditorialDraftInput): Promise<EditorialPortResult<EditorialResourceRecord>>;
  updateDraft(input: UpdateEditorialDraftInput): Promise<EditorialPortResult<EditorialResourceRecord>>;
  submitReview(input: SubmitValidationReviewInput): Promise<EditorialPortResult<ValidationReview>>;
  transitionStatus(
    input: EditorialStatusTransitionInput,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  createNewVersionFromPublished(
    input: CreateNewEditorialVersionInput,
  ): Promise<EditorialPortResult<EditorialResourceRecord>>;
  listAssessmentsForResource(
    resourceId: string,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord[]>>;
  updateAssessment(
    input: UpdateEditorialAssessmentInput,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord>>;
  transitionAssessmentStatus(
    input: EditorialAssessmentStatusTransitionInput,
  ): Promise<EditorialPortResult<EditorialAssessmentRecord>>;
}
