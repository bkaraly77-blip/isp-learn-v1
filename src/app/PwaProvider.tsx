import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PwaUpdateAdapter, PwaUpdateCheckResult } from '../core/application';
import { createBrowserPwaUpdateAdapter } from '../core/infrastructure';
import { PwaContext, type PwaInstallOutcome } from './pwa-context';

export const PWA_UPDATE_CHECK_THROTTLE_MS = 60_000;

interface PwaProviderProps {
  children: ReactNode;
  adapter?: PwaUpdateAdapter;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

function detectStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const mediaStandalone =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;
  const iosStandalone =
    typeof window.navigator !== 'undefined' &&
    (window.navigator as NavigatorWithStandalone).standalone === true;
  return mediaStandalone || iosStandalone;
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined' || typeof window.navigator === 'undefined') {
    return false;
  }
  const ua = window.navigator.userAgent ?? '';
  const isIosDevice =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && (window.navigator.maxTouchPoints ?? 0) > 1);
  if (!isIosDevice) {
    return false;
  }
  const isWebKit = /webkit/i.test(ua);
  const isOtherIosBrowser = /crios|fxios|edgios|opios/i.test(ua);
  return isWebKit && !isOtherIosBrowser;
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
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneDisplayMode());
  const [canPromptInstall, setCanPromptInstall] = useState(false);
  const isIosSafari = useMemo(() => !isStandalone && detectIosSafari(), [isStandalone]);
  const updateFnRef = useRef<(() => Promise<void>) | null>(null);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const lastCheckAtRef = useRef(0);
  const isCheckingRef = useRef(false);
  const needRefreshRef = useRef(false);

  useEffect(() => {
    needRefreshRef.current = needRefresh;
  }, [needRefresh]);

  const resolvedAdapter = useMemo(
    () => adapter ?? createBrowserPwaUpdateAdapter(),
    [adapter],
  );

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const syncStandaloneState = () => {
      setIsStandalone(detectStandaloneDisplayMode());
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      const promptEvent = event as BeforeInstallPromptEvent;
      if (typeof promptEvent.prompt !== 'function') {
        return;
      }
      promptEvent.preventDefault();
      deferredPromptRef.current = promptEvent;
      setCanPromptInstall(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncStandaloneState);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', syncStandaloneState);
      }
    };
  }, []);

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

  const checkForUpdate = useCallback(
    async ({ force = false }: { force?: boolean } = {}): Promise<PwaUpdateCheckResult> => {
      if (needRefreshRef.current) {
        if (force) {
          setNeedRefresh(true);
        }
        return 'update-available';
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return 'offline';
      }
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < PWA_UPDATE_CHECK_THROTTLE_MS) {
        return 'throttled';
      }
      if (isCheckingRef.current) {
        return 'throttled';
      }

      isCheckingRef.current = true;
      setIsCheckingUpdate(true);
      lastCheckAtRef.current = now;

      try {
        const result = resolvedAdapter.checkForUpdate
          ? await resolvedAdapter.checkForUpdate()
          : 'up-to-date';
        if (result === 'update-available') {
          setNeedRefresh(true);
          setOfflineReady(false);
          setRegistrationError(null);
        }
        return result;
      } catch {
        return 'error';
      } finally {
        isCheckingRef.current = false;
        setIsCheckingUpdate(false);
      }
    },
    [resolvedAdapter],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate({ force: false });
      }
    };

    const handleOnline = () => {
      void checkForUpdate({ force: false });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdate]);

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

  const promptInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent) {
      return 'unavailable';
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      if (choice?.outcome === 'accepted') {
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      return 'unavailable';
    }
  }, []);

  const value = useMemo(
    () => ({
      needRefresh,
      offlineReady,
      registrationError,
      isUpdating,
      isCheckingUpdate,
      isStandalone,
      canPromptInstall,
      isIosSafari,
      applyUpdate,
      checkForUpdate,
      dismissUpdatePrompt,
      dismissOfflineReady,
      dismissRegistrationError,
      promptInstall,
    }),
    [
      needRefresh,
      offlineReady,
      registrationError,
      isUpdating,
      isCheckingUpdate,
      isStandalone,
      canPromptInstall,
      isIosSafari,
      applyUpdate,
      checkForUpdate,
      dismissUpdatePrompt,
      dismissOfflineReady,
      dismissRegistrationError,
      promptInstall,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
