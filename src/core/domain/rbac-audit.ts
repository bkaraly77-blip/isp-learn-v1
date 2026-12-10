import { detectPotentialPatientData } from './business-rules';
import type { ReviewTrack } from './editorial';
import type { IsoDateTimeString } from './entities';
import { IspLearnError } from './errors';

/**
 * The 6 official ISP-Learn RBAC roles (ADR-001 / J2 Phase 1).
 */
export const ISP_ROLES = [
  'APPRENANT',
  'AUTEUR',
  'RELECTEUR_SCIENTIFIQUE',
  'RELECTEUR_PEDAGOGIQUE',
  'RESPONSABLE_EDITORIAL',
  'ADMINISTRATEUR',
] as const;

export type IspRole = (typeof ISP_ROLES)[number];

export const ISP_PERMISSIONS = [
  'READ_PUBLISHED_CATALOG',
  'MANAGE_OWN_LEARNING',
  'CREATE_EDIT_OWN_DRAFT',
  'SUBMIT_FOR_REVIEW',
  'REVIEW_SCIENTIFIC',
  'REVIEW_PEDAGOGICAL',
  'MANAGE_EDITORIAL_PUBLICATION',
  'SUSPEND_PUBLISHED_CONTENT',
  'MANAGE_USER_ROLES',
  'READ_AUDIT_LOGS',
] as const;

export type IspPermission = (typeof ISP_PERMISSIONS)[number];

/**
 * Least-privilege permission matrix across the 6 official ISP-Learn roles.
 */
export const ROLE_PERMISSIONS: Readonly<Record<IspRole, readonly IspPermission[]>> = {
  APPRENANT: ['READ_PUBLISHED_CATALOG', 'MANAGE_OWN_LEARNING'],
  AUTEUR: [
    'READ_PUBLISHED_CATALOG',
    'MANAGE_OWN_LEARNING',
    'CREATE_EDIT_OWN_DRAFT',
    'SUBMIT_FOR_REVIEW',
  ],
  RELECTEUR_SCIENTIFIQUE: [
    'READ_PUBLISHED_CATALOG',
    'MANAGE_OWN_LEARNING',
    'REVIEW_SCIENTIFIC',
  ],
  RELECTEUR_PEDAGOGIQUE: [
    'READ_PUBLISHED_CATALOG',
    'MANAGE_OWN_LEARNING',
    'REVIEW_PEDAGOGICAL',
  ],
  RESPONSABLE_EDITORIAL: [
    'READ_PUBLISHED_CATALOG',
    'MANAGE_OWN_LEARNING',
    'CREATE_EDIT_OWN_DRAFT',
    'SUBMIT_FOR_REVIEW',
    'MANAGE_EDITORIAL_PUBLICATION',
    'SUSPEND_PUBLISHED_CONTENT',
    'READ_AUDIT_LOGS',
  ],
  ADMINISTRATEUR: [
    'READ_PUBLISHED_CATALOG',
    'MANAGE_OWN_LEARNING',
    'CREATE_EDIT_OWN_DRAFT',
    'SUBMIT_FOR_REVIEW',
    'MANAGE_EDITORIAL_PUBLICATION',
    'SUSPEND_PUBLISHED_CONTENT',
    'MANAGE_USER_ROLES',
    'READ_AUDIT_LOGS',
  ],
};

export function isIspRole(value: unknown): value is IspRole {
  return typeof value === 'string' && (ISP_ROLES as readonly string[]).includes(value);
}

/**
 * Checks whether any assigned role grants the required permission.
 */
export function hasPermission(
  roles: readonly IspRole[],
  permission: IspPermission,
): boolean {
  for (const role of roles) {
    if (ROLE_PERMISSIONS[role].includes(permission)) {
      return true;
    }
  }
  return false;
}

/**
 * Enforces least-privilege permission checks in the Domain/Application layers.
 */
export function assertHasPermission(
  roles: readonly IspRole[],
  permission: IspPermission,
): void {
  if (!hasPermission(roles, permission)) {
    throw new IspLearnError(
      'UNAUTHORIZED_ROLE',
      `Permission requise refusée (${permission}).`,
    );
  }
}

/**
 * Only ADMINISTRATEUR can assign or revoke user roles (least privilege).
 */
export function canAssignRole(actorRoles: readonly IspRole[]): boolean {
  return hasPermission(actorRoles, 'MANAGE_USER_ROLES');
}

/**
 * Audit logs are readable only by ADMINISTRATEUR and RESPONSABLE_EDITORIAL (BR-16).
 */
export function canReadAuditLogs(actorRoles: readonly IspRole[]): boolean {
  return hasPermission(actorRoles, 'READ_AUDIT_LOGS');
}

/**
 * BR-06 / BR-07: Scientific and pedagogical review tracks are strictly separated by role.
 */
export function canSubmitValidationTrack(
  actorRoles: readonly IspRole[],
  track: ReviewTrack,
): boolean {
  if (track === 'SCIENTIFIC') {
    return hasPermission(actorRoles, 'REVIEW_SCIENTIFIC');
  }
  return hasPermission(actorRoles, 'REVIEW_PEDAGOGICAL');
}

/**
 * Editorial workspace (M11-M13) is accessible to editorial roles and administrators.
 */
export function canAccessEditorialWorkspace(roles: readonly IspRole[]): boolean {
  return (
    hasPermission(roles, 'CREATE_EDIT_OWN_DRAFT') ||
    hasPermission(roles, 'REVIEW_SCIENTIFIC') ||
    hasPermission(roles, 'REVIEW_PEDAGOGICAL') ||
    hasPermission(roles, 'MANAGE_EDITORIAL_PUBLICATION')
  );
}

/**
 * Governance & Audit console (admin/) is accessible only to ADMINISTRATEUR and RESPONSABLE_EDITORIAL.
 */
export function canAccessAdminConsole(roles: readonly IspRole[]): boolean {
  return hasPermission(roles, 'MANAGE_USER_ROLES') || hasPermission(roles, 'READ_AUDIT_LOGS');
}

/**
 * Heavy P1 media attachments can be managed only by authors, editorial leads, and administrators.
 */
export function canManageEditorialMedia(roles: readonly IspRole[]): boolean {
  return (
    hasPermission(roles, 'CREATE_EDIT_OWN_DRAFT') ||
    hasPermission(roles, 'MANAGE_EDITORIAL_PUBLICATION')
  );
}

export const AUDIT_ACTIONS = [
  'AUTH_SIGN_IN',
  'AUTH_SIGN_OUT',
  'PROFILE_UPDATED',
  'ROLE_ASSIGNED',
  'ROLE_REVOKED',
  'EDITORIAL_TRANSITION',
  'VALIDATION_REVIEW_RECORDED',
  'CONTENT_PUBLISHED',
  'CONTENT_SUSPENDED',
  'ADMIN_ACCESS',
  'MEDIA_ASSET_ATTACHED',
  'MEDIA_ASSET_REMOVED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ACTOR_TYPES = [
  'HUMAN_USER',
  'SYSTEM',
  'AI_ASSISTANT',
  'N8N_AUTOMATION',
] as const;

export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  actorRole: IspRole | null;
  actorType: AuditActorType;
  action: AuditAction;
  targetType: string;
  targetId: string;
  reason?: string;
  metadata: Record<string, string | number | boolean | null>;
  occurredAt: IsoDateTimeString;
}

export type AuditMutationOperation = 'INSERT' | 'UPDATE' | 'DELETE';

/**
 * BR-16: Enforces append-only immutability on audit logs.
 */
export function assertAuditLogAppendOnly(operation: AuditMutationOperation): void {
  if (operation === 'UPDATE' || operation === 'DELETE') {
    throw new IspLearnError(
      'AUDIT_IMMUTABILITY_VIOLATION',
      `BR-16 : Le journal d’audit est immuable (append-only) ; l’opération ${operation} est strictement interdite.`,
    );
  }
}

/**
 * Validates an audit log entry for required fields and D-18 / BR-15 zero-patient-data compliance.
 */
export function validateAuditLogEntry(entry: AuditLogEntry): void {
  if (entry.targetType.trim().length === 0 || entry.targetId.trim().length === 0) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'BR-16 : Une entrée d’audit doit identifier targetType et targetId.',
    );
  }

  if (entry.reason && entry.reason.trim().length > 0) {
    const reasonScan = detectPotentialPatientData(entry.reason, 'audit.reason');
    if (!reasonScan.safe) {
      throw new IspLearnError(
        'PATIENT_DATA_DETECTED',
        'D-18 / BR-15 : Donnée potentiellement identifiante interdite dans le journal d’audit.',
        { details: reasonScan.findings.map((finding) => `${finding.field}:${finding.rule}`) },
      );
    }
  }

  for (const [key, value] of Object.entries(entry.metadata)) {
    if (typeof value === 'string' && value.trim().length > 0) {
      const scan = detectPotentialPatientData(value, `audit.metadata.${key}`);
      if (!scan.safe) {
        throw new IspLearnError(
          'PATIENT_DATA_DETECTED',
          'D-18 / BR-15 : Donnée potentiellement identifiante interdite dans les métadonnées d’audit.',
          { details: scan.findings.map((finding) => `${finding.field}:${finding.rule}`) },
        );
      }
    }
  }
}
