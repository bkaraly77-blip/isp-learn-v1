import { extractWatchSourceNames, isWatchItemCacheable, type IsoDateTimeString } from '../domain';
import type { CatalogRepository } from './repositories';
import type {
  ScientificWatchService,
  WatchCacheRepository,
  WatchOverview,
  WatchRefreshResult,
  WatchRemotePort,
} from './watch-port';

export interface ScientificWatchServiceDeps {
  watchCache: WatchCacheRepository;
  catalog: Pick<CatalogRepository, 'listTaxonomy'>;
  remote: WatchRemotePort;
  isOnline?: () => boolean;
  now?: () => IsoDateTimeString;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

/**
 * Application service orchestrating offline-first reading of `watch_items_cache`
 * and authoritative remote Pull synchronization (ADR-003 Volet A).
 */
export function createScientificWatchService(
  deps: ScientificWatchServiceDeps,
): ScientificWatchService {
  const isOnline = deps.isOnline ?? defaultIsOnline;
  const now = deps.now ?? (() => new Date().toISOString());

  return {
    async getOverview(): Promise<WatchOverview> {
      const [rawItems, domains, lastSyncedAt] = await Promise.all([
        deps.watchCache.listPublished(),
        deps.catalog.listTaxonomy('DOMAIN'),
        deps.watchCache.getLastSyncedAt(),
      ]);

      const publishedItems = rawItems
        .filter((item) => isWatchItemCacheable(item.status))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

      return {
        items: publishedItems,
        domains,
        sources: extractWatchSourceNames(publishedItems),
        lastSyncedAt,
        remoteMode: deps.remote.mode,
      };
    },

    async refreshFromRemote(): Promise<WatchRefreshResult> {
      const currentLastSyncedAt = await deps.watchCache.getLastSyncedAt();

      if (deps.remote.mode === 'LOCAL_NOOP') {
        const cached = await deps.watchCache.listPublished();
        return {
          status: 'LOCAL_ONLY',
          upsertedCount: 0,
          removedCount: 0,
          totalCachedCount: cached.length,
          lastSyncedAt: currentLastSyncedAt,
        };
      }

      if (!isOnline()) {
        const cached = await deps.watchCache.listPublished();
        return {
          status: 'OFFLINE',
          upsertedCount: 0,
          removedCount: 0,
          totalCachedCount: cached.length,
          lastSyncedAt: currentLastSyncedAt,
        };
      }

      const currentCursor = await deps.watchCache.getSyncCursor();
      const response = await deps.remote.pullPublishedWatchItems({
        updatedSince: currentLastSyncedAt,
        cursor: currentCursor,
      });

      if (response.kind === 'NOT_CONFIGURED') {
        const cached = await deps.watchCache.listPublished();
        return {
          status: 'LOCAL_ONLY',
          upsertedCount: 0,
          removedCount: 0,
          totalCachedCount: cached.length,
          lastSyncedAt: currentLastSyncedAt,
          errorMessage: response.message,
        };
      }

      if (response.kind === 'OFFLINE') {
        const cached = await deps.watchCache.listPublished();
        return {
          status: 'OFFLINE',
          upsertedCount: 0,
          removedCount: 0,
          totalCachedCount: cached.length,
          lastSyncedAt: currentLastSyncedAt,
          errorMessage: response.message,
        };
      }

      if (response.kind === 'ERROR') {
        const cached = await deps.watchCache.listPublished();
        return {
          status: 'ERROR',
          upsertedCount: 0,
          removedCount: 0,
          totalCachedCount: cached.length,
          lastSyncedAt: currentLastSyncedAt,
          errorCode: response.code,
          errorMessage: response.message,
        };
      }

      const applySummary = await deps.watchCache.applyAuthoritativePull({
        items: response.items,
        withdrawnIds: response.withdrawnIds,
        authoritativeSnapshot: response.authoritativeSnapshot,
        syncedAt: response.syncedAt || now(),
        cursor: response.nextCursor ?? response.syncedAt,
      });

      return {
        status: 'SYNCED',
        upsertedCount: applySummary.upsertedCount,
        removedCount: applySummary.removedCount,
        totalCachedCount: applySummary.totalCachedCount,
        lastSyncedAt: applySummary.syncedAt,
      };
    },
  };
}
