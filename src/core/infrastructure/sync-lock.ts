import type { AppMetadataRepository, SyncLockPort, SyncLockResult } from '../application';
import { SYNC_LEASE_TTL_MS } from '../domain';
import { generateUuidV4 } from './uuid';

export const ACTIVE_SYNC_LEASE_KEY = 'activeSyncLease';

interface SyncLeaseRecord {
  ownerId: string;
  expiresAtMs: number;
}

export interface BrowserSyncLockOptions {
  leaseTtlMs?: number;
  nowMs?: () => number;
  ownerId?: string;
  useNavigatorLocks?: boolean;
}

function parseLease(raw: string | number | boolean | null | undefined): SyncLeaseRecord | null {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SyncLeaseRecord>;
    if (
      typeof parsed.ownerId === 'string' &&
      parsed.ownerId.length > 0 &&
      typeof parsed.expiresAtMs === 'number' &&
      Number.isFinite(parsed.expiresAtMs)
    ) {
      return { ownerId: parsed.ownerId, expiresAtMs: parsed.expiresAtMs };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Multi-tab synchronization lock using Web Locks API (`navigator.locks`)
 * with an `app_metadata.activeSyncLease` TTL fallback for environments without Web Locks.
 */
export function createBrowserSyncLock(
  appMetadata: AppMetadataRepository,
  options: BrowserSyncLockOptions = {},
): SyncLockPort {
  const leaseTtlMs = options.leaseTtlMs ?? SYNC_LEASE_TTL_MS;
  const nowMs = options.nowMs ?? (() => Date.now());
  const ownerId = options.ownerId ?? generateUuidV4();
  const useNavigatorLocks = options.useNavigatorLocks ?? true;

  return {
    async withExclusiveLock<T>(
      lockName: string,
      task: () => Promise<T>,
    ): Promise<SyncLockResult<T>> {
      const navLocks =
        useNavigatorLocks &&
        typeof navigator !== 'undefined' &&
        navigator.locks &&
        typeof navigator.locks.request === 'function'
          ? navigator.locks
          : null;

      if (navLocks) {
        return (await navLocks.request(
          lockName,
          { ifAvailable: true },
          async (lock): Promise<SyncLockResult<T>> => {
            if (!lock) {
              return { acquired: false };
            }
            const value = await task();
            return { acquired: true, value };
          },
        )) as SyncLockResult<T>;
      }

      const currentMs = nowMs();
      const existingRecord = await appMetadata.get(ACTIVE_SYNC_LEASE_KEY);
      const existingLease = parseLease(existingRecord?.value);
      if (
        existingLease &&
        existingLease.ownerId !== ownerId &&
        existingLease.expiresAtMs > currentMs
      ) {
        return { acquired: false };
      }

      const nextLease: SyncLeaseRecord = {
        ownerId,
        expiresAtMs: currentMs + leaseTtlMs,
      };
      await appMetadata.set({
        key: ACTIVE_SYNC_LEASE_KEY,
        value: JSON.stringify(nextLease),
        updatedAt: new Date(currentMs).toISOString(),
      });

      try {
        const value = await task();
        return { acquired: true, value };
      } finally {
        const afterRecord = await appMetadata.get(ACTIVE_SYNC_LEASE_KEY);
        const afterLease = parseLease(afterRecord?.value);
        if (afterLease?.ownerId === ownerId) {
          await appMetadata.set({
            key: ACTIVE_SYNC_LEASE_KEY,
            value: null,
            updatedAt: new Date(nowMs()).toISOString(),
          });
        }
      }
    },
  };
}
