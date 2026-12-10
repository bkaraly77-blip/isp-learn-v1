import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  createAiAssistantService,
  createLocalApplicationService,
  createScientificWatchService,
  type AiAssistantPort,
  type AiAssistantService,
  type LocalApplicationService,
  type ScientificWatchService,
  type WatchRemotePort,
} from '../core/application';
import {
  createAiAssistantAdapterFromEnv,
  createDexieRepositories,
  createWatchRemoteAdapterFromEnv,
  getDefaultIspLearnDatabase,
} from '../core/infrastructure';
import { AppServicesContext } from './app-services-context';
import { useAuth } from './auth-context';

interface AppServicesProviderProps {
  children: ReactNode;
  service?: LocalApplicationService;
  watchRemote?: WatchRemotePort;
  watchService?: ScientificWatchService;
  aiPort?: AiAssistantPort;
  aiService?: AiAssistantService;
}

export function AppServicesProvider({
  children,
  service,
  watchRemote,
  watchService,
  aiPort,
  aiService,
}: AppServicesProviderProps) {
  const { status: authStatus, config } = useAuth();
  const [revision, setRevision] = useState(0);
  const shouldEnqueue =
    config.mode === 'SUPABASE_CONFIGURED' && authStatus === 'AUTHENTICATED';

  const defaultService = useMemo(() => {
    if (service) {
      return null;
    }
    const db = getDefaultIspLearnDatabase();
    const repos = createDexieRepositories(db, {
      outboxPolicy: {
        shouldEnqueue: () => shouldEnqueue,
      },
    });
    return createLocalApplicationService({
      appMetadata: repos.appMetadata,
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });
  }, [service, shouldEnqueue]);

  const resolvedWatchRemote = useMemo(
    () => watchRemote ?? createWatchRemoteAdapterFromEnv(),
    [watchRemote],
  );

  const defaultWatchService = useMemo(() => {
    if (watchService) {
      return null;
    }
    const db = getDefaultIspLearnDatabase();
    const repos = createDexieRepositories(db);
    return createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: resolvedWatchRemote,
    });
  }, [watchService, resolvedWatchRemote]);

  const resolvedAiPort = useMemo(
    () => aiPort ?? createAiAssistantAdapterFromEnv(),
    [aiPort],
  );

  const defaultAiService = useMemo(() => {
    if (aiService) {
      return null;
    }
    const db = getDefaultIspLearnDatabase();
    const repos = createDexieRepositories(db);
    return createAiAssistantService({
      port: resolvedAiPort,
      catalog: repos.catalog,
    });
  }, [aiService, resolvedAiPort]);

  const resolvedService = service ?? defaultService!;
  const resolvedWatchService = watchService ?? defaultWatchService!;
  const resolvedAiService = aiService ?? defaultAiService!;

  const notifyDataChanged = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  const value = useMemo(
    () => ({
      service: resolvedService,
      watchService: resolvedWatchService,
      aiService: resolvedAiService,
      revision,
      notifyDataChanged,
    }),
    [resolvedService, resolvedWatchService, resolvedAiService, revision, notifyDataChanged],
  );

  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}
