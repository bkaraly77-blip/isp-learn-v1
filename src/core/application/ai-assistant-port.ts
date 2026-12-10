import type {
  AiQueryRequest,
  AiQueryResponse,
  IsoDateTimeString,
  LocaleCode,
} from '../domain';

export type AiAssistantMode = 'LOCAL_NOOP' | 'REMOTE_SUPABASE';

export type AiPortQueryResult =
  | {
      kind: 'RESPONSE';
      response: AiQueryResponse;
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
      kind: 'AUTH_REQUIRED';
      message: string;
    }
  | {
      kind: 'ERROR';
      code: string;
      message: string;
      retryable: boolean;
    };

/**
 * Port for the RAG documentary AI Assistant (M07), isolated from Supabase and network APIs (ADR-003).
 */
export interface AiAssistantPort {
  readonly mode: AiAssistantMode;
  query(request: AiQueryRequest): Promise<AiPortQueryResult>;
}

export interface AiExchangeEntry {
  id: string;
  questionRedacted: boolean;
  questionDisplay: string;
  locale: LocaleCode;
  contextResourceId?: string;
  response: AiQueryResponse;
  source: 'CLIENT_GUARD' | 'REMOTE_SERVER';
  createdAt: IsoDateTimeString;
}

export type AiServiceAskOutcome =
  | {
      kind: 'EXCHANGE';
      entry: AiExchangeEntry;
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
      kind: 'AUTH_REQUIRED';
      message: string;
    }
  | {
      kind: 'ERROR';
      code: string;
      message: string;
      retryable: boolean;
    };

export interface AiAssistantService {
  readonly mode: AiAssistantMode;
  ask(request: AiQueryRequest): Promise<AiServiceAskOutcome>;
  getHistory(): readonly AiExchangeEntry[];
  clearHistory(): void;
}
