import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  SyncTransportPort,
  SyncTransportPullResponse,
  SyncTransportPushRequest,
  SyncTransportPushResponse,
} from '../../application';
import type { SyncBatchPushItemResult, SyncPullDelta } from '../../domain';

export interface SyncEdgeFunctionInvokeResult {
  status: number;
  data?: unknown;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
}

export interface SyncEdgeClientLike {
  invokeSyncBatch(
    payload:
      | { action: 'push'; deviceId: string; items: SyncTransportPushRequest['items'] }
      | { action: 'pull'; cursor: string | null },
  ): Promise<SyncEdgeFunctionInvokeResult>;
}

export interface SupabaseSyncTransportOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  functionName?: string;
  clientFactory?: (url: string, anonKey: string) => SyncEdgeClientLike;
  isOnline?: () => boolean;
  now?: () => string;
}

function parseRetryAfterHeader(raw: string | null | undefined): number | undefined {
  if (!raw) {
    return undefined;
  }
  const parsed = Number(raw.trim());
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    const deltaSeconds = Math.ceil((dateMs - Date.now()) / 1000);
    return deltaSeconds > 0 ? deltaSeconds : undefined;
  }
  return undefined;
}

function wrapSupabaseFunctionsClient(
  client: SupabaseClient,
  functionName: string,
): SyncEdgeClientLike {
  return {
    async invokeSyncBatch(payload) {
      const { data, error } = await client.functions.invoke(functionName, {
        body: payload,
      });

      if (!error) {
        return { status: 200, data };
      }

      const context = (error as { context?: unknown }).context;
      if (context && typeof context === 'object' && 'status' in context) {
        const response = context as Response;
        const status = typeof response.status === 'number' ? response.status : 500;
        const retryAfterSeconds =
          typeof response.headers?.get === 'function'
            ? parseRetryAfterHeader(response.headers.get('Retry-After'))
            : undefined;
        return {
          status,
          errorMessage: error.message,
          retryAfterSeconds,
        };
      }

      return {
        status: 0,
        errorCode: 'SYNC_TRANSPORT_ERROR',
        errorMessage: error.message || 'Erreur réseau lors de la synchronisation.',
      };
    },
  };
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function mapErrorStatus<T extends SyncTransportPushResponse | SyncTransportPullResponse>(
  result: SyncEdgeFunctionInvokeResult,
): T {
  if (result.status === 401) {
    return {
      kind: 'AUTH_EXPIRED',
      message:
        result.errorMessage ??
        'Session expirée (401) : reconnexion requise. Vos données locales restent intactes.',
    } as T;
  }

  if (
    result.status === 0 ||
    result.status === 408 ||
    result.status === 429 ||
    result.status >= 500
  ) {
    return {
      kind: 'RETRYABLE_ERROR',
      code:
        result.errorCode ??
        (result.status === 429 ? 'SYNC_RATE_LIMITED' : 'SYNC_TRANSPORT_ERROR'),
      message:
        result.errorMessage ??
        `Erreur transitoire du service de synchronisation (HTTP ${result.status}).`,
      ...(result.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: result.retryAfterSeconds }
        : {}),
    } as T;
  }

  return {
    kind: 'PERMANENT_ERROR',
    code: result.errorCode ?? `HTTP_${result.status}`,
    message:
      result.errorMessage ??
      `Rejet permanent du serveur de synchronisation (HTTP ${result.status}).`,
  } as T;
}

/**
 * Supabase Edge Function (`sync-batch`) transport adapter isolated in Infrastructure (ADR-002).
 */
export function createSupabaseSyncTransport(
  options: SupabaseSyncTransportOptions,
): SyncTransportPort {
  const functionName = options.functionName ?? 'sync-batch';
  const isOnline = options.isOnline ?? defaultIsOnline;
  const now = options.now ?? (() => new Date().toISOString());
  let clientInstance: SyncEdgeClientLike | null = null;

  function getClient(): SyncEdgeClientLike {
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
        clientInstance = wrapSupabaseFunctionsClient(supabase, functionName);
      }
    }
    return clientInstance;
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async pushBatch(request: SyncTransportPushRequest): Promise<SyncTransportPushResponse> {
      if (!isOnline()) {
        return {
          kind: 'RETRYABLE_ERROR',
          code: 'SYNC_OFFLINE',
          message: 'Appareil hors ligne : envoi Outbox différé sans perte locale.',
        };
      }

      try {
        const result = await getClient().invokeSyncBatch({
          action: 'push',
          deviceId: request.deviceId,
          items: request.items,
        });

        if (result.status >= 200 && result.status < 300) {
          const payload = (result.data ?? {}) as {
            results?: SyncBatchPushItemResult[];
            serverTime?: string;
          };
          return {
            kind: 'OK',
            results: Array.isArray(payload.results) ? payload.results : [],
            serverTime: typeof payload.serverTime === 'string' ? payload.serverTime : now(),
          };
        }

        return mapErrorStatus<SyncTransportPushResponse>(result);
      } catch (error: unknown) {
        return {
          kind: 'RETRYABLE_ERROR',
          code: 'SYNC_TRANSPORT_ERROR',
          message:
            error instanceof Error && error.message
              ? error.message
              : 'Erreur réseau lors de l’envoi Outbox.',
        };
      }
    },

    async pullDelta(cursor: string | null): Promise<SyncTransportPullResponse> {
      if (!isOnline()) {
        return {
          kind: 'RETRYABLE_ERROR',
          code: 'SYNC_OFFLINE',
          message: 'Appareil hors ligne : récupération distante différée.',
        };
      }

      try {
        const result = await getClient().invokeSyncBatch({
          action: 'pull',
          cursor,
        });

        if (result.status >= 200 && result.status < 300) {
          const payload = (result.data ?? {}) as { delta?: SyncPullDelta } & Partial<SyncPullDelta>;
          const delta: SyncPullDelta = payload.delta ?? {
            nextCursor: typeof payload.nextCursor === 'string' ? payload.nextCursor : cursor ?? now(),
            serverTime: typeof payload.serverTime === 'string' ? payload.serverTime : now(),
            ...payload,
          };
          return {
            kind: 'OK',
            delta,
          };
        }

        return mapErrorStatus<SyncTransportPullResponse>(result);
      } catch (error: unknown) {
        return {
          kind: 'RETRYABLE_ERROR',
          code: 'SYNC_TRANSPORT_ERROR',
          message:
            error instanceof Error && error.message
              ? error.message
              : 'Erreur réseau lors du pull différentiel.',
        };
      }
    },
  };
}
