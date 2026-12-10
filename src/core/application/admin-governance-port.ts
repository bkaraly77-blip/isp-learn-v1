import type {
  AuditAction,
  AuditLogEntry,
  IsoDateTimeString,
  IspRole,
  LocaleCode,
} from '../domain';

export type AdminAdapterMode = 'LOCAL_NOOP' | 'REMOTE_SUPABASE';

export type AdminPortResult<T> =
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

export interface ManagedUserSummary {
  id: string;
  displayName: string;
  preferredLocale: LocaleCode;
  isActive: boolean;
  roles: readonly IspRole[];
  updatedAt: IsoDateTimeString;
}

export interface RoleAssignmentMutationInput {
  targetUserId: string;
  role: IspRole;
  assignedBy: string;
  reason: string;
}

export interface RoleRevocationMutationInput {
  targetUserId: string;
  role: IspRole;
}

export interface AuditLogQueryFilter {
  action?: AuditAction;
  limit?: number;
}

/**
 * Application port for RBAC role administration and strictly read-only BR-16 audit logs.
 */
export interface AdminGovernancePort {
  readonly mode: AdminAdapterMode;
  listManagedUsers(): Promise<AdminPortResult<ManagedUserSummary[]>>;
  assignRole(input: RoleAssignmentMutationInput): Promise<AdminPortResult<void>>;
  revokeRole(input: RoleRevocationMutationInput): Promise<AdminPortResult<void>>;
  listAuditLogs(filter?: AuditLogQueryFilter): Promise<AdminPortResult<AuditLogEntry[]>>;
}
