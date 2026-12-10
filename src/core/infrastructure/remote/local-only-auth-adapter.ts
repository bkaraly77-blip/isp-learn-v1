import {
  IspLearnError,
  type AuthPort,
  type AuthSession,
  type RemoteConfigState,
  type SignInCredentials,
} from '../../application';

/**
 * Local-only fallback adapter used when remote environment variables are absent.
 * Guarantees zero network requests and preserves full J1 offline-first operation.
 */
export function createLocalOnlyAuthAdapter(config: RemoteConfigState): AuthPort {
  return {
    getRemoteConfig(): RemoteConfigState {
      return config;
    },

    async getSession(): Promise<AuthSession | null> {
      return null;
    },

    async signInWithPassword(_credentials: SignInCredentials): Promise<AuthSession> {
      void _credentials;
      throw new IspLearnError(
        'AUTH_NOT_CONFIGURED',
        'Mode local uniquement : aucun serveur distant n’est configuré sur cette instance.',
      );
    },

    async signOut(): Promise<void> {
      return;
    },

    onAuthStateChange(_listener: (session: AuthSession | null) => void): () => void {
      void _listener;
      return () => {};
    },
  };
}
