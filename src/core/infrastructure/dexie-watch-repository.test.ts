import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IspLearnError, type WatchItemCache } from '../domain';
import { IspLearnDatabase, createDexieRepositories } from './index';

const NOW = '2026-12-10T11:00:00.000Z';
const LATER = '2026-12-10T12:00:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

function createTestDatabase(suffix: string): IspLearnDatabase {
  const dbName = `isp-learn-watch-test-${suffix}-${Math.random().toString(36).slice(2, 10)}`;
  const db = new IspLearnDatabase(dbName);
  activeDbs.push(db);
  return db;
}

function makeWatchItem(overrides: Partial<WatchItemCache> = {}): WatchItemCache {
  return {
    id: 'watch-1',
    title: {
      fr: 'Surveillance des abords veineux',
      ar: 'مراقبة المنافذ الوريدية',
    },
    summary: {
      fr: 'Synthèse documentaire sur la prévention des infections liées aux cathéters.',
      ar: 'ملخص وثائقي حول الوقاية من العدوى المرتبطة بالقساطر.',
    },
    sourceName: 'OMS',
    sourceUrl: 'https://www.who.int/publications/catheters',
    publishedAt: '2026-12-09T08:00:00.000Z',
    domainIds: ['dom-hygiene'],
    status: 'PUBLISHED',
    reviewedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
    cachedAt: NOW,
    ...overrides,
  };
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('DexieWatchCacheRepository — Cache hors-ligne watch_items_cache', () => {
  it('persiste les fiches PUBLISHED, les lit hors-ligne par date décroissante et stocke le dernier horodatage', async () => {
    const db = createTestDatabase('persist-read');
    const repos = createDexieRepositories(db);

    const older = makeWatchItem({
      id: 'watch-old',
      publishedAt: '2026-11-15T08:00:00.000Z',
    });
    const newer = makeWatchItem({
      id: 'watch-new',
      sourceName: 'MSP Algérie',
      publishedAt: '2026-12-09T10:00:00.000Z',
    });

    const summary = await repos.watchCache.applyAuthoritativePull({
      items: [older, newer],
      authoritativeSnapshot: true,
      syncedAt: NOW,
      cursor: 'cursor-1',
    });

    expect(summary).toEqual({
      upsertedCount: 2,
      removedCount: 0,
      totalCachedCount: 2,
      syncedAt: NOW,
    });

    const listed = await repos.watchCache.listPublished();
    expect(listed.map((item) => item.id)).toEqual(['watch-new', 'watch-old']);
    expect(await repos.watchCache.getById('watch-new')).toMatchObject({ id: 'watch-new' });
    expect(await repos.watchCache.getLastSyncedAt()).toBe(NOW);
    expect(await repos.watchCache.getSyncCursor()).toBe('cursor-1');
  });

  it('retire immédiatement du cache local tout item passé en SUSPENDED ou ARCHIVED (via withdrawnIds, statut ou snapshot)', async () => {
    const db = createTestDatabase('purge-suspended');
    const repos = createDexieRepositories(db);

    await repos.watchCache.applyAuthoritativePull({
      items: [
        makeWatchItem({ id: 'w-1' }),
        makeWatchItem({ id: 'w-2', publishedAt: '2026-12-08T08:00:00.000Z' }),
        makeWatchItem({ id: 'w-3', publishedAt: '2026-12-07T08:00:00.000Z' }),
      ],
      authoritativeSnapshot: true,
      syncedAt: NOW,
    });

    expect((await repos.watchCache.listPublished()).map((i) => i.id)).toEqual([
      'w-1',
      'w-2',
      'w-3',
    ]);

    // 1. Retrait via withdrawnIds + item SUSPENDED dans le payload
    const pull2 = await repos.watchCache.applyAuthoritativePull({
      items: [makeWatchItem({ id: 'w-2', status: 'SUSPENDED' })],
      withdrawnIds: ['w-3'],
      authoritativeSnapshot: false,
      syncedAt: LATER,
    });

    expect(pull2.removedCount).toBe(2);
    expect(pull2.totalCachedCount).toBe(1);
    expect((await repos.watchCache.listPublished()).map((i) => i.id)).toEqual(['w-1']);
    expect(await db.watch_items_cache.get('w-2')).toBeUndefined();
    expect(await db.watch_items_cache.get('w-3')).toBeUndefined();

    // 2. Retrait via snapshot autoritaire vide
    const pull3 = await repos.watchCache.applyAuthoritativePull({
      items: [],
      authoritativeSnapshot: true,
      syncedAt: '2026-12-10T13:00:00.000Z',
    });

    expect(pull3.removedCount).toBe(1);
    expect(pull3.totalCachedCount).toBe(0);
    expect(await repos.watchCache.listPublished()).toEqual([]);
  });

  it('rejette les données patient (D-18) et expose des erreurs explicites IndexedDB (D-23)', async () => {
    const db = createTestDatabase('d18-and-errors');
    const repos = createDexieRepositories(db);

    await expect(
      repos.watchCache.applyAuthoritativePull({
        items: [
          makeWatchItem({
            id: 'w-unsafe',
            summary: { fr: 'Patient: Ahmed B. téléphone 0661223344' },
          }),
        ],
        syncedAt: NOW,
      }),
    ).rejects.toMatchObject({
      code: 'PATIENT_DATA_DETECTED',
    });

    expect(await db.watch_items_cache.count()).toBe(0);

    vi.spyOn(db.watch_items_cache, 'toArray').mockRejectedValueOnce(new Error('IDB read failure'));
    await expect(repos.watchCache.listPublished()).rejects.toBeInstanceOf(IspLearnError);
  });

  it('purge aussi les items ARCHIVED lors du pull différentiel Outbox Sync', async () => {
    const db = createTestDatabase('outbox-sync-watch-purge');
    const repos = createDexieRepositories(db);

    await repos.watchCache.applyAuthoritativePull({
      items: [makeWatchItem({ id: 'w-keep' }), makeWatchItem({ id: 'w-archive' })],
      syncedAt: NOW,
    });

    const summary = await repos.syncState.applyPullDeltaAndRecomputeProjections(
      {
        nextCursor: 'cur-2',
        serverTime: LATER,
        watchItems: [makeWatchItem({ id: 'w-archive', status: 'ARCHIVED' })],
      },
      LATER,
      () => 'conflict-1',
    );

    expect(summary.removedSuspendedCount).toBe(1);
    expect((await repos.watchCache.listPublished()).map((i) => i.id)).toEqual(['w-keep']);
  });
});
