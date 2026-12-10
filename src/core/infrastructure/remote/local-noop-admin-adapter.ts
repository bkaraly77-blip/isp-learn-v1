import type { AdminGovernancePort, AdminPortResult } from '../../application';

const NOT_CONFIGURED_MESSAGE =
  'Mode local uniquement : aucune console d’administration connectée n’est configurée.';

function notConfiguredResult<T>(): AdminPortResult<T> {
  return {
    kind: 'NOT_CONFIGURED',
    message: NOT_CONFIGURED_MESSAGE,
  };
}

/**
 * Local-only no-op AdminGovernancePort adapter used when no remote server is configured.
 */
export function createLocalNoopAdminAdapter(): AdminGovernancePort {
  return {
    mode: 'LOCAL_NOOP',

    async listManagedUsers() {
      return notConfiguredResult();
    },

    async assignRole() {
      return notConfiguredResult();
    },

    async revokeRole() {
      return notConfiguredResult();
    },

    async listAuditLogs() {
      return notConfiguredResult();
    },
  };
}
