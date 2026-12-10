import type {
  WatchCacheRepository,
  WatchPullApplyInput,
  WatchPullApplySummary,
} from '../application';
import {
  IspLearnError,
  assertSafeWatchCacheItem,
  isWatchItemCacheable,
  type IsoDateTimeString,
  type WatchItemCache,
} from '../domain';
import type { IspLearnDatabase } from './database';
import { appMetadataRecordSchema, parseOrThrow, watchItemCacheSchema } from './schemas';

const WATCH_LAST_SYNCED_AT_KEY = 'watch_last_synced_at';
const WATCH_SYNC_CURSOR_KEY = 'watch_sync_cursor';

async function wrapWatchRead<T>(operation: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_READ_ERROR',
      `Échec de lecture IndexedDB (${operation}).`,
      { cause: error },
    );
  }
}

async function wrapWatchWrite<T>(operation: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_WRITE_ERROR',
      `Échec d’écriture IndexedDB (${operation}).`,
      { cause: error },
    );
  }
}

/**
 * Offline-first Dexie persistence for `watch_items_cache` (M06).
 * Reads exclusively from IndexedDB and purges SUSPENDED / ARCHIVED items immediately on pull.
 */
export class DexieWatchCacheRepository implements WatchCacheRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async listPublished(): Promise<WatchItemCache[]> {
    return wrapWatchRead('watch_items_cache.listPublished', async () => {
      const rows = await this.db.watch_items_cache.toArray();
      return rows
        .filter((item) => isWatchItemCacheable(item.status))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    });
  }

  async getById(id: string): Promise<WatchItemCache | null> {
    return wrapWatchRead('watch_items_cache.get', async () => {
      const found = await this.db.watch_items_cache.get(id);
      if (!found || !isWatchItemCacheable(found.status)) {
        return null;
      }
      return found;
    });
  }

  async getLastSyncedAt(): Promise<IsoDateTimeString | null> {
    return wrapWatchRead('app_metadata.getWatchLastSyncedAt', async () => {
      const record = await this.db.app_metadata.get(WATCH_LAST_SYNCED_AT_KEY);
      return record && typeof record.value === 'string' && record.value.length > 0
        ? record.value
        : null;
    });
  }

  async getSyncCursor(): Promise<string | null> {
    return wrapWatchRead('app_metadata.getWatchSyncCursor', async () => {
      const record = await this.db.app_metadata.get(WATCH_SYNC_CURSOR_KEY);
      return record && typeof record.value === 'string' && record.value.length > 0
        ? record.value
        : null;
    });
  }

  async applyAuthoritativePull(input: WatchPullApplyInput): Promise<WatchPullApplySummary> {
    const validatedItems = input.items.map((raw) =>
      parseOrThrow(
        watchItemCacheSchema,
        {
          ...raw,
          cachedAt: input.syncedAt,
        },
        'VALIDATION_ERROR',
        'Élément de veille scientifique invalide.',
      ),
    );

    const idsToDelete = new Set<string>(input.withdrawnIds ?? []);
    const safePublishedItems: WatchItemCache[] = [];

    for (const item of validatedItems) {
      if (!isWatchItemCacheable(item.status)) {
        idsToDelete.add(item.id);
        continue;
      }
      assertSafeWatchCacheItem(item);
      safePublishedItems.push(item);
    }

    const lastSyncedRecord = parseOrThrow(
      appMetadataRecordSchema,
      {
        key: WATCH_LAST_SYNCED_AT_KEY,
        value: input.syncedAt,
        updatedAt: input.syncedAt,
      },
      'VALIDATION_ERROR',
      'Horodatage de synchronisation de veille invalide.',
    );

    const cursorRecord =
      input.cursor !== undefined && input.cursor !== null && input.cursor.trim().length > 0
        ? parseOrThrow(
            appMetadataRecordSchema,
            {
              key: WATCH_SYNC_CURSOR_KEY,
              value: input.cursor,
              updatedAt: input.syncedAt,
            },
            'VALIDATION_ERROR',
            'Curseur de synchronisation de veille invalide.',
          )
        : null;

    return wrapWatchWrite('watch_items_cache.applyAuthoritativePull', async () => {
      return this.db.transaction(
        'rw',
        [this.db.watch_items_cache, this.db.app_metadata],
        async () => {
          const existingRows = await this.db.watch_items_cache.toArray();
          const publishedIdSet = new Set(safePublishedItems.map((item) => item.id));

          if (input.authoritativeSnapshot) {
            for (const existing of existingRows) {
              if (!publishedIdSet.has(existing.id)) {
                idsToDelete.add(existing.id);
              }
            }
          } else {
            for (const existing of existingRows) {
              if (!isWatchItemCacheable(existing.status)) {
                idsToDelete.add(existing.id);
              }
            }
          }

          let removedCount = 0;
          for (const idToDelete of idsToDelete) {
            const existed = existingRows.some((row) => row.id === idToDelete);
            await this.db.watch_items_cache.delete(idToDelete);
            if (existed) {
              removedCount += 1;
            }
          }

          if (safePublishedItems.length > 0) {
            await this.db.watch_items_cache.bulkPut(safePublishedItems);
          }

          const metadataUpdates = cursorRecord
            ? [lastSyncedRecord, cursorRecord]
            : [lastSyncedRecord];
          await this.db.app_metadata.bulkPut(metadataUpdates);

          const remainingPublished = await this.db.watch_items_cache
            .filter((row) => isWatchItemCacheable(row.status))
            .count();

          return {
            upsertedCount: safePublishedItems.length,
            removedCount,
            totalCachedCount: remainingPublished,
            syncedAt: input.syncedAt,
          };
        },
      );
    });
  }
}
