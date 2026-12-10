import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScientificWatchService } from '../../application';
import { IspLearnDatabase, createDexieRepositories } from '../index';
import {
  createLocalNoopWatchAdapter,
  createSupabaseWatchAdapter,
  createWatchRemoteAdapterFromEnv,
  type WatchSupabaseClientLike,
} from './index';

const watchMigrationSql = import.meta.glob<string>(
  '../../../../supabase/migrations/202612100004_scientific_watch_n8n_br11.sql',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const NOW = '2026-12-10T14:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-watch-adapter-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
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

describe('SQL Migration 202612100004 — Contrat n8n borné BR-11 & RLS', () => {
  it('contient la table scientific_watch_items, le verrou BR-11 N8N_AUTOMATION, D-02, D-18 et RLS PUBLISHED', () => {
    const entries = Object.values(watchMigrationSql);
    expect(entries).toHaveLength(1);
    const sql = entries[0];

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.scientific_watch_items');
    expect(sql).toContain('chk_scientific_watch_n8n_bounded_status');
    expect(sql).toContain('chk_scientific_watch_n8n_no_human_review');
    expect(sql).toContain('chk_scientific_watch_published_requires_human_review');
    expect(sql).toContain('public.isp_is_n8n_automation_caller()');
    expect(sql).toContain('N8N_AUTOMATION is strictly confined to DRAFT or IN_REVIEW status');
    expect(sql).toContain('non_clinical_disclaimer = true');
    expect(sql).toContain('contains_real_patient_data = false');
    expect(sql).toContain("status = 'PUBLISHED'::public.isp_editorial_status");
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('isp_list_withdrawn_watch_ids');
  });
});

describe('WatchRemotePort — Mode local non configuré vs Adaptateur Supabase', () => {
  it('bascule proprement sur LOCAL_NOOP sans variables d’environnement et ne fait aucun appel réseau', async () => {
    const fromEnv = createWatchRemoteAdapterFromEnv({});
    expect(fromEnv.mode).toBe('LOCAL_NOOP');
    await expect(fromEnv.pullPublishedWatchItems()).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });

    const noop = createLocalNoopWatchAdapter();
    expect(noop.mode).toBe('LOCAL_NOOP');
    await expect(noop.pullPublishedWatchItems()).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });
  });

  it('retourne OFFLINE sans appeler Supabase lorsque le navigateur est hors-ligne', async () => {
    const fetchPublishedWatchRows = vi.fn();
    const adapter = createSupabaseWatchAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => false,
      clientFactory: () => ({
        fetchPublishedWatchRows,
        fetchWithdrawnWatchRows: vi.fn(),
      }),
    });

    const result = await adapter.pullPublishedWatchItems();
    expect(result.kind).toBe('OFFLINE');
    expect(fetchPublishedWatchRows).not.toHaveBeenCalled();
  });

  it('récupère les items PUBLISHED valides, exclut D-18 et gère les retraits SUSPENDED/ARCHIVED', async () => {
    const fakeClient: WatchSupabaseClientLike = {
      async fetchPublishedWatchRows() {
        return {
          rows: [
            {
              id: 'w-pub-1',
              title_fr: 'Asepsie des soins infirmiers',
              title_ar: 'تعقيم الرعاية التمريضية',
              summary_fr: 'Recommandations documentaires actualisées.',
              summary_ar: 'توصيات وثائقية محدثة.',
              source_name: 'OMS',
              source_url: 'https://www.who.int/hygiene',
              published_at: '2026-12-08T09:00:00.000Z',
              domain_ids: ['dom-hygiene'],
              status: 'PUBLISHED',
              reviewed_at: NOW,
              non_clinical_disclaimer: true,
              contains_real_patient_data: false,
            },
            {
              id: 'w-susp-2',
              title_fr: 'Fiche suspendue',
              summary_fr: 'Retirée pour mise à jour.',
              source_name: 'MSP',
              source_url: 'https://www.sante.gov.dz/note',
              published_at: '2026-12-07T09:00:00.000Z',
              domain_ids: [],
              status: 'SUSPENDED',
              non_clinical_disclaimer: true,
              contains_real_patient_data: false,
            },
          ],
        };
      },
      async fetchWithdrawnWatchRows() {
        return {
          rows: [{ id: 'w-arch-3', status: 'ARCHIVED', updated_at: NOW }],
        };
      },
    };

    const adapter = createSupabaseWatchAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => true,
      now: () => NOW,
      clientFactory: () => fakeClient,
    });

    const fullPull = await adapter.pullPublishedWatchItems();
    expect(fullPull.kind).toBe('OK');
    if (fullPull.kind === 'OK') {
      expect(fullPull.authoritativeSnapshot).toBe(true);
      expect(fullPull.items).toHaveLength(1);
      expect(fullPull.items[0]?.id).toBe('w-pub-1');
      expect(fullPull.withdrawnIds).toEqual(['w-susp-2']);
    }

    const incrementalPull = await adapter.pullPublishedWatchItems({
      updatedSince: '2026-12-09T00:00:00.000Z',
    });
    expect(incrementalPull.kind).toBe('OK');
    if (incrementalPull.kind === 'OK') {
      expect(incrementalPull.authoritativeSnapshot).toBe(false);
      expect(incrementalPull.withdrawnIds).toEqual(['w-arch-3', 'w-susp-2']);
    }
  });

  it('orchestre ScientificWatchService : pull, mise en cache Dexie, lecture hors-ligne et purge SUSPENDED', async () => {
    const db = createTestDb('service-integration');
    const repos = createDexieRepositories(db);
    await repos.catalog.upsertTaxonomyNodes([
      {
        id: 'dom-hygiene',
        kind: 'DOMAIN',
        code: 'DOM-01',
        title: { fr: 'Hygiène', ar: 'النظافة' },
        order: 1,
        updatedAt: NOW,
      },
    ]);

    let phase: 'FIRST' | 'SECOND' = 'FIRST';
    let online = true;

    const fakeClient: WatchSupabaseClientLike = {
      async fetchPublishedWatchRows() {
        if (phase === 'FIRST') {
          return {
            rows: [
              {
                id: 'w-1',
                title_fr: 'Protocole OMS 1',
                summary_fr: 'Synthèse documentaire 1.',
                source_name: 'OMS',
                source_url: 'https://www.who.int/doc-1',
                published_at: '2026-12-08T10:00:00.000Z',
                domain_ids: ['dom-hygiene'],
                status: 'PUBLISHED',
                reviewed_at: NOW,
                non_clinical_disclaimer: true,
                contains_real_patient_data: false,
              },
              {
                id: 'w-2',
                title_fr: 'Protocole OMS 2',
                summary_fr: 'Synthèse documentaire 2.',
                source_name: 'MSP',
                source_url: 'https://www.sante.gov.dz/doc-2',
                published_at: '2026-12-07T10:00:00.000Z',
                domain_ids: ['dom-hygiene'],
                status: 'PUBLISHED',
                reviewed_at: NOW,
                non_clinical_disclaimer: true,
                contains_real_patient_data: false,
              },
            ],
          };
        }
        return { rows: [] };
      },
      async fetchWithdrawnWatchRows() {
        return {
          rows: [{ id: 'w-2', status: 'SUSPENDED', updated_at: '2026-12-10T15:00:00.000Z' }],
        };
      },
    };

    const adapter = createSupabaseWatchAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => online,
      now: () => (phase === 'FIRST' ? NOW : '2026-12-10T15:00:00.000Z'),
      clientFactory: () => fakeClient,
    });

    const service = createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: adapter,
      isOnline: () => online,
      now: () => NOW,
    });

    const firstRefresh = await service.refreshFromRemote();
    expect(firstRefresh).toMatchObject({
      status: 'SYNCED',
      upsertedCount: 2,
      totalCachedCount: 2,
    });

    // Passage hors-ligne : la lecture du cache reste 100 % fonctionnelle
    online = false;
    const offlineOverview = await service.getOverview();
    expect(offlineOverview.items.map((i) => i.id)).toEqual(['w-1', 'w-2']);
    expect(offlineOverview.sources).toEqual(['MSP', 'OMS']);
    expect(offlineOverview.domains).toHaveLength(1);

    const offlineRefresh = await service.refreshFromRemote();
    expect(offlineRefresh.status).toBe('OFFLINE');

    // Reprise réseau : w-2 passe SUSPENDED et est immédiatement retiré
    online = true;
    phase = 'SECOND';
    const secondRefresh = await service.refreshFromRemote();
    expect(secondRefresh).toMatchObject({
      status: 'SYNCED',
      removedCount: 1,
      totalCachedCount: 1,
    });

    const afterPurge = await service.getOverview();
    expect(afterPurge.items.map((i) => i.id)).toEqual(['w-1']);
  });
});
