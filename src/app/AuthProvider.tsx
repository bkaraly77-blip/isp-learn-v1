import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthPort, AuthSession, AuthStatus, SignInCredentials } from '../core/application';
import { createAuthAdapterFromEnv } from '../core/infrastructure';
import { AuthContext } from './auth-context';

interface AuthProviderProps {
  children: ReactNode;
  adapter?: AuthPort;
}

export function AuthProvider({ children, adapter }: AuthProviderProps) {
  const resolvedAdapter = useMemo(
    () => adapter ?? createAuthAdapterFromEnv(),
    [adapter],
  );
  const config = useMemo(() => resolvedAdapter.getRemoteConfig(), [resolvedAdapter]);
  const isConfigured = config.mode === 'SUPABASE_CONFIGURED';

  const [session, setSession] = useState<AuthSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>(
    isConfigured ? 'LOADING' : 'UNCONFIGURED',
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    let active = true;

    void resolvedAdapter
      .getSession()
      .then((initialSession) => {
        if (!active) {
          return;
        }
        setSession(initialSession);
        setStatus(initialSession ? 'AUTHENTICATED' : 'LOCAL_ONLY');
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setSession(null);
        setStatus('LOCAL_ONLY');
      });

    const unsubscribe = resolvedAdapter.onAuthStateChange((nextSession) => {
      if (!active) {
        return;
      }
      setSession(nextSession);
      setStatus(nextSession ? 'AUTHENTICATED' : 'LOCAL_ONLY');
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isConfigured, resolvedAdapter]);

  const effectiveStatus: AuthStatus = isConfigured ? status : 'UNCONFIGURED';
  const effectiveSession: AuthSession | null = isConfigured ? session : null;

  const signIn = useCallback(
    async (credentials: SignInCredentials) => {
      setIsSubmitting(true);
      try {
        const nextSession = await resolvedAdapter.signInWithPassword(credentials);
        setSession(nextSession);
        setStatus('AUTHENTICATED');
      } finally {
        setIsSubmitting(false);
      }
    },
    [resolvedAdapter],
  );

  const signOut = useCallback(async () => {
    setIsSubmitting(true);
    try {
      await resolvedAdapter.signOut();
      setSession(null);
      setStatus(isConfigured ? 'LOCAL_ONLY' : 'UNCONFIGURED');
    } finally {
      setIsSubmitting(false);
    }
  }, [isConfigured, resolvedAdapter]);

  const value = useMemo(
    () => ({
      status: effectiveStatus,
      config,
      session: effectiveSession,
      isSubmitting,
      signIn,
      signOut,
    }),
    [effectiveStatus, config, effectiveSession, isSubmitting, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
