import type {
  SyncTransportPort,
  SyncTransportPullResponse,
  SyncTransportPushRequest,
  SyncTransportPushResponse,
} from '../../application';

/**
 * Local-only no-op SyncTransportPort adapter used when no remote backend is configured
 * or when operating purely offline (ADR-002). Guarantees zero network requests.
 */
export function createLocalNoopSyncTransport(): SyncTransportPort {
  return {
    mode: 'LOCAL_NOOP',

    async pushBatch(_request: SyncTransportPushRequest): Promise<SyncTransportPushResponse> {
      void _request;
      return {
        kind: 'PERMANENT_ERROR',
        code: 'SYNC_NOT_CONFIGURED',
        message: 'Mode local uniquement : aucun serveur de synchronisation n’est configuré.',
      };
    },

    async pullDelta(_cursor: string | null): Promise<SyncTransportPullResponse> {
      void _cursor;
      return {
        kind: 'PERMANENT_ERROR',
        code: 'SYNC_NOT_CONFIGURED',
        message: 'Mode local uniquement : aucun serveur de synchronisation n’est configuré.',
      };
    },
  };
}
