import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  createOutboxSyncEngine,
  type OutboxSyncService,
  type SyncCycleResult,
  type SyncOutboxMetaRecord,
  type SyncStatusSnapshot,
  type SyncTransportPort,
} from '../core/application';
import {
  DexieAppMetadataRepository,
  DexieOutboxRepository,
  DexieSyncStateRepository,
  createBrowserSyncLock,
  createSyncTransportFromEnv,
  getDefaultIspLearnDatabase,
} from '../core/infrastructure';
import { useOnlineStatus } from '../shared/hooks/useOnlineStatus';
import { useAppServices } from './app-services-context';
import { useAuth } from './auth-context';
import { SyncContext } from './sync-context';

interface SyncProviderProps {
  children: ReactNode;
  transport?: SyncTransportPort;
  syncService?: OutboxSyncService;
}

export function SyncProvider({ children, transport, syncService }: SyncProviderProps) {
  const { status: authStatus, config } = useAuth();
  const { revision, notifyDataChanged } = useAppServices();
  const isOnline = useOnlineStatus();

  const isConfigured = config.mode === 'SUPABASE_CONFIGURED';
  const isAuthenticated = authStatus === 'AUTHENTICATED';

  const prevAuthStatusRef = useRef(authStatus);

  const resolvedTransport = useMemo(
    () => transport ?? createSyncTransportFromEnv(),
    [transport],
  );

  const engine = useMemo(() => {
    if (syncService) {
      return syncService;
    }
    const db = getDefaultIspLearnDatabase();
    return createOutboxSyncEngine({
      outboxRepo: new DexieOutboxRepository(db),
      syncStateRepo: new DexieSyncStateRepository(db),
      transport: resolvedTransport,
      lock: createBrowserSyncLock(new DexieAppMetadataRepository(db)),
      getAuthState: () => ({ isConfigured: false, isAuthenticated: false }),
      isOnline: () => true,
      onDataMutated: notifyDataChanged,
    });
  }, [syncService, resolvedTransport, notifyDataChanged]);

  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(() => ({
    mode: 'LOCAL_ONLY',
    isConfigured: isConfigured && resolvedTransport.mode !== 'LOCAL_NOOP',
    isAuthenticated,
    isOnline,
    isSyncing: false,
    authPaused: false,
    pendingCount: 0,
    retryableCount: 0,
    deadLetterCount: 0,
    lastSyncedAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    conflictCopyCount: 0,
  }));
  const [deadLetterItems, setDeadLetterItems] = useState<SyncOutboxMetaRecord[]>([]);

  const refreshState = useCallback(async () => {
    const [nextSnapshot, nextDeadLetters] = await Promise.all([
      engine.getStatus(),
      engine.listDeadLetterItems(),
    ]);
    setSnapshot(nextSnapshot);
    setDeadLetterItems(nextDeadLetters);
  }, [engine]);

  useEffect(() => {
    engine.setEnvironment?.({ isConfigured, isAuthenticated, isOnline });

    let active = true;

    const syncFromAuthTransition = async () => {
      const wasAuthenticated = prevAuthStatusRef.current === 'AUTHENTICATED';
      prevAuthStatusRef.current = authStatus;
      if (!wasAuthenticated && authStatus === 'AUTHENTICATED') {
        await engine.resumeAfterReauth();
      }
      if (active) {
        await refreshState();
      }
    };

    void syncFromAuthTransition();

    const unsubscribe = engine.subscribe((nextSnapshot) => {
      if (!active) {
        return;
      }
      setSnapshot(nextSnapshot);
      void engine.listDeadLetterItems().then((items) => {
        if (active) {
          setDeadLetterItems(items);
        }
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [engine, isConfigured, isAuthenticated, authStatus, isOnline, revision, refreshState]);

  useEffect(() => {
    if (!isConfigured || !isAuthenticated || resolvedTransport.mode === 'LOCAL_NOOP') {
      return;
    }

    const handleOnline = () => {
      engine.setEnvironment?.({ isConfigured, isAuthenticated, isOnline: true });
      void engine.syncNow();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void engine.getStatus().then((current) => {
          if (current.pendingCount > 0 || current.retryableCount > 0) {
            void engine.syncNow();
          }
        });
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [engine, isConfigured, isAuthenticated, resolvedTransport.mode]);

  const syncNow = useCallback(async (): Promise<SyncCycleResult> => {
    const result = await engine.syncNow();
    await refreshState();
    return result;
  }, [engine, refreshState]);

  const retryDeadLetterItem = useCallback(
    async (outboxId: string) => {
      await engine.retryDeadLetterItem(outboxId);
      await refreshState();
    },
    [engine, refreshState],
  );

  const discardDeadLetterItem = useCallback(
    async (outboxId: string) => {
      await engine.discardDeadLetterItem(outboxId);
      await refreshState();
    },
    [engine, refreshState],
  );

  const value = useMemo(
    () => ({
      snapshot,
      deadLetterItems,
      syncNow,
      retryDeadLetterItem,
      discardDeadLetterItem,
    }),
    [snapshot, deadLetterItems, syncNow, retryDeadLetterItem, discardDeadLetterItem],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
