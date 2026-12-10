import { createContext, useContext } from 'react';
import type {
  AuthSession,
  AuthStatus,
  RemoteConfigState,
  SignInCredentials,
} from '../core/application';

export interface AuthContextValue {
  status: AuthStatus;
  config: RemoteConfigState;
  session: AuthSession | null;
  isSubmitting: boolean;
  signIn: (credentials: SignInCredentials) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
