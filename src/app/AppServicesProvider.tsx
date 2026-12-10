import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  createAdminGovernanceService,
  createAiAssistantService,
  createEditorialWorkflowService,
  createLocalApplicationService,
  createScientificWatchService,
  type AdminGovernancePort,
  type AdminGovernanceService,
  type AiAssistantPort,
  type AiAssistantService,
  type EditorialWorkflowPort,
  type EditorialWorkflowService,
  type LocalApplicationService,
  type MediaStoragePort,
  type ScientificWatchService,
  type WatchRemotePort,
} from '../core/application';
import {
  createAdminGovernanceAdapterFromEnv,
  createAiAssistantAdapterFromEnv,
  createDexieRepositories,
  createEditorialAdapterFromEnv,
  createMediaStorageAdapterFromEnv,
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
  editorialPort?: EditorialWorkflowPort;
  mediaPort?: MediaStoragePort;
  editorialService?: EditorialWorkflowService;
  adminPort?: AdminGovernancePort;
  adminService?: AdminGovernanceService;
}

export function AppServicesProvider({
  children,
  service,
  watchRemote,
  watchService,
  aiPort,
  aiService,
  editorialPort,
  mediaPort,
  editorialService,
  adminPort,
  adminService,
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

  const resolvedEditorialPort = useMemo(
    () => editorialPort ?? createEditorialAdapterFromEnv(),
    [editorialPort],
  );
  const resolvedMediaPort = useMemo(
    () => mediaPort ?? createMediaStorageAdapterFromEnv(),
    [mediaPort],
  );
  const defaultEditorialService = useMemo(() => {
    if (editorialService) {
      return null;
    }
    return createEditorialWorkflowService({
      editorialPort: resolvedEditorialPort,
      mediaPort: resolvedMediaPort,
    });
  }, [editorialService, resolvedEditorialPort, resolvedMediaPort]);

  const resolvedAdminPort = useMemo(
    () => adminPort ?? createAdminGovernanceAdapterFromEnv(),
    [adminPort],
  );
  const defaultAdminService = useMemo(() => {
    if (adminService) {
      return null;
    }
    return createAdminGovernanceService({
      adminPort: resolvedAdminPort,
    });
  }, [adminService, resolvedAdminPort]);

  const resolvedService = service ?? defaultService!;
  const resolvedWatchService = watchService ?? defaultWatchService!;
  const resolvedAiService = aiService ?? defaultAiService!;
  const resolvedEditorialService = editorialService ?? defaultEditorialService!;
  const resolvedAdminService = adminService ?? defaultAdminService!;

  const notifyDataChanged = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  const value = useMemo(
    () => ({
      service: resolvedService,
      watchService: resolvedWatchService,
      aiService: resolvedAiService,
      editorialService: resolvedEditorialService,
      adminService: resolvedAdminService,
      revision,
      notifyDataChanged,
    }),
    [
      resolvedService,
      resolvedWatchService,
      resolvedAiService,
      resolvedEditorialService,
      resolvedAdminService,
      revision,
      notifyDataChanged,
    ],
  );

  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}
