import { useCallback, useSyncExternalStore } from 'react';

export const PINNED_SERVICE_STORAGE_KEY = 'isp-learn:pinned-service';
const PINNED_SERVICE_EVENT = 'isp-learn:pinned-service-changed';

function subscribePinnedService(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PINNED_SERVICE_STORAGE_KEY) {
      callback();
    }
  };

  window.addEventListener(PINNED_SERVICE_EVENT, callback);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(PINNED_SERVICE_EVENT, callback);
    window.removeEventListener('storage', handleStorage);
  };
}

function getPinnedServiceSnapshot(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const value = window.localStorage.getItem(PINNED_SERVICE_STORAGE_KEY);
    return value && value.trim().length > 0 ? value : null;
  } catch {
    return null;
  }
}

function getServerPinnedServiceSnapshot(): string | null {
  return null;
}

function writePinnedService(serviceId: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (serviceId) {
      window.localStorage.setItem(PINNED_SERVICE_STORAGE_KEY, serviceId);
    } else {
      window.localStorage.removeItem(PINNED_SERVICE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  window.dispatchEvent(new Event(PINNED_SERVICE_EVENT));
}

/**
 * Persists and synchronizes the nurse's pinned primary hospital service in localStorage
 * without writing on mount.
 */
export function usePinnedHospitalService() {
  const pinnedServiceId = useSyncExternalStore(
    subscribePinnedService,
    getPinnedServiceSnapshot,
    getServerPinnedServiceSnapshot,
  );

  const pinService = useCallback((serviceId: string | null) => {
    writePinnedService(serviceId);
  }, []);

  const togglePinnedService = useCallback(
    (serviceId: string) => {
      const current = getPinnedServiceSnapshot();
      writePinnedService(current === serviceId ? null : serviceId);
    },
    [],
  );

  return {
    pinnedServiceId,
    pinService,
    togglePinnedService,
  };
}
