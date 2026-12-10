import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PwaUpdateAdapter } from '../core/application';
import { createBrowserPwaUpdateAdapter } from '../core/infrastructure';
import { PwaContext } from './pwa-context';

interface PwaProviderProps {
  children: ReactNode;
  adapter?: PwaUpdateAdapter;
}

function formatPwaError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error;
  }
  return 'Service Worker error';
}

export function PwaProvider({ children, adapter }: PwaProviderProps) {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const updateFnRef = useRef<(() => Promise<void>) | null>(null);

  const resolvedAdapter = useMemo(
    () => adapter ?? createBrowserPwaUpdateAdapter(),
    [adapter],
  );

  useEffect(() => {
    let active = true;

    try {
      updateFnRef.current = resolvedAdapter.register({
        onNeedRefresh: () => {
          if (active) {
            setNeedRefresh(true);
            setOfflineReady(false);
            setRegistrationError(null);
          }
        },
        onOfflineReady: () => {
          if (active) {
            setOfflineReady(true);
          }
        },
        onRegisterError: (error: unknown) => {
          if (active) {
            setRegistrationError(formatPwaError(error));
          }
        },
      });
    } catch (error: unknown) {
      if (active) {
        queueMicrotask(() => {
          if (active) {
            setRegistrationError(formatPwaError(error));
          }
        });
      }
    }

    return () => {
      active = false;
      updateFnRef.current = null;
    };
  }, [resolvedAdapter]);

  const applyUpdate = useCallback(async () => {
    const triggerUpdate = updateFnRef.current;
    if (!triggerUpdate) {
      return;
    }
    setIsUpdating(true);
    setRegistrationError(null);
    try {
      await triggerUpdate();
      setNeedRefresh(false);
    } catch (error: unknown) {
      setRegistrationError(formatPwaError(error));
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const dismissUpdatePrompt = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, []);

  const dismissRegistrationError = useCallback(() => {
    setRegistrationError(null);
  }, []);

  const value = useMemo(
    () => ({
      needRefresh,
      offlineReady,
      registrationError,
      isUpdating,
      applyUpdate,
      dismissUpdatePrompt,
      dismissOfflineReady,
      dismissRegistrationError,
    }),
    [
      needRefresh,
      offlineReady,
      registrationError,
      isUpdating,
      applyUpdate,
      dismissUpdatePrompt,
      dismissOfflineReady,
      dismissRegistrationError,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
