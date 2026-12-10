import type { MediaPortResult, MediaStoragePort } from '../../application';

const NOT_CONFIGURED_MESSAGE =
  'Mode local uniquement : le stockage distant des médias lourds P1 n’est pas configuré.';

function notConfiguredResult<T>(): MediaPortResult<T> {
  return {
    kind: 'NOT_CONFIGURED',
    message: NOT_CONFIGURED_MESSAGE,
  };
}

/**
 * Local-only no-op MediaStoragePort adapter used when no remote server is configured.
 */
export function createLocalNoopMediaAdapter(): MediaStoragePort {
  return {
    mode: 'LOCAL_NOOP',

    async listAssets() {
      return notConfiguredResult();
    },

    async uploadAsset() {
      return notConfiguredResult();
    },

    async deleteAsset() {
      return notConfiguredResult();
    },

    async getSignedDownloadUrl() {
      return notConfiguredResult();
    },
  };
}
