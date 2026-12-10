import type {
  IsoDateTimeString,
  TaxonomyNode,
  WatchItemCache,
} from '../domain';

export type WatchRemoteMode = 'LOCAL_NOOP' | 'REMOTE_SUPABASE';

export interface WatchPullApplyInput {
  items: readonly WatchItemCache[];
  withdrawnIds?: readonly string[];
  authoritativeSnapshot?: boolean;
  syncedAt: IsoDateTimeString;
  cursor?: string | null;
}

export interface WatchPullApplySummary {
  upsertedCount: number;
  removedCount: number;
  totalCachedCount: number;
  syncedAt: IsoDateTimeString;
}

/**
 * Local offline cache repository for scientific watch items (`watch_items_cache`).
 * Zero dependency on Dexie or browser globals.
 */
export interface WatchCacheRepository {
  listPublished(): Promise<WatchItemCache[]>;
  getById(id: string): Promise<WatchItemCache | null>;
  applyAuthoritativePull(input: WatchPullApplyInput): Promise<WatchPullApplySummary>;
  getLastSyncedAt(): Promise<IsoDateTimeString | null>;
  getSyncCursor(): Promise<string | null>;
}

export interface WatchRemotePullRequest {
  updatedSince?: IsoDateTimeString | null;
  cursor?: string | null;
  domainIds?: readonly string[];
  limit?: number;
}

export type WatchRemotePullResponse =
  | {
      kind: 'OK';
      items: readonly WatchItemCache[];
      withdrawnIds: readonly string[];
      authoritativeSnapshot: boolean;
      syncedAt: IsoDateTimeString;
      nextCursor?: string | null;
    }
  | {
      kind: 'NOT_CONFIGURED';
      message: string;
    }
  | {
      kind: 'OFFLINE';
      message: string;
    }
  | {
      kind: 'ERROR';
      code: string;
      message: string;
      retryable: boolean;
    };

/**
 * Remote scientific watch port isolated from Supabase SDK and network primitives (ADR-003).
 */
export interface WatchRemotePort {
  readonly mode: WatchRemoteMode;
  pullPublishedWatchItems(request?: WatchRemotePullRequest): Promise<WatchRemotePullResponse>;
}

export interface WatchOverview {
  items: WatchItemCache[];
  domains: TaxonomyNode[];
  sources: string[];
  lastSyncedAt: IsoDateTimeString | null;
  remoteMode: WatchRemoteMode;
}

export type WatchRefreshStatus = 'SYNCED' | 'LOCAL_ONLY' | 'OFFLINE' | 'ERROR';

export interface WatchRefreshResult {
  status: WatchRefreshStatus;
  upsertedCount: number;
  removedCount: number;
  totalCachedCount: number;
  lastSyncedAt: IsoDateTimeString | null;
  errorCode?: string;
  errorMessage?: string;
}

export interface ScientificWatchService {
  getOverview(): Promise<WatchOverview>;
  refreshFromRemote(): Promise<WatchRefreshResult>;
}
