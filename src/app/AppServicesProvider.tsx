import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { createLocalApplicationService, type LocalApplicationService } from '../core/application';
import { createDexieRepositories, getDefaultIspLearnDatabase } from '../core/infrastructure';
import { AppServicesContext } from './app-services-context';
import { useAuth } from './auth-context';

interface AppServicesProviderProps {
  children: ReactNode;
  service?: LocalApplicationService;
}

export function AppServicesProvider({ children, service }: AppServicesProviderProps) {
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

  const resolvedService = service ?? defaultService!;

  const notifyDataChanged = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  const value = useMemo(
    () => ({
      service: resolvedService,
      revision,
      notifyDataChanged,
    }),
    [resolvedService, revision, notifyDataChanged],
  );

  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}
