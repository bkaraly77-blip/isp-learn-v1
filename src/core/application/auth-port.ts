import { IspLearnError, type IsoDateTimeString, type IspRole, type LocaleCode } from '../domain';

export type RemoteConfigMode = 'LOCAL_ONLY' | 'SUPABASE_CONFIGURED';

export interface RemoteConfigState {
  mode: RemoteConfigMode;
  supabaseUrl: string | null;
  supabaseAnonKeyConfigured: boolean;
  reason?: 'MISSING_ENV' | 'INVALID_URL';
}

export interface RemoteConfigPort {
  getConfig(): RemoteConfigState;
}

export interface AuthUserProfile {
  id: string;
  displayName: string;
  preferredLocale: LocaleCode;
  roles: readonly IspRole[];
  isActive: boolean;
}

export interface AuthSession {
  user: AuthUserProfile;
  authenticatedAt: IsoDateTimeString;
}

export type AuthStatus =
  | 'UNCONFIGURED'
  | 'LOADING'
  | 'LOCAL_ONLY'
  | 'AUTHENTICATED';

export interface AuthStateSnapshot {
  status: AuthStatus;
  config: RemoteConfigState;
  session: AuthSession | null;
}

export interface SignInCredentials {
  email: string;
  password: string;
}

/**
 * Application-layer port for optional authentication (ADR-001).
 * Independent of Supabase SDK and browser globals.
 */
export interface AuthPort {
  getRemoteConfig(): RemoteConfigState;
  getSession(): Promise<AuthSession | null>;
  signInWithPassword(credentials: SignInCredentials): Promise<AuthSession>;
  signOut(): Promise<void>;
  onAuthStateChange(listener: (session: AuthSession | null) => void): () => void;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates sign-in credentials before passing them to the infrastructure adapter.
 */
export function validateSignInCredentials(credentials: SignInCredentials): SignInCredentials {
  const email = credentials.email.trim();
  const password = credentials.password;

  if (!SIMPLE_EMAIL_PATTERN.test(email)) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'Veuillez saisir une adresse e-mail valide pour la connexion optionnelle.',
    );
  }

  if (password.trim().length === 0) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'Veuillez saisir votre mot de passe pour vous connecter.',
    );
  }

  return { email, password };
}
