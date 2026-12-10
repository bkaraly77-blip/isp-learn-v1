import { registerSW } from 'virtual:pwa-register';
import type { PwaRegistrationHandlers, PwaUpdateAdapter } from '../application';

export function createBrowserPwaUpdateAdapter(): PwaUpdateAdapter {
  return {
    register(handlers: PwaRegistrationHandlers): () => Promise<void> {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return async () => {};
      }

      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: handlers.onNeedRefresh,
        onOfflineReady: handlers.onOfflineReady,
        onRegisterError: handlers.onRegisterError,
      });

      return () => updateSW(true);
    },
  };
}
