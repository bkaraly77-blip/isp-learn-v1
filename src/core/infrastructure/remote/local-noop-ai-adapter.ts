import type {
  AiAssistantPort,
  AiPortQueryResult,
  AiQueryRequest,
} from '../../application';

/**
 * Local-only no-op AiAssistantPort adapter used when no remote server is configured (ADR-003).
 * Guarantees zero network calls and directs learners to offline search (M15) and library (M05).
 */
export function createLocalNoopAiAdapter(): AiAssistantPort {
  return {
    mode: 'LOCAL_NOOP',

    async query(_request: AiQueryRequest): Promise<AiPortQueryResult> {
      void _request;
      return {
        kind: 'NOT_CONFIGURED',
        message: 'Mode local uniquement : aucun serveur Assistant IA n’est configuré.',
      };
    },
  };
}
