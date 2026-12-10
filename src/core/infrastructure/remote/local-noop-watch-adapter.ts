import type {
  WatchRemotePort,
  WatchRemotePullRequest,
  WatchRemotePullResponse,
} from '../../application';

/**
 * Local-only no-op WatchRemotePort adapter used when no remote server is configured (ADR-003).
 * Guarantees zero network calls and preserves 100% offline local cache reading.
 */
export function createLocalNoopWatchAdapter(): WatchRemotePort {
  return {
    mode: 'LOCAL_NOOP',

    async pullPublishedWatchItems(
      _request?: WatchRemotePullRequest,
    ): Promise<WatchRemotePullResponse> {
      void _request;
      return {
        kind: 'NOT_CONFIGURED',
        message: 'Mode local uniquement : aucun serveur de veille scientifique n’est configuré.',
      };
    },
  };
}
