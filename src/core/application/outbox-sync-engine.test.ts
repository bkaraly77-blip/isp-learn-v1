import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createOutboxSyncEngine,
  type SyncTransportPort,
} from './index';
import {
  computeRetryDelayMs,
  type CanonicalResource,
  type PersonalNoteEntry,
  type ResourceContent,
  type SyncOutboxMetaRecord,
} from '../domain';
import {
  IspLearnDatabase,
  createBrowserSyncLock,
  createDexieRepositories,
  createLocalNoopSyncTransport,
  createSupabaseSyncTransport,
  type SyncEdgeClientLike,
} from '../infrastructure';

const NOW = '2026-12-10T15:00:00.000Z';
const STALE_TIME = '2026-12-10T14:50:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-sync-test-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

function makeOutboxRecord(
  overrides: Partial<SyncOutboxMetaRecord> & { id: string; idempotencyKey: string },
): SyncOutboxMetaRecord {
  return {
    entityStore: 'learning_events',
    entityId: `evt-${overrides.id}`,
    operation: 'CREATE',
    payload: {
      id: `evt-${overrides.id}`,
      resourceId: 'res-1',
      type: 'RESOURCE_STARTED',
      occurredAt: NOW,
    },
    baseRevision: null,
    clientTimestamp: NOW,
    status: 'PENDING',
    attemptCount: 0,
    nextRetryAt: null,
    inFlightSince: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('OutboxSyncEngine — Idempotence, Lots Bornés, Backoff, Pause 401, Conflits & SUSPENDED', () => {
  it('conserve le même idempotencyKey lors des retries et gère ALREADY_APPLIED', async () => {
    const db = createTestDb('idempotency');
    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    await repos.progress.appendLearningEvent({
      id: 'evt-idemp-1',
      resourceId: 'res-1',
      type: 'RESOURCE_COMPLETED',
      occurredAt: NOW,
    });

    const initialOutbox = await repos.outbox.listAll();
    expect(initialOutbox).toHaveLength(1);
    const fixedKey = initialOutbox[0].idempotencyKey;

    let attempt = 0;
    const seenKeys: string[] = [];
    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch(req) {
        attempt += 1;
        seenKeys.push(req.items[0].idempotencyKey);
        if (attempt === 1) {
          return {
            kind: 'RETRYABLE_ERROR',
            code: 'SYNC_TRANSPORT_ERROR',
            message: 'Timeout réseau',
          };
        }
        return {
          kind: 'OK',
          serverTime: NOW,
          results: [
            {
              outboxId: req.items[0].id,
              idempotencyKey: req.items[0].idempotencyKey,
              status: 'ALREADY_APPLIED',
              serverRevision: 'rev-10',
            },
          ],
        };
      },
      async pullDelta() {
        return {
          kind: 'OK',
          delta: { nextCursor: 'cursor-1', serverTime: NOW },
        };
      },
    };

    let clockMs = Date.parse(NOW);
    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      isOnline: () => true,
      now: () => new Date(clockMs).toISOString(),
      random: () => 0.5,
    });

    const firstRun = await engine.syncNow();
    expect(firstRun.executed).toBe(true);
    expect(firstRun.retryableCount).toBe(1);
    const afterRetryFail = await repos.outbox.getById(initialOutbox[0].id);
    expect(afterRetryFail?.status).toBe('FAILED_RETRYABLE');
    expect(afterRetryFail?.attemptCount).toBe(1);
    expect(afterRetryFail?.idempotencyKey).toBe(fixedKey);
    expect(afterRetryFail?.nextRetryAt).not.toBeNull();

    // Avant expiration du backoff, l'item n'est pas réessayé
    const tooEarly = await engine.syncNow();
    expect(tooEarly.pushedCount).toBe(0);

    // Après expiration du backoff (2000ms pour attempt 1)
    clockMs += computeRetryDelayMs(1, 0.5) + 100;
    const secondRun = await engine.syncNow();
    expect(secondRun.syncedCount).toBe(1);
    expect(seenKeys).toEqual([fixedKey, fixedKey]);
    expect((await repos.outbox.getById(initialOutbox[0].id))?.status).toBe('SYNCED');
  });

  it('découpe les envois en lots bornés (max 20 items et max 256 Ko) dans l’ordre causal', async () => {
    const db = createTestDb('bounded-batches');
    const repos = createDexieRepositories(db);

    const records: SyncOutboxMetaRecord[] = [];
    for (let i = 0; i < 25; i += 1) {
      const ts = new Date(Date.parse(NOW) + i * 1000).toISOString();
      records.push(
        makeOutboxRecord({
          id: `item-${String(i).padStart(2, '0')}`,
          idempotencyKey: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
          createdAt: ts,
          updatedAt: ts,
          clientTimestamp: ts,
        }),
      );
    }
    await repos.outbox.bulkPut(records);

    const batchSizes: number[] = [];
    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch(req) {
        batchSizes.push(req.items.length);
        return {
          kind: 'OK',
          serverTime: NOW,
          results: req.items.map((item) => ({
            outboxId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: 'APPLIED',
          })),
        };
      },
      async pullDelta() {
        return {
          kind: 'OK',
          delta: { nextCursor: 'cursor-batch', serverTime: NOW },
        };
      },
    };

    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });

    const result = await engine.syncNow();
    expect(batchSizes).toEqual([20, 5]);
    expect(result.pushedCount).toBe(25);
    expect(result.syncedCount).toBe(25);
  });

  it('met la synchronisation en pause propre sur 401 sans perte locale ni incrément d’erreur fatale', async () => {
    const db = createTestDb('pause-401');
    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    await repos.personalWorkspace.saveEntry({
      id: 'note-401',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Note conservée sur 401.',
      createdAt: NOW,
      updatedAt: NOW,
    });

    let rejectAuth = true;
    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch(req) {
        if (rejectAuth) {
          return { kind: 'AUTH_EXPIRED', message: 'JWT expiré' };
        }
        return {
          kind: 'OK',
          serverTime: NOW,
          results: req.items.map((item) => ({
            outboxId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: 'APPLIED',
            serverRevision: 'rev-1',
          })),
        };
      },
      async pullDelta() {
        return { kind: 'OK', delta: { nextCursor: 'cursor-401', serverTime: NOW } };
      },
    };

    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });

    const pausedResult = await engine.syncNow();
    expect(pausedResult.authExpired).toBe(true);
    expect(pausedResult.snapshot.mode).toBe('AUTH_REQUIRED');
    expect(pausedResult.snapshot.authPaused).toBe(true);

    const outboxAfter401 = await repos.outbox.listAll();
    expect(outboxAfter401).toHaveLength(1);
    expect(outboxAfter401[0]?.status).toBe('PENDING');
    expect(outboxAfter401[0]?.attemptCount).toBe(0);
    expect(await repos.personalWorkspace.getEntryById('note-401')).not.toBeNull();

    // Tant qu'on n'a pas réauthentifié, syncNow reste en pause
    const skippedWhilePaused = await engine.syncNow();
    expect(skippedWhilePaused.executed).toBe(false);
    expect(skippedWhilePaused.skippedReason).toBe('AUTH_PAUSED');

    // Reconnexion -> reprise et envoi réussi
    rejectAuth = false;
    await engine.resumeAfterReauth();
    const resumedResult = await engine.syncNow();
    expect(resumedResult.syncedCount).toBe(1);
    expect(resumedResult.snapshot.mode).toBe('UP_TO_DATE');
  });

  it('préserve sans écrasement une PersonalNoteEntry en conflit via copie locale horodatée', async () => {
    const db = createTestDb('note-conflict');
    const repos = createDexieRepositories(db, {
      outboxPolicy: { shouldEnqueue: () => true, now: () => NOW },
    });

    const localNote: PersonalNoteEntry = {
      id: 'note-shared-1',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Version locale de l’infirmier à préserver absolument.',
      createdAt: NOW,
      updatedAt: NOW,
      serverRevision: 'rev-1',
    };
    await repos.personalWorkspace.saveEntry(localNote);

    const remoteNote: PersonalNoteEntry = {
      id: 'note-shared-1',
      entryType: 'NOTE',
      resourceId: 'res-1',
      body: 'Version distante mise à jour depuis un autre appareil.',
      createdAt: NOW,
      updatedAt: '2026-12-10T15:02:00.000Z',
      serverRevision: 'rev-2',
    };

    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch(req) {
        return {
          kind: 'OK',
          serverTime: NOW,
          results: [
            {
              outboxId: req.items[0].id,
              idempotencyKey: req.items[0].idempotencyKey,
              status: 'CONFLICT',
              serverRevision: 'rev-2',
              remoteRecord: remoteNote as unknown as Record<string, unknown>,
            },
          ],
        };
      },
      async pullDelta() {
        return { kind: 'OK', delta: { nextCursor: 'cursor-conflict', serverTime: NOW } };
      },
    };

    const onDataMutated = vi.fn();
    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
      createId: () => 'note-conflict-copy-1',
      onDataMutated,
    });

    const result = await engine.syncNow();
    expect(result.conflictCopyCount).toBe(1);
    expect(result.syncedCount).toBe(1);
    expect(onDataMutated).toHaveBeenCalled();

    const allNotes = await repos.personalWorkspace.listEntries('NOTE');
    expect(allNotes).toHaveLength(2);
    const savedRemote = allNotes.find((n) => n.id === 'note-shared-1') as PersonalNoteEntry;
    const savedCopy = allNotes.find((n) => n.id === 'note-conflict-copy-1') as PersonalNoteEntry;

    expect(savedRemote.body).toBe(remoteNote.body);
    expect(savedCopy.body).toContain('[Conflit de synchronisation');
    expect(savedCopy.body).toContain(localNote.body);
  });

  it('retire immédiatement une ressource passée en statut SUSPENDED lors du pull et recalcule progress_projections', async () => {
    const db = createTestDb('pull-suspended');
    const repos = createDexieRepositories(db);

    const resource: CanonicalResource = {
      id: 'res-to-suspend',
      slug: 'res-to-suspend',
      kind: 'LESSON',
      title: { fr: 'Ressource publiée' },
      summary: { fr: 'Sera suspendue.' },
      learningObjectives: [{ fr: 'Objectif' }],
      domainIds: ['dom-1'],
      competencyIds: [],
      estimatedMinutes: 10,
      status: 'PUBLISHED',
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    };
    const content: ResourceContent = {
      resourceId: 'res-to-suspend',
      version: '1.0.0',
      locale: 'fr',
      sections: [{ id: 's1', heading: 'Titre', bodyMarkdown: 'Texte', order: 1 }],
      references: [],
      keyTakeaways: ['Point clé'],
      updatedAt: NOW,
    };

    await repos.catalog.saveResource(resource);
    await repos.catalog.saveResourceContent(content);
    await repos.progress.appendLearningEvent({
      id: 'evt-susp-1',
      resourceId: 'res-to-suspend',
      type: 'RESOURCE_COMPLETED',
      occurredAt: NOW,
    });

    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch() {
        return { kind: 'OK', serverTime: NOW, results: [] };
      },
      async pullDelta() {
        return {
          kind: 'OK',
          delta: {
            nextCursor: 'cursor-susp',
            serverTime: NOW,
            resources: [{ ...resource, status: 'SUSPENDED', updatedAt: NOW }],
          },
        };
      },
    };

    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });

    const result = await engine.syncNow();
    expect(result.removedSuspendedCount).toBe(1);
    expect(await repos.catalog.getResourceById('res-to-suspend')).toBeNull();
    expect(await repos.catalog.getResourceContent('res-to-suspend')).toBeNull();
    expect(await repos.progress.getProgressProjection('resource:res-to-suspend')).toBeNull();
  });

  it('gère le verrouillage multi-onglets (fallback bail app_metadata) et la récupération des IN_FLIGHT orphelins', async () => {
    const db = createTestDb('lock-recovery');
    const repos = createDexieRepositories(db);

    await repos.outbox.put(
      makeOutboxRecord({
        id: 'orphan-1',
        idempotencyKey: '22222222-2222-4222-8222-222222222222',
        status: 'IN_FLIGHT',
        inFlightSince: STALE_TIME,
      }),
    );

    const lockTabA = createBrowserSyncLock(repos.appMetadata, {
      useNavigatorLocks: false,
      ownerId: 'tab-a',
      nowMs: () => Date.parse(NOW),
    });
    const lockTabB = createBrowserSyncLock(repos.appMetadata, {
      useNavigatorLocks: false,
      ownerId: 'tab-b',
      nowMs: () => Date.parse(NOW),
    });

    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch(req) {
        return {
          kind: 'OK',
          serverTime: NOW,
          results: req.items.map((item) => ({
            outboxId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: 'APPLIED',
          })),
        };
      },
      async pullDelta() {
        return { kind: 'OK', delta: { nextCursor: 'c2', serverTime: NOW } };
      },
    };

    // Simule un bail actif détenu par tab-a
    const concurrentResult = await lockTabA.withExclusiveLock('isp-learn-outbox-sync', async () => {
      const engineTabB = createOutboxSyncEngine({
        outboxRepo: repos.outbox,
        syncStateRepo: repos.syncState,
        transport,
        lock: lockTabB,
        getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
        now: () => NOW,
      });
      return engineTabB.syncNow();
    });

    expect(concurrentResult.acquired).toBe(true);
    if (concurrentResult.acquired) {
      expect(concurrentResult.value.executed).toBe(false);
      expect(concurrentResult.value.skippedReason).toBe('LOCK_BUSY');
    }

    // Une fois le verrou libéré, tab-b récupère l'IN_FLIGHT orphelin (> 60s) et le synchronise
    const engineAfterRelease = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: lockTabB,
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });
    const recoveryResult = await engineAfterRelease.syncNow();
    expect(recoveryResult.syncedCount).toBe(1);
    expect((await repos.outbox.getById('orphan-1'))?.status).toBe('SYNCED');
  });

  it('classe les erreurs 400/422 en DEAD_LETTER sans boucle infinie et supporte le mode local no-op', async () => {
    const db = createTestDb('dead-letter-noop');
    const repos = createDexieRepositories(db);

    const noopTransport = createLocalNoopSyncTransport();
    const noopEngine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport: noopTransport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: false, isAuthenticated: false }),
      now: () => NOW,
    });
    const noopResult = await noopEngine.syncNow();
    expect(noopResult.executed).toBe(false);
    expect(noopResult.skippedReason).toBe('LOCAL_ONLY');
    expect(noopResult.snapshot.mode).toBe('LOCAL_ONLY');

    // Adaptateur Supabase transport traduit fidèlement 401, 429+Retry-After, 422, 200
    const mockResults = [
      { status: 401, errorMessage: 'Expired' },
      { status: 429, errorMessage: 'Too Many Requests', retryAfterSeconds: 45 },
      { status: 422, errorCode: 'D18_VIOLATION', errorMessage: 'Payload rejeté' },
      { status: 200, data: { results: [], serverTime: NOW } },
    ];
    const fakeClient: SyncEdgeClientLike = {
      async invokeSyncBatch() {
        return mockResults.shift()!;
      },
    };
    const supabaseTransport = createSupabaseSyncTransport({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      clientFactory: () => fakeClient,
      isOnline: () => true,
      now: () => NOW,
    });

    await expect(
      supabaseTransport.pushBatch({ deviceId: 'dev-1', items: [] }),
    ).resolves.toMatchObject({ kind: 'AUTH_EXPIRED' });
    await expect(
      supabaseTransport.pushBatch({ deviceId: 'dev-1', items: [] }),
    ).resolves.toMatchObject({ kind: 'RETRYABLE_ERROR', retryAfterSeconds: 45 });
    await expect(
      supabaseTransport.pushBatch({ deviceId: 'dev-1', items: [] }),
    ).resolves.toMatchObject({ kind: 'PERMANENT_ERROR', code: 'D18_VIOLATION' });
    await expect(
      supabaseTransport.pushBatch({ deviceId: 'dev-1', items: [] }),
    ).resolves.toMatchObject({ kind: 'OK' });

    // Enregistrement DEAD_LETTER dans l'engine puis abandon
    await repos.outbox.put(
      makeOutboxRecord({
        id: 'bad-item',
        idempotencyKey: '33333333-3333-4333-8333-333333333333',
      }),
    );
    const deadLetterEngine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport: {
        mode: 'REMOTE_SUPABASE',
        async pushBatch() {
          return { kind: 'PERMANENT_ERROR', code: 'HTTP_422', message: 'Validation serveur refusée' };
        },
        async pullDelta() {
          return { kind: 'OK', delta: { nextCursor: 'c3', serverTime: NOW } };
        },
      },
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });

    const dlResult = await deadLetterEngine.syncNow();
    expect(dlResult.deadLetterCount).toBe(1);
    expect(dlResult.snapshot.mode).toBe('ACTION_REQUIRED');
    expect((await deadLetterEngine.listDeadLetterItems())).toHaveLength(1);

    const afterDiscard = await deadLetterEngine.discardDeadLetterItem('bad-item');
    expect(afterDiscard.deadLetterCount).toBe(0);
  });

  it('préserve et fusionne les variantes FR et AR dans resource_contents lors du pull différentiel', async () => {
    const db = createTestDb('pull-bilingual-merge');
    const repos = createDexieRepositories(db);

    const resource = {
      id: 'res-bilingual-pull',
      slug: 'constantes-vitales',
      kind: 'LESSON' as const,
      title: { fr: 'Surveillance des constantes vitales', ar: 'مراقبة العلامات الحيوية' },
      summary: { fr: 'Résumé FR', ar: 'ملخص AR' },
      learningObjectives: [],
      domainIds: [],
      competencyIds: [],
      estimatedMinutes: 10,
      status: 'PUBLISHED' as const,
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true as const,
      containsRealPatientData: false as const,
    };

    const transport: SyncTransportPort = {
      mode: 'REMOTE_SUPABASE',
      async pushBatch() {
        return { kind: 'OK', serverTime: NOW, results: [] };
      },
      async pullDelta() {
        return {
          kind: 'OK',
          delta: {
            nextCursor: 'cursor-bilingual',
            serverTime: NOW,
            resources: [resource],
            resourceContents: [
              {
                resourceId: 'res-bilingual-pull',
                version: '1.0.0',
                locale: 'fr',
                sections: [
                  {
                    id: 'res-bilingual-pull-fr-1',
                    heading: 'Surveillance des constantes vitales',
                    bodyMarkdown: 'Texte français',
                    order: 0,
                  },
                ],
                references: [],
                keyTakeaways: [],
                updatedAt: NOW,
              },
              {
                resourceId: 'res-bilingual-pull',
                version: '1.0.0',
                locale: 'ar',
                sections: [
                  {
                    id: 'res-bilingual-pull-ar-1',
                    heading: 'مراقبة العلامات الحيوية',
                    bodyMarkdown: 'نص عربي',
                    order: 0,
                  },
                ],
                references: [],
                keyTakeaways: [],
                updatedAt: NOW,
              },
            ],
          },
        };
      },
    };

    const engine = createOutboxSyncEngine({
      outboxRepo: repos.outbox,
      syncStateRepo: repos.syncState,
      transport,
      lock: createBrowserSyncLock(repos.appMetadata, { useNavigatorLocks: false }),
      getAuthState: () => ({ isConfigured: true, isAuthenticated: true }),
      now: () => NOW,
    });

    await engine.syncNow();

    const stored = await repos.catalog.getResourceContent('res-bilingual-pull');
    expect(stored).not.toBeNull();
    expect(stored?.locale).toBe('fr');
    expect(stored?.locales?.fr?.sections[0]?.bodyMarkdown).toBe('Texte français');
    expect(stored?.locales?.ar?.sections[0]?.bodyMarkdown).toBe('نص عربي');
  });
});
