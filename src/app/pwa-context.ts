import { createContext, useContext } from 'react';

export interface PwaContextValue {
  needRefresh: boolean;
  offlineReady: boolean;
  registrationError: string | null;
  isUpdating: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdatePrompt: () => void;
  dismissOfflineReady: () => void;
  dismissRegistrationError: () => void;
}

const DEFAULT_PWA_CONTEXT: PwaContextValue = {
  needRefresh: false,
  offlineReady: false,
  registrationError: null,
  isUpdating: false,
  applyUpdate: async () => {},
  dismissUpdatePrompt: () => {},
  dismissOfflineReady: () => {},
  dismissRegistrationError: () => {},
};

export const PwaContext = createContext<PwaContextValue>(DEFAULT_PWA_CONTEXT);

export function usePwaStatus(): PwaContextValue {
  return useContext(PwaContext);
}
