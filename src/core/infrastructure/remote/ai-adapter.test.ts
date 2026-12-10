import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAiAssistantService } from '../../application';
import { IspLearnDatabase, createDexieRepositories } from '../index';
import {
  createAiAssistantAdapterFromEnv,
  createLocalNoopAiAdapter,
  createSupabaseAiAdapter,
  type AiEdgeClientLike,
} from './index';

const ragMigrationSql = import.meta.glob<string>(
  '../../../../supabase/migrations/202612100005_rag_document_chunks.sql',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const NOW = '2026-12-10T18:15:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-ai-adapter-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('SQL Migration 202612100005 — Corpus RAG PUBLISHED uniquement & RLS', () => {
  it('verrouille rag_document_chunks sur PUBLISHED, D-02, D-18, purge automatique et RPC filtrée', () => {
    const entries = Object.values(ragMigrationSql);
    expect(entries).toHaveLength(1);
    const sql = entries[0];

    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS vector');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.rag_document_chunks');
    expect(sql).toContain("status = 'PUBLISHED'::public.isp_editorial_status");
    expect(sql).toContain('non_clinical_disclaimer = true');
    expect(sql).toContain('contains_real_patient_data = false');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('isp_enforce_rag_chunk_guard');
    expect(sql).toContain('isp_purge_rag_chunks_on_editorial_status_change');
    expect(sql).toContain('isp_purge_rag_chunks_on_watch_status_change');
    expect(sql).toContain('isp_search_published_rag_chunks');
    expect(sql).toContain('GRANT SELECT ON TABLE public.rag_document_chunks TO authenticated');
  });
});

describe('AiAssistantPort & createAiAssistantService — Double Barrière D-18, Repli & Historique Volatile', () => {
  it('bascule proprement sur LOCAL_NOOP sans variables d’environnement et ne fait aucun appel réseau', async () => {
    const fromEnv = createAiAssistantAdapterFromEnv({});
    expect(fromEnv.mode).toBe('LOCAL_NOOP');
    await expect(
      fromEnv.query({ question: 'Rappeler les étapes d’asepsie', locale: 'fr' }),
    ).resolves.toMatchObject({ kind: 'NOT_CONFIGURED' });

    const noop = createLocalNoopAiAdapter();
    expect(noop.mode).toBe('LOCAL_NOOP');
    const service = createAiAssistantService({ port: noop });
    expect(service.mode).toBe('LOCAL_NOOP');

    const outcome = await service.ask({
      question: 'Quelles sont les précautions standard ?',
      locale: 'fr',
    });
    expect(outcome.kind).toBe('NOT_CONFIGURED');
    expect(service.getHistory()).toHaveLength(0);
  });

  it('retourne OFFLINE sans appeler Supabase lorsque l’appareil est hors-ligne', async () => {
    const invokeAiAssistant = vi.fn();
    const adapter = createSupabaseAiAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      isOnline: () => false,
      clientFactory: () => ({ invokeAiAssistant }),
    });

    const service = createAiAssistantService({
      port: adapter,
      isOnline: () => false,
    });

    const outcome = await service.ask({
      question: 'Quelles sont les étapes de la friction hydro-alcoolique ?',
      locale: 'fr',
    });
    expect(outcome.kind).toBe('OFFLINE');
    expect(invokeAiAssistant).not.toHaveBeenCalled();

    const directAdapterOffline = await adapter.query({
      question: 'Question test',
      locale: 'fr',
    });
    expect(directAdapterOffline.kind).toBe('OFFLINE');
    expect(invokeAiAssistant).not.toHaveBeenCalled();
  });

  it('bloque D-18 / BR-15 et REFUSED_CLINICAL côté client avant tout appel serveur', async () => {
    const invokeAiAssistant = vi.fn();
    const adapter = createSupabaseAiAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      isOnline: () => true,
      now: () => NOW,
      clientFactory: () => ({ invokeAiAssistant }),
    });

    const service = createAiAssistantService({
      port: adapter,
      isOnline: () => true,
      now: () => NOW,
    });

    const patientOutcome = await service.ask({
      question: 'Dossier NIN 198816001234567890, quelle surveillance ?',
      locale: 'fr',
    });
    expect(invokeAiAssistant).not.toHaveBeenCalled();
    expect(patientOutcome.kind).toBe('EXCHANGE');
    if (patientOutcome.kind === 'EXCHANGE') {
      expect(patientOutcome.entry.source).toBe('CLIENT_GUARD');
      expect(patientOutcome.entry.questionRedacted).toBe(true);
      expect(patientOutcome.entry.questionDisplay).toBe('');
      expect(patientOutcome.entry.response.status).toBe('REFUSED_PATIENT_DATA');
    }

    const clinicalOutcome = await service.ask({
      question: 'Quel diagnostic poser pour mon patient fébrile ?',
      locale: 'fr',
    });
    expect(invokeAiAssistant).not.toHaveBeenCalled();
    expect(clinicalOutcome.kind).toBe('EXCHANGE');
    if (clinicalOutcome.kind === 'EXCHANGE') {
      expect(clinicalOutcome.entry.source).toBe('CLIENT_GUARD');
      expect(clinicalOutcome.entry.questionRedacted).toBe(false);
      expect(clinicalOutcome.entry.response.status).toBe('REFUSED_CLINICAL');
    }
  });

  it('gère le rejet serveur HTTP 422 sans journaliser ni persister le prompt rejeté', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const sensitivePrompt = 'Question reformulée avec identifiant interne rare XYZ-998877';
    const invokeAiAssistant = vi.fn(async () => ({
      status: 422,
      errorCode: 'PATIENT_DATA_DETECTED',
      errorMessage: 'Rejet serveur 422',
    }));

    const adapter = createSupabaseAiAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      isOnline: () => true,
      now: () => NOW,
      clientFactory: () => ({ invokeAiAssistant }),
    });

    const service = createAiAssistantService({
      port: adapter,
      isOnline: () => true,
      now: () => NOW,
    });

    const outcome = await service.ask({
      question: sensitivePrompt,
      locale: 'fr',
    });

    expect(invokeAiAssistant).toHaveBeenCalledTimes(1);
    expect(outcome.kind).toBe('EXCHANGE');
    if (outcome.kind === 'EXCHANGE') {
      expect(outcome.entry.source).toBe('REMOTE_SERVER');
      expect(outcome.entry.questionRedacted).toBe(true);
      expect(outcome.entry.questionDisplay).toBe('');
      expect(outcome.entry.response.status).toBe('REFUSED_PATIENT_DATA');
      expect(outcome.entry.response.refusalReasonCode).toBe('PATIENT_DATA_DETECTED');
      expect(JSON.stringify(outcome)).not.toContain(sensitivePrompt);
    }

    // Aucune journalisation console ni persistance storage
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('valide les citations PUBLISHED contre le catalogue Dexie, rejette DRAFT/SUSPENDED et garde l’historique strictement volatile', async () => {
    const db = createTestDb('catalog-check');
    const repos = createDexieRepositories(db);
    await repos.catalog.saveResource({
      id: 'res-pub-1',
      slug: 'hygiene-mains',
      kind: 'PROCEDURE',
      title: { fr: 'Hygiène des mains' },
      summary: { fr: 'Procédure validée.' },
      learningObjectives: [{ fr: 'Maîtriser la friction.' }],
      domainIds: ['dom-1'],
      competencyIds: ['comp-1'],
      estimatedMinutes: 10,
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });
    await repos.catalog.saveResource({
      id: 'res-draft-1',
      slug: 'brouillon-test',
      kind: 'LESSON',
      title: { fr: 'Brouillon non publié' },
      summary: { fr: 'En cours.' },
      learningObjectives: [{ fr: 'Objectif.' }],
      domainIds: ['dom-1'],
      competencyIds: ['comp-1'],
      estimatedMinutes: 10,
      status: 'DRAFT',
      version: '0.1.0',
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });

    const fakeClient: AiEdgeClientLike = {
      async invokeAiAssistant(payload) {
        if (payload.question.includes('brouillon')) {
          return {
            status: 200,
            data: {
              status: 'ANSWERED',
              answerMarkdown: 'Réponse basée uniquement sur un brouillon.',
              citations: [
                {
                  resourceId: 'res-draft-1',
                  title: 'Brouillon non publié',
                  version: '0.1.0',
                },
              ],
              nonClinicalDisclaimer: true,
              generatedAt: NOW,
            },
          };
        }

        if (payload.question.includes('invalide')) {
          return {
            status: 200,
            data: {
              status: 'ANSWERED',
              answerMarkdown: 'Sans disclaimer',
              citations: [],
              nonClinicalDisclaimer: false,
              generatedAt: NOW,
            },
          };
        }

        return {
          status: 200,
          data: {
            status: 'ANSWERED',
            answerMarkdown: 'La friction hydro-alcoolique dure 20 à 30 secondes.',
            citations: [
              {
                resourceId: 'res-pub-1',
                title: 'Hygiène des mains',
                sectionId: 'sec-1',
                sectionHeading: 'Étapes de friction',
                version: '1.0.0',
                editorialStatus: 'PUBLISHED',
              },
            ],
            nonClinicalDisclaimer: true,
            generatedAt: NOW,
          },
        };
      },
    };

    const adapter = createSupabaseAiAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      isOnline: () => true,
      now: () => NOW,
      clientFactory: () => fakeClient,
    });

    const service = createAiAssistantService({
      port: adapter,
      catalog: repos.catalog,
      isOnline: () => true,
      now: () => NOW,
    });

    // 1. Réponse valide sourcée PUBLISHED
    const okOutcome = await service.ask({
      question: 'Combien de temps dure la friction hydro-alcoolique ?',
      locale: 'fr',
      contextResourceId: 'res-pub-1',
    });
    expect(okOutcome.kind).toBe('EXCHANGE');
    if (okOutcome.kind === 'EXCHANGE') {
      expect(okOutcome.entry.response.status).toBe('ANSWERED');
      expect(okOutcome.entry.response.citations).toHaveLength(1);
      expect(okOutcome.entry.response.citations[0]?.resourceId).toBe('res-pub-1');
    }

    // 2. Tentative de citation d'un DRAFT : bascule en NO_VERIFIED_SOURCE
    const draftOutcome = await service.ask({
      question: 'Que dit la ressource brouillon sur ce sujet ?',
      locale: 'fr',
    });
    expect(draftOutcome.kind).toBe('EXCHANGE');
    if (draftOutcome.kind === 'EXCHANGE') {
      expect(draftOutcome.entry.response.status).toBe('NO_VERIFIED_SOURCE');
      expect(draftOutcome.entry.response.citations).toEqual([]);
    }

    // 3. Réponse serveur invalide (Zod rejette nonClinicalDisclaimer: false)
    const invalidOutcome = await service.ask({
      question: 'Tester réponse invalide du serveur',
      locale: 'fr',
    });
    expect(invalidOutcome).toMatchObject({
      kind: 'ERROR',
      code: 'VALIDATION_ERROR',
    });

    // 4. Historique volatile en mémoire uniquement + effacement
    expect(service.getHistory()).toHaveLength(2);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    const outboxCount = await db.sync_outbox_meta.count();
    expect(outboxCount).toBe(0);

    service.clearHistory();
    expect(service.getHistory()).toHaveLength(0);
  });

  it('mappe explicitement les erreurs HTTP 401, 429 et 503', async () => {
    let status = 401;
    const adapter = createSupabaseAiAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      isOnline: () => true,
      now: () => NOW,
      clientFactory: () => ({
        async invokeAiAssistant() {
          return {
            status,
            errorMessage: `HTTP ${status}`,
          };
        },
      }),
    });

    await expect(
      adapter.query({ question: 'Question valide', locale: 'fr' }),
    ).resolves.toMatchObject({ kind: 'AUTH_REQUIRED' });

    status = 429;
    await expect(
      adapter.query({ question: 'Question valide', locale: 'fr' }),
    ).resolves.toMatchObject({
      kind: 'RESPONSE',
      response: { status: 'RATE_LIMITED', nonClinicalDisclaimer: true },
    });

    status = 503;
    await expect(
      adapter.query({ question: 'Question valide', locale: 'fr' }),
    ).resolves.toMatchObject({
      kind: 'ERROR',
      retryable: true,
    });
  });
});
