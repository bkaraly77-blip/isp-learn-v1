import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  IspLearnError,
  evaluateAiPromptPatientSafety,
  type AiAssistantPort,
  type AiPortQueryResult,
  type AiQueryRequest,
} from '../../application';
import { aiQueryResponseSchema, parseOrThrow } from '../schemas';

export interface AiEdgeFunctionInvokeResult {
  status: number;
  data?: unknown;
  errorCode?: string;
  errorMessage?: string;
}

export interface AiEdgeClientLike {
  invokeAiAssistant(payload: {
    question: string;
    locale: 'fr' | 'ar';
    contextResourceId?: string;
  }): Promise<AiEdgeFunctionInvokeResult>;
}

export interface SupabaseAiAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  functionName?: string;
  clientFactory?: (url: string, anonKey: string) => AiEdgeClientLike;
  isOnline?: () => boolean;
  now?: () => string;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function extractErrorCodeFromData(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') {
    return undefined;
  }
  const candidate = (data as { code?: unknown; refusalReasonCode?: unknown }).code;
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    return candidate.trim();
  }
  const refusalCode = (data as { refusalReasonCode?: unknown }).refusalReasonCode;
  if (typeof refusalCode === 'string' && refusalCode.trim().length > 0) {
    return refusalCode.trim();
  }
  return undefined;
}

function wrapSupabaseAiFunctionsClient(
  client: SupabaseClient,
  functionName: string,
): AiEdgeClientLike {
  return {
    async invokeAiAssistant(payload) {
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
        let parsedCode: string | undefined;
        if (typeof response.clone === 'function') {
          try {
            const bodyJson: unknown = await response.clone().json();
            parsedCode = extractErrorCodeFromData(bodyJson);
          } catch {
            parsedCode = undefined;
          }
        }
        return {
          status,
          errorCode: parsedCode,
          errorMessage: error.message,
        };
      }

      return {
        status: 0,
        errorCode: 'AI_ASSISTANT_ERROR',
        errorMessage: error.message || 'Erreur réseau lors de la requête à l’Assistant IA.',
      };
    },
  };
}

/**
 * Supabase Edge Function (`ai-assistant`) RAG adapter isolated in Infrastructure/remote (ADR-003).
 * Never logs rejected prompts (HTTP 422) and never sends learner identity fields to the LLM endpoint.
 */
export function createSupabaseAiAdapter(options: SupabaseAiAdapterOptions): AiAssistantPort {
  const functionName = options.functionName ?? 'ai-assistant';
  const isOnline = options.isOnline ?? defaultIsOnline;
  const now = options.now ?? (() => new Date().toISOString());
  let clientInstance: AiEdgeClientLike | null = null;

  function getClient(): AiEdgeClientLike {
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
        clientInstance = wrapSupabaseAiFunctionsClient(supabase, functionName);
      }
    }
    return clientInstance;
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async query(request: AiQueryRequest): Promise<AiPortQueryResult> {
      if (!isOnline()) {
        return {
          kind: 'OFFLINE',
          message:
            'Appareil hors ligne : l’Assistant IA nécessite une connexion. Utilisez la recherche locale.',
        };
      }

      // Défense en profondeur : ne jamais émettre un prompt contenant des identifiants patient
      const safety = evaluateAiPromptPatientSafety(request.question);
      if (!safety.safe) {
        return {
          kind: 'RESPONSE',
          response: {
            status: 'REFUSED_PATIENT_DATA',
            citations: [],
            refusalReasonCode: safety.ruleCodes.join(',') || 'PATIENT_DATA_DETECTED',
            nonClinicalDisclaimer: true,
            generatedAt: now(),
          },
        };
      }

      try {
        const result = await getClient().invokeAiAssistant({
          question: request.question,
          locale: request.locale,
          ...(request.contextResourceId ? { contextResourceId: request.contextResourceId } : {}),
        });

        // Barrière 2 (serveur HTTP 422) : rejet strict sans journalisation ni reprise du prompt
        if (result.status === 422) {
          return {
            kind: 'RESPONSE',
            response: {
              status: 'REFUSED_PATIENT_DATA',
              citations: [],
              refusalReasonCode: result.errorCode ?? 'SERVER_PATIENT_DATA_DETECTED',
              nonClinicalDisclaimer: true,
              generatedAt: now(),
            },
          };
        }

        if (result.status === 401 || result.status === 403) {
          return {
            kind: 'AUTH_REQUIRED',
            message:
              'Connexion requise ou session expirée pour interroger l’Assistant IA (401/403).',
          };
        }

        if (result.status === 429) {
          return {
            kind: 'RESPONSE',
            response: {
              status: 'RATE_LIMITED',
              citations: [],
              refusalReasonCode: result.errorCode ?? 'RATE_LIMITED',
              nonClinicalDisclaimer: true,
              generatedAt: now(),
            },
          };
        }

        if (result.status >= 200 && result.status < 300) {
          const parsed = parseOrThrow(
            aiQueryResponseSchema,
            result.data,
            'VALIDATION_ERROR',
            'Réponse distante de l’Assistant IA invalide.',
          );
          return {
            kind: 'RESPONSE',
            response: parsed,
          };
        }

        const retryable =
          result.status === 0 || result.status === 408 || result.status >= 500;
        return {
          kind: 'ERROR',
          code: result.errorCode ?? `HTTP_${result.status}`,
          message:
            result.errorMessage && result.errorMessage.trim().length > 0
              ? result.errorMessage
              : `Le service Assistant IA a retourné une erreur (HTTP ${result.status}).`,
          retryable,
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
          code: 'AI_ASSISTANT_ERROR',
          message:
            error instanceof Error && error.message
              ? error.message
              : 'Impossible de joindre le service Assistant IA.',
          retryable: true,
        };
      }
    },
  };
}
