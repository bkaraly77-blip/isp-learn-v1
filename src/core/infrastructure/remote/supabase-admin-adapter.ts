import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminGovernancePort,
  AdminPortResult,
  AuditLogQueryFilter,
  ManagedUserSummary,
  RoleAssignmentMutationInput,
  RoleRevocationMutationInput,
} from '../../application';
import { IspLearnError, isIspRole, type AuditLogEntry, type IspRole } from '../../domain';
import {
  auditLogEntrySchema,
  managedUserSummarySchema,
  parseOrThrow,
} from '../schemas';

export interface SupabaseAdminDbError {
  code?: string;
  message: string;
}

export interface AdminSupabaseClientLike {
  listProfiles(): Promise<{ rows: unknown[]; error?: SupabaseAdminDbError }>;
  listAllRoleAssignments(): Promise<{ rows: unknown[]; error?: SupabaseAdminDbError }>;
  assignRole(payload: {
    user_id: string;
    role: IspRole;
    assigned_by: string;
    assigned_reason: string;
  }): Promise<{ error?: SupabaseAdminDbError }>;
  revokeRole(userId: string, role: IspRole): Promise<{ error?: SupabaseAdminDbError }>;
  listAuditLogs(
    filter: AuditLogQueryFilter,
  ): Promise<{ rows: unknown[]; error?: SupabaseAdminDbError }>;
}

export interface SupabaseAdminAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  clientFactory?: (url: string, anonKey: string) => AdminSupabaseClientLike;
  isOnline?: () => boolean;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function mapAdminError<T>(error: SupabaseAdminDbError): AdminPortResult<T> {
  const code = error.code ?? '';
  const lower = error.message.toLowerCase();
  if (code === 'PGRST301' || lower.includes('jwt') || lower.includes('401')) {
    return {
      kind: 'AUTH_REQUIRED',
      message: 'Session expirée ou authentification requise pour la console d’administration.',
    };
  }
  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      kind: 'FORBIDDEN',
      message: error.message || 'Opération d’administration refusée par les règles RLS serveur.',
    };
  }
  return {
    kind: 'ERROR',
    code: code || 'ADMIN_REMOTE_ERROR',
    message: error.message || 'Erreur lors de la requête d’administration.',
  };
}

function mapRawAuditLog(raw: unknown): AuditLogEntry {
  const row = (raw ?? {}) as Record<string, unknown>;
  const rawMetadata =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};

  const safeMetadata: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(rawMetadata)) {
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null
    ) {
      safeMetadata[key] = value;
    } else {
      safeMetadata[key] = JSON.stringify(value);
    }
  }

  return parseOrThrow(
    auditLogEntrySchema,
    {
      id: row.id,
      actorUserId: typeof row.actor_user_id === 'string' ? row.actor_user_id : null,
      actorRole: isIspRole(row.actor_role) ? row.actor_role : null,
      actorType: row.actor_type,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      ...(typeof row.reason === 'string' && row.reason.trim().length > 0
        ? { reason: row.reason }
        : {}),
      metadata: safeMetadata,
      occurredAt: row.occurred_at,
    },
    'VALIDATION_ERROR',
    'Entrée du journal d’audit distante invalide.',
  );
}

function wrapSupabaseAdminClient(client: SupabaseClient): AdminSupabaseClientLike {
  return {
    async listProfiles() {
      const { data, error } = await client
        .from('user_profiles')
        .select('id, display_name, preferred_locale, is_active, updated_at')
        .order('display_name', { ascending: true });

      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async listAllRoleAssignments() {
      const { data, error } = await client
        .from('user_role_assignments')
        .select('user_id, role');

      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async assignRole(payload) {
      const { error } = await client.from('user_role_assignments').upsert(payload, {
        onConflict: 'user_id,role',
      });
      if (error) {
        return { error: { code: error.code, message: error.message } };
      }
      return {};
    },

    async revokeRole(userId, role) {
      const { error } = await client
        .from('user_role_assignments')
        .delete()
        .eq('user_id', userId)
        .eq('role', role);

      if (error) {
        return { error: { code: error.code, message: error.message } };
      }
      return {};
    },

    async listAuditLogs(filter) {
      // Strictly read-only query (BR-16)
      const { data, error } = await client.rpc('isp_list_audit_logs', {
        p_action: filter.action ?? null,
        p_limit: filter.limit ?? 50,
      });

      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },
  };
}

/**
 * Supabase Admin Governance adapter (isolated in Infrastructure/remote).
 * Exposes role management (ADMINISTRATEUR) and strictly read-only BR-16 audit log consultation.
 */
export function createSupabaseAdminAdapter(
  options: SupabaseAdminAdapterOptions,
): AdminGovernancePort {
  const isOnline = options.isOnline ?? defaultIsOnline;
  let clientInstance: AdminSupabaseClientLike | null = null;

  function getClient(): AdminSupabaseClientLike {
    if (!clientInstance) {
      if (options.clientFactory) {
        clientInstance = options.clientFactory(options.supabaseUrl, options.supabaseAnonKey);
      } else {
        const supabase = createClient(options.supabaseUrl, options.supabaseAnonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
        clientInstance = wrapSupabaseAdminClient(supabase);
      }
    }
    return clientInstance;
  }

  function offlineResult<T>(): AdminPortResult<T> {
    return {
      kind: 'OFFLINE',
      message: 'Appareil hors ligne : la console d’administration nécessite une connexion.',
    };
  }

  function handleCaught<T>(error: unknown): AdminPortResult<T> {
    if (error instanceof IspLearnError) {
      return { kind: 'ERROR', code: error.code, message: error.message };
    }
    return {
      kind: 'ERROR',
      code: 'ADMIN_REMOTE_ERROR',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Impossible de joindre le service d’administration.',
    };
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async listManagedUsers() {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const client = getClient();
        const [profilesRes, rolesRes] = await Promise.all([
          client.listProfiles(),
          client.listAllRoleAssignments(),
        ]);

        if (profilesRes.error) {
          return mapAdminError(profilesRes.error);
        }
        if (rolesRes.error) {
          return mapAdminError(rolesRes.error);
        }

        const rolesByUser = new Map<string, IspRole[]>();
        for (const rawRoleRow of rolesRes.rows) {
          const row = (rawRoleRow ?? {}) as Record<string, unknown>;
          const userId = typeof row.user_id === 'string' ? row.user_id : '';
          if (userId.length > 0 && isIspRole(row.role)) {
            const list = rolesByUser.get(userId) ?? [];
            if (!list.includes(row.role)) {
              list.push(row.role);
            }
            rolesByUser.set(userId, list);
          }
        }

        const users: ManagedUserSummary[] = profilesRes.rows.map((rawProfile) => {
          const row = (rawProfile ?? {}) as Record<string, unknown>;
          const id = typeof row.id === 'string' ? row.id : '';
          return parseOrThrow(
            managedUserSummarySchema,
            {
              id,
              displayName: row.display_name,
              preferredLocale: row.preferred_locale === 'ar' ? 'ar' : 'fr',
              isActive: Boolean(row.is_active ?? true),
              roles: rolesByUser.get(id) ?? [],
              updatedAt: row.updated_at,
            },
            'VALIDATION_ERROR',
            'Profil utilisateur géré invalide.',
          );
        });

        return { kind: 'OK', data: users };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async assignRole(input: RoleAssignmentMutationInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { error } = await getClient().assignRole({
          user_id: input.targetUserId,
          role: input.role,
          assigned_by: input.assignedBy,
          assigned_reason: input.reason,
        });
        if (error) {
          return mapAdminError(error);
        }
        return { kind: 'OK', data: undefined };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async revokeRole(input: RoleRevocationMutationInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { error } = await getClient().revokeRole(input.targetUserId, input.role);
        if (error) {
          return mapAdminError(error);
        }
        return { kind: 'OK', data: undefined };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async listAuditLogs(filter: AuditLogQueryFilter = {}) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { rows, error } = await getClient().listAuditLogs(filter);
        if (error) {
          return mapAdminError(error);
        }
        return { kind: 'OK', data: rows.map(mapRawAuditLog) };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },
  };
}
