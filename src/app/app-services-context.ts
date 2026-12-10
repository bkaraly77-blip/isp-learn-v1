import { createContext, useContext } from 'react';
import type { LocalApplicationService } from '../core/application';

export interface AppServicesContextValue {
  service: LocalApplicationService;
  revision: number;
  notifyDataChanged: () => void;
}

export const AppServicesContext = createContext<AppServicesContextValue | null>(null);

export function useAppServices(): AppServicesContextValue {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useAppServices must be used within an AppServicesProvider');
  }
  return context;
}
