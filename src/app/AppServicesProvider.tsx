import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { createLocalApplicationService, type LocalApplicationService } from '../core/application';
import { createDexieRepositories, getDefaultIspLearnDatabase } from '../core/infrastructure';
import { AppServicesContext } from './app-services-context';

interface AppServicesProviderProps {
  children: ReactNode;
  service?: LocalApplicationService;
}

export function AppServicesProvider({ children, service }: AppServicesProviderProps) {
  const [revision, setRevision] = useState(0);

  const defaultService = useMemo(() => {
    if (service) {
      return null;
    }
    const db = getDefaultIspLearnDatabase();
    const repos = createDexieRepositories(db);
    return createLocalApplicationService({
      appMetadata: repos.appMetadata,
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });
  }, [service]);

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
