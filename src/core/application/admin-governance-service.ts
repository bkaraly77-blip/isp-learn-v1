import {
  canAccessAdminConsole,
  canAssignRole,
  canReadAuditLogs,
  detectPotentialPatientData,
  type AuditLogEntry,
  type IspRole,
} from '../domain';
import type {
  AdminAdapterMode,
  AdminGovernancePort,
  AdminPortResult,
  AuditLogQueryFilter,
  ManagedUserSummary,
} from './admin-governance-port';
import type { EditorialActorContext } from './editorial-workflow-service';

export interface AdminGovernanceServiceDeps {
  adminPort: AdminGovernancePort;
  isOnline?: () => boolean;
}

export interface AdminGovernanceService {
  readonly mode: AdminAdapterMode;
  listManagedUsers(actor: EditorialActorContext): Promise<AdminPortResult<ManagedUserSummary[]>>;
  assignRole(
    actor: EditorialActorContext,
    targetUserId: string,
    role: IspRole,
    reason: string,
  ): Promise<AdminPortResult<void>>;
  revokeRole(
    actor: EditorialActorContext,
    targetUserId: string,
    role: IspRole,
  ): Promise<AdminPortResult<void>>;
  listAuditLogs(
    actor: EditorialActorContext,
    filter?: AuditLogQueryFilter,
  ): Promise<AdminPortResult<AuditLogEntry[]>>;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function createAdminGovernanceService(
  deps: AdminGovernanceServiceDeps,
): AdminGovernanceService {
  const isOnline = deps.isOnline ?? defaultIsOnline;

  function ensurePreconditions<T>(actor: EditorialActorContext): AdminPortResult<T> | null {
    if (deps.adminPort.mode === 'LOCAL_NOOP') {
      return {
        kind: 'NOT_CONFIGURED',
        message: 'Mode local uniquement : aucune console d’administration connectée n’est configurée.',
      };
    }
    if (!isOnline()) {
      return {
        kind: 'OFFLINE',
        message: 'Appareil hors ligne : la console d’administration nécessite une connexion réseau.',
      };
    }
    if (actor.userId.trim().length === 0) {
      return {
        kind: 'AUTH_REQUIRED',
        message: 'Connexion requise pour accéder à la console d’administration.',
      };
    }
    if (!canAccessAdminConsole(actor.roles)) {
      return {
        kind: 'FORBIDDEN',
        message: 'Accès réservé aux rôles ADMINISTRATEUR et RESPONSABLE_EDITORIAL.',
      };
    }
    return null;
  }

  return {
    mode: deps.adminPort.mode,

    async listManagedUsers(actor) {
      const guard = ensurePreconditions<ManagedUserSummary[]>(actor);
      if (guard) {
        return guard;
      }
      if (!canAssignRole(actor.roles)) {
        return {
          kind: 'FORBIDDEN',
          message: 'La gestion des utilisateurs et des rôles est réservée au rôle ADMINISTRATEUR.',
        };
      }
      return deps.adminPort.listManagedUsers();
    },

    async assignRole(actor, targetUserId, role, reason) {
      const guard = ensurePreconditions<void>(actor);
      if (guard) {
        return guard;
      }
      if (!canAssignRole(actor.roles)) {
        return {
          kind: 'FORBIDDEN',
          message: 'Seul le rôle ADMINISTRATEUR peut attribuer un rôle.',
        };
      }
      const trimmedReason = reason.trim();
      if (trimmedReason.length === 0) {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: 'Un motif administratif explicite est obligatoire pour attribuer un rôle (BR-16).',
        };
      }
      const scan = detectPotentialPatientData(trimmedReason, 'admin.assignRole.reason');
      if (!scan.safe) {
        return {
          kind: 'ERROR',
          code: 'PATIENT_DATA_DETECTED',
          message:
            'D-18 / BR-15 : Donnée potentiellement identifiante interdite dans le motif d’attribution.',
        };
      }

      return deps.adminPort.assignRole({
        targetUserId,
        role,
        assignedBy: actor.userId,
        reason: trimmedReason,
      });
    },

    async revokeRole(actor, targetUserId, role) {
      const guard = ensurePreconditions<void>(actor);
      if (guard) {
        return guard;
      }
      if (!canAssignRole(actor.roles)) {
        return {
          kind: 'FORBIDDEN',
          message: 'Seul le rôle ADMINISTRATEUR peut révoquer un rôle.',
        };
      }
      if (targetUserId === actor.userId && role === 'ADMINISTRATEUR') {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: 'Un administrateur ne peut pas révoquer son propre rôle ADMINISTRATEUR.',
        };
      }

      return deps.adminPort.revokeRole({ targetUserId, role });
    },

    async listAuditLogs(actor, filter) {
      const guard = ensurePreconditions<AuditLogEntry[]>(actor);
      if (guard) {
        return guard;
      }
      if (!canReadAuditLogs(actor.roles)) {
        return {
          kind: 'FORBIDDEN',
          message: 'BR-16 : Seuls ADMINISTRATEUR et RESPONSABLE_EDITORIAL peuvent consulter audit_logs.',
        };
      }
      return deps.adminPort.listAuditLogs(filter);
    },
  };
}
