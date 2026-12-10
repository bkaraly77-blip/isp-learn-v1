import {
  AI_QUESTION_MAX_LENGTH,
  detectClinicalRequest,
  evaluateAiPromptPatientSafety,
  validateAiRagResponse,
  type AiQueryRequest,
  type EditorialStatus,
  type IsoDateTimeString,
} from '../domain';
import type {
  AiAssistantPort,
  AiAssistantService,
  AiExchangeEntry,
  AiServiceAskOutcome,
} from './ai-assistant-port';
import type { CatalogRepository } from './repositories';

const MAX_VOLATILE_HISTORY_ENTRIES = 50;

export interface AiAssistantServiceDeps {
  port: AiAssistantPort;
  catalog?: Pick<CatalogRepository, 'listResources'>;
  isOnline?: () => boolean;
  now?: () => IsoDateTimeString;
  createId?: () => string;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function defaultNow(): IsoDateTimeString {
  return new Date().toISOString();
}

function defaultCreateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ai-exchange-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Application service for the RAG documentary AI Assistant (M07).
 * Enforces D-18 / BR-15 client barrier, D-02 non-clinical guardrails,
 * verified PUBLISHED citations, and strictly volatile in-memory session history.
 */
export function createAiAssistantService(deps: AiAssistantServiceDeps): AiAssistantService {
  const isOnline = deps.isOnline ?? defaultIsOnline;
  const now = deps.now ?? defaultNow;
  const createId = deps.createId ?? defaultCreateId;
  let volatileHistory: AiExchangeEntry[] = [];

  function pushVolatileEntry(entry: AiExchangeEntry): void {
    volatileHistory = [...volatileHistory, entry].slice(-MAX_VOLATILE_HISTORY_ENTRIES);
  }

  async function loadKnownResourceStatuses(): Promise<
    ReadonlyMap<string, EditorialStatus> | undefined
  > {
    if (!deps.catalog) {
      return undefined;
    }
    try {
      const resources = await deps.catalog.listResources();
      const statusMap = new Map<string, EditorialStatus>();
      for (const resource of resources) {
        statusMap.set(resource.id, resource.status);
      }
      return statusMap;
    } catch {
      return undefined;
    }
  }

  return {
    mode: deps.port.mode,

    async ask(request: AiQueryRequest): Promise<AiServiceAskOutcome> {
      const trimmedQuestion = request.question.trim();

      if (trimmedQuestion.length === 0) {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: 'Veuillez saisir une question documentaire avant d’envoyer.',
          retryable: false,
        };
      }

      if (trimmedQuestion.length > AI_QUESTION_MAX_LENGTH) {
        return {
          kind: 'ERROR',
          code: 'VALIDATION_ERROR',
          message: `La question dépasse la limite autorisée de ${AI_QUESTION_MAX_LENGTH} caractères.`,
          retryable: false,
        };
      }

      if (deps.port.mode === 'LOCAL_NOOP') {
        return {
          kind: 'NOT_CONFIGURED',
          message: 'Mode local uniquement : aucun serveur Assistant IA n’est configuré.',
        };
      }

      if (!isOnline()) {
        return {
          kind: 'OFFLINE',
          message:
            'Appareil hors ligne : l’Assistant IA nécessite une connexion. Utilisez la recherche locale ou la bibliothèque.',
        };
      }

      const timestamp = now();

      // Barrière 1 (D-18 / BR-15) : blocage synchrone avant tout appel réseau
      const patientSafety = evaluateAiPromptPatientSafety(trimmedQuestion);
      if (!patientSafety.safe) {
        const entry: AiExchangeEntry = {
          id: createId(),
          questionRedacted: true,
          questionDisplay: '',
          locale: request.locale,
          ...(request.contextResourceId ? { contextResourceId: request.contextResourceId } : {}),
          response: {
            status: 'REFUSED_PATIENT_DATA',
            citations: [],
            refusalReasonCode: patientSafety.ruleCodes.join(',') || 'PATIENT_DATA_DETECTED',
            nonClinicalDisclaimer: true,
            generatedAt: timestamp,
          },
          source: 'CLIENT_GUARD',
          createdAt: timestamp,
        };
        pushVolatileEntry(entry);
        return { kind: 'EXCHANGE', entry };
      }

      // Garde-fou D-02 : refus des demandes cliniques, diagnostiques ou posologiques personnalisées
      const clinicalDetection = detectClinicalRequest(trimmedQuestion);
      if (clinicalDetection.isClinical) {
        const entry: AiExchangeEntry = {
          id: createId(),
          questionRedacted: false,
          questionDisplay: trimmedQuestion,
          locale: request.locale,
          ...(request.contextResourceId ? { contextResourceId: request.contextResourceId } : {}),
          response: {
            status: 'REFUSED_CLINICAL',
            citations: [],
            refusalReasonCode: clinicalDetection.reasonCode ?? 'CLINICAL_REQUEST_REFUSED',
            nonClinicalDisclaimer: true,
            generatedAt: timestamp,
          },
          source: 'CLIENT_GUARD',
          createdAt: timestamp,
        };
        pushVolatileEntry(entry);
        return { kind: 'EXCHANGE', entry };
      }

      const portResult = await deps.port.query({
        question: trimmedQuestion,
        locale: request.locale,
        ...(request.contextResourceId ? { contextResourceId: request.contextResourceId } : {}),
      });

      if (portResult.kind !== 'RESPONSE') {
        return portResult;
      }

      const knownResourceStatuses = await loadKnownResourceStatuses();
      const validatedResponse = validateAiRagResponse(portResult.response, {
        knownResourceStatuses,
        nowIso: timestamp,
      });

      const isPatientDataRejected = validatedResponse.status === 'REFUSED_PATIENT_DATA';
      const entry: AiExchangeEntry = {
        id: createId(),
        questionRedacted: isPatientDataRejected,
        questionDisplay: isPatientDataRejected ? '' : trimmedQuestion,
        locale: request.locale,
        ...(request.contextResourceId ? { contextResourceId: request.contextResourceId } : {}),
        response: validatedResponse,
        source: 'REMOTE_SERVER',
        createdAt: timestamp,
      };
      pushVolatileEntry(entry);

      return { kind: 'EXCHANGE', entry };
    },

    getHistory(): readonly AiExchangeEntry[] {
      return [...volatileHistory];
    },

    clearHistory(): void {
      volatileHistory = [];
    },
  };
}
