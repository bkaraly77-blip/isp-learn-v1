import { createContext, useContext } from 'react';

export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export interface PwaContextValue {
  needRefresh: boolean;
  offlineReady: boolean;
  registrationError: string | null;
  isUpdating: boolean;
  isStandalone: boolean;
  canPromptInstall: boolean;
  isIosSafari: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdatePrompt: () => void;
  dismissOfflineReady: () => void;
  dismissRegistrationError: () => void;
  promptInstall: () => Promise<PwaInstallOutcome>;
}

const DEFAULT_PWA_CONTEXT: PwaContextValue = {
  needRefresh: false,
  offlineReady: false,
  registrationError: null,
  isUpdating: false,
  isStandalone: false,
  canPromptInstall: false,
  isIosSafari: false,
  applyUpdate: async () => {},
  dismissUpdatePrompt: () => {},
  dismissOfflineReady: () => {},
  dismissRegistrationError: () => {},
  promptInstall: async () => 'unavailable',
};

export const PwaContext = createContext<PwaContextValue>(DEFAULT_PWA_CONTEXT);

export function usePwaStatus(): PwaContextValue {
  return useContext(PwaContext);
}
