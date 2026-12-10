export type DomainErrorCode =
  | 'INVALID_EDITORIAL_TRANSITION'
  | 'PATIENT_DATA_DETECTED'
  | 'CANONICAL_VIOLATION'
  | 'NON_CLINICAL_VIOLATION'
  | 'VALIDATION_ERROR'
  | 'STORAGE_READ_ERROR'
  | 'STORAGE_WRITE_ERROR'
  | 'IMPORT_VALIDATION_ERROR'
  | 'SYNC_DISABLED_IN_J1'
  | 'AUTH_NOT_CONFIGURED'
  | 'AUTH_ERROR'
  | 'UNAUTHORIZED_ROLE'
  | 'AUDIT_IMMUTABILITY_VIOLATION'
  | 'SYNC_AUTH_REQUIRED'
  | 'SYNC_TRANSPORT_ERROR'
  | 'SYNC_CONFLICT'
  | 'SYNC_LOCK_UNAVAILABLE'
  | 'SYNC_NOT_CONFIGURED'
  | 'WATCH_NOT_CONFIGURED'
  | 'WATCH_SYNC_ERROR'
  | 'AI_ASSISTANT_NOT_CONFIGURED'
  | 'AI_ASSISTANT_ERROR'
  | 'AI_RATE_LIMITED'
  | 'EDITORIAL_NOT_CONFIGURED'
  | 'MEDIA_STORAGE_ERROR'
  | 'MEDIA_VALIDATION_ERROR'
  | 'ADMIN_NOT_CONFIGURED';

export interface IspLearnErrorOptions {
  details?: readonly string[];
  cause?: unknown;
}

/**
 * Typed domain and infrastructure error carrying explicit failure context (D-22 / D-23).
 */
export class IspLearnError extends Error {
  readonly code: DomainErrorCode;
  readonly details: readonly string[];
  readonly cause?: unknown;

  constructor(code: DomainErrorCode, message: string, options?: IspLearnErrorOptions) {
    super(message);
    this.name = 'IspLearnError';
    this.code = code;
    this.details = options?.details ? [...options.details] : [];
    this.cause = options?.cause;
  }
}
