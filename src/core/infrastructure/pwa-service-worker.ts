import { registerSW } from 'virtual:pwa-register';
import type {
  PwaRegistrationHandlers,
  PwaUpdateAdapter,
  PwaUpdateCheckResult,
} from '../application';

function waitForInstallingWorker(
  worker: ServiceWorker,
  timeoutMs = 3000,
): Promise<'installed' | 'other' | 'timeout'> {
  if (worker.state === 'installed') {
    return Promise.resolve('installed');
  }
  if (worker.state === 'redundant' || worker.state === 'activated') {
    return Promise.resolve('other');
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        worker.removeEventListener('statechange', handleStateChange);
        resolve('timeout');
      }
    }, timeoutMs);

    const handleStateChange = () => {
      if (settled) {
        return;
      }
      if (worker.state === 'installed') {
        settled = true;
        window.clearTimeout(timer);
        worker.removeEventListener('statechange', handleStateChange);
        resolve('installed');
      } else if (worker.state === 'redundant' || worker.state === 'activated') {
        settled = true;
        window.clearTimeout(timer);
        worker.removeEventListener('statechange', handleStateChange);
        resolve('other');
      }
    };

    worker.addEventListener('statechange', handleStateChange);
  });
}

export function createBrowserPwaUpdateAdapter(): PwaUpdateAdapter {
  let activeRegistration: ServiceWorkerRegistration | undefined;
  let latestHandlers: PwaRegistrationHandlers | null = null;
  let hasWaitingUpdate = false;
  let reloadScheduled = false;

  const notifyNeedRefresh = () => {
    hasWaitingUpdate = true;
    latestHandlers?.onNeedRefresh();
  };

  return {
    register(handlers: PwaRegistrationHandlers): () => Promise<void> {
      latestHandlers = handlers;
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return async () => {};
      }

      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: notifyNeedRefresh,
        onOfflineReady: handlers.onOfflineReady,
        onRegisteredSW: (_swScriptUrl, registration) => {
          activeRegistration = registration;
          if (registration?.waiting) {
            notifyNeedRefresh();
          }
        },
        onRegisterError: handlers.onRegisterError,
      });

      return async () => {
        if ('serviceWorker' in navigator) {
          const handleControllerChange = () => {
            if (reloadScheduled) {
              return;
            }
            reloadScheduled = true;
            navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
            window.location.reload();
          };
          navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
        }

        await updateSW(true);

        if (activeRegistration?.waiting) {
          activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      };
    },

    async checkForUpdate(): Promise<PwaUpdateCheckResult> {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return 'unsupported';
      }
      if (typeof navigator.onLine === 'boolean' && !navigator.onLine) {
        return 'offline';
      }
      if (hasWaitingUpdate || activeRegistration?.waiting) {
        notifyNeedRefresh();
        return 'update-available';
      }

      try {
        const registration =
          activeRegistration ?? (await navigator.serviceWorker.getRegistration());
        if (!registration) {
          return 'unsupported';
        }
        activeRegistration = registration;

        await registration.update();

        if (registration.waiting || hasWaitingUpdate) {
          notifyNeedRefresh();
          return 'update-available';
        }

        if (registration.installing) {
          const outcome = await waitForInstallingWorker(registration.installing);
          if (
            (outcome === 'installed' && navigator.serviceWorker.controller) ||
            registration.waiting ||
            hasWaitingUpdate
          ) {
            notifyNeedRefresh();
            return 'update-available';
          }
        }

        return 'up-to-date';
      } catch {
        return 'error';
      }
    },
  };
}
