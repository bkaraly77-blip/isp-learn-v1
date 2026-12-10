import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  WatchRemotePort,
  WatchRemotePullRequest,
  WatchRemotePullResponse,
} from '../../application';
import {
  IspLearnError,
  assertSafeWatchCacheItem,
  isWatchItemCacheable,
  isWatchItemWithdrawn,
  type WatchItemCache,
} from '../../domain';
import {
  parseOrThrow,
  remoteWatchRowSchema,
  remoteWithdrawnWatchRowSchema,
} from '../schemas';

export interface WatchRemoteQueryResult {
  rows: unknown[];
  withdrawnRows?: unknown[];
  errorMessage?: string;
}

export interface WatchSupabaseClientLike {
  fetchPublishedWatchRows(request: WatchRemotePullRequest): Promise<WatchRemoteQueryResult>;
  fetchWithdrawnWatchRows(updatedSince: string): Promise<{ rows: unknown[]; errorMessage?: string }>;
}

export interface SupabaseWatchAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  clientFactory?: (url: string, anonKey: string) => WatchSupabaseClientLike;
  isOnline?: () => boolean;
  now?: () => string;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function wrapSupabaseClient(client: SupabaseClient): WatchSupabaseClientLike {
  return {
    async fetchPublishedWatchRows(request: WatchRemotePullRequest) {
      let query = client
        .from('scientific_watch_items')
        .select(
          'id, title_fr, title_ar, summary_fr, summary_ar, source_name, source_url, published_at, domain_ids, status, reviewed_at, non_clinical_disclaimer, contains_real_patient_data, updated_at',
        )
        .eq('status', 'PUBLISHED')
        .order('published_at', { ascending: false });

      if (request.updatedSince) {
        query = query.gte('updated_at', request.updatedSince);
      }
      if (request.domainIds && request.domainIds.length > 0) {
        query = query.overlaps('domain_ids', [...request.domainIds]);
      }
      if (typeof request.limit === 'number' && request.limit > 0) {
        query = query.limit(request.limit);
      }

      const { data, error } = await query;
      if (error) {
        return { rows: [], errorMessage: error.message };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async fetchWithdrawnWatchRows(updatedSince: string) {
      const { data, error } = await client.rpc('isp_list_withdrawn_watch_ids', {
        p_updated_since: updatedSince,
      });
      if (error) {
        return { rows: [], errorMessage: error.message };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },
  };
}

/**
 * Supabase scientific watch remote adapter isolated in Infrastructure/remote (ADR-003).
 */
export function createSupabaseWatchAdapter(
  options: SupabaseWatchAdapterOptions,
): WatchRemotePort {
  const isOnline = options.isOnline ?? defaultIsOnline;
  const now = options.now ?? (() => new Date().toISOString());
  let clientInstance: WatchSupabaseClientLike | null = null;

  function getClient(): WatchSupabaseClientLike {
    if (!clientInstance) {
      if (options.clientFactory) {
        clientInstance = options.clientFactory(options.supabaseUrl, options.supabaseAnonKey);
      } else {
        const supabase = createClient(options.supabaseUrl, options.supabaseAnonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
        clientInstance = wrapSupabaseClient(supabase);
      }
    }
    return clientInstance;
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async pullPublishedWatchItems(
      request: WatchRemotePullRequest = {},
    ): Promise<WatchRemotePullResponse> {
      if (!isOnline()) {
        return {
          kind: 'OFFLINE',
          message:
            'Appareil hors ligne : lecture du cache local de veille scientifique sans requête distante.',
        };
      }

      try {
        const syncedAt = now();
        const client = getClient();
        const queryResult = await client.fetchPublishedWatchRows(request);

        if (queryResult.errorMessage) {
          return {
            kind: 'ERROR',
            code: 'WATCH_SYNC_ERROR',
            message: queryResult.errorMessage,
            retryable: true,
          };
        }

        const withdrawnIds = new Set<string>();
        const isIncremental = typeof request.updatedSince === 'string' && request.updatedSince.length > 0;

        if (isIncremental && request.updatedSince) {
          const withdrawnResult = await client.fetchWithdrawnWatchRows(request.updatedSince);
          if (withdrawnResult.errorMessage) {
            return {
              kind: 'ERROR',
              code: 'WATCH_SYNC_ERROR',
              message: withdrawnResult.errorMessage,
              retryable: true,
            };
          }

          for (const rawWithdrawn of withdrawnResult.rows) {
            const parsed = parseOrThrow(
              remoteWithdrawnWatchRowSchema,
              rawWithdrawn,
              'VALIDATION_ERROR',
              'Identifiant de veille retiré invalide.',
            );
            withdrawnIds.add(parsed.id);
          }
        }

        const items: WatchItemCache[] = [];
        for (const rawRow of queryResult.rows) {
          const row = parseOrThrow(
            remoteWatchRowSchema,
            rawRow,
            'VALIDATION_ERROR',
            'Élément de veille scientifique distant invalide.',
          );

          if (isWatchItemWithdrawn(row.status)) {
            withdrawnIds.add(row.id);
            continue;
          }

          if (!isWatchItemCacheable(row.status)) {
            continue;
          }

          const cacheItem: WatchItemCache = {
            id: row.id,
            title: {
              fr: row.title_fr,
              ...(row.title_ar ? { ar: row.title_ar } : {}),
            },
            summary: {
              fr: row.summary_fr,
              ...(row.summary_ar ? { ar: row.summary_ar } : {}),
            },
            sourceName: row.source_name,
            sourceUrl: row.source_url,
            publishedAt: row.published_at,
            domainIds: row.domain_ids,
            status: row.status,
            ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
            nonClinicalDisclaimer: row.non_clinical_disclaimer,
            containsRealPatientData: row.contains_real_patient_data,
            cachedAt: syncedAt,
          };

          assertSafeWatchCacheItem(cacheItem);
          items.push(cacheItem);
        }

        return {
          kind: 'OK',
          items,
          withdrawnIds: Array.from(withdrawnIds),
          authoritativeSnapshot: !isIncremental,
          syncedAt,
          nextCursor: syncedAt,
        };
      } catch (error: unknown) {
        if (error instanceof IspLearnError) {
          return {
            kind: 'ERROR',
            code: error.code,
            message: error.message,
            retryable: false,
          };
        }
        return {
          kind: 'ERROR',
          code: 'WATCH_SYNC_ERROR',
          message:
            error instanceof Error && error.message
              ? error.message
              : 'Impossible de synchroniser la veille scientifique.',
          retryable: true,
        };
      }
    },
  };
}
