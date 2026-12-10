import { createContext, useContext } from 'react';
import type {
  AdminGovernanceService,
  AiAssistantService,
  EditorialWorkflowService,
  LocalApplicationService,
  ScientificWatchService,
} from '../core/application';

export interface AppServicesContextValue {
  service: LocalApplicationService;
  watchService: ScientificWatchService;
  aiService: AiAssistantService;
  editorialService: EditorialWorkflowService;
  adminService: AdminGovernanceService;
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
