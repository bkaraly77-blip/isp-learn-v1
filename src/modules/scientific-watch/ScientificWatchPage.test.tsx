import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import {
  createScientificWatchService,
  type WatchRemotePort,
  type WatchRemotePullResponse,
} from '../../core/application';
import type { WatchItemCache } from '../../core/domain';
import {
  IspLearnDatabase,
  createDexieRepositories,
} from '../../core/infrastructure';

const watchPageSources = import.meta.glob<string>('./ScientificWatchPage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-10T16:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-watch-ui-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  return db;
}

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

function makeWatchItem(overrides: Partial<WatchItemCache> = {}): WatchItemCache {
  return {
    id: 'watch-1',
    title: {
      fr: 'Hygiène des mains et antisepsie',
      ar: 'نظافة اليدين والتطهير',
    },
    summary: {
      fr: 'Synthèse documentaire sur la friction hydro-alcoolique en soins infirmiers.',
      ar: 'ملخص وثائقي حول الفرك الكحولي لليدين في الرعاية التمريضية.',
    },
    sourceName: 'OMS',
    sourceUrl: 'https://www.who.int/hygiene-mains',
    publishedAt: '2026-12-08T09:00:00.000Z',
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
  setNavigatorOnline(true);
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('ScientificWatchPage — Cache hors-ligne, filtrage, FR/AR RTL & honnêteté UI', () => {
  it('respecte exclusivement les propriétés logiques Tailwind (aucune classe directionnelle physique)', () => {
    const source = Object.values(watchPageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);

    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    expect(source).not.toMatch(physicalDirectionalRegex);
  });

  it('affiche un HonestStateCard honnête en mode local vide et hors-ligne vide sans donnée fictive', async () => {
    const db = createTestDb('empty-states');
    const repos = createDexieRepositories(db);
    const localService = createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: {
        mode: 'LOCAL_NOOP',
        pullPublishedWatchItems: vi.fn(),
      },
    });

    render(<App watchService={localService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      await screen.findByText('Aucune fiche de veille en cache local'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/aucune donnée de démonstration fictive/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/aucune aide à la décision clinique/i),
    ).toBeInTheDocument();
  });

  it('affiche le cache hors-ligne filtrable par thématique, source et recherche, puis bascule en AR (RTL)', async () => {
    const db = createTestDb('offline-cache');
    const repos = createDexieRepositories(db);

    await repos.catalog.upsertTaxonomyNodes([
      {
        id: 'dom-hygiene',
        kind: 'DOMAIN',
        code: 'DOM-01',
        title: { fr: 'Hygiène & Prévention', ar: 'النظافة والوقاية' },
        order: 1,
        updatedAt: NOW,
      },
      {
        id: 'dom-urgences',
        kind: 'DOMAIN',
        code: 'DOM-02',
        title: { fr: 'Soins d’urgence', ar: 'الرعاية الاستعجالية' },
        order: 2,
        updatedAt: NOW,
      },
    ]);

    await repos.watchCache.applyAuthoritativePull({
      items: [
        makeWatchItem({
          id: 'w-hygiene',
          domainIds: ['dom-hygiene'],
          sourceName: 'OMS',
        }),
        makeWatchItem({
          id: 'w-urgence',
          title: {
            fr: 'Surveillance des constantes en accueil d’urgence',
            ar: 'مراقبة العلامات الحيوية في الاستعجالات',
          },
          summary: {
            fr: 'Repères documentaires pour la traçabilité infirmière.',
            ar: 'معالم وثائقية للتتبع التمريضي.',
          },
          sourceName: 'MSP Algérie',
          sourceUrl: 'https://www.sante.gov.dz/urgences',
          publishedAt: '2026-12-06T09:00:00.000Z',
          domainIds: ['dom-urgences'],
        }),
      ],
      syncedAt: NOW,
    });

    setNavigatorOnline(false);

    const watchService = createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: {
        mode: 'LOCAL_NOOP',
        pullPublishedWatchItems: vi.fn(),
      },
      isOnline: () => false,
    });

    render(<App watchService={watchService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));

    expect(
      await screen.findByText('Hygiène des mains et antisepsie'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Surveillance des constantes en accueil d’urgence'),
    ).toBeInTheDocument();
    expect(screen.getByText('Cache hors-ligne actif')).toBeInTheDocument();

    // Filtrage par thématique
    fireEvent.click(screen.getByRole('button', { name: 'Soins d’urgence' }));
    expect(
      screen.queryByText('Hygiène des mains et antisepsie'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Surveillance des constantes en accueil d’urgence'),
    ).toBeInTheDocument();

    // Réinitialisation domaine puis filtre par source
    fireEvent.click(screen.getByRole('button', { name: 'Toutes les thématiques' }));
    fireEvent.change(screen.getByLabelText('Filtrer par source'), {
      target: { value: 'OMS' },
    });
    expect(screen.getByText('Hygiène des mains et antisepsie')).toBeInTheDocument();
    expect(
      screen.queryByText('Surveillance des constantes en accueil d’urgence'),
    ).not.toBeInTheDocument();

    // Bascule en arabe (RTL)
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'اليقظة العلمية' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'اليقظة العلمية' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('نظافة اليدين والتطهير')).toBeInTheDocument();
    expect(screen.getByText('الذاكرة المحلية دون اتصال نشطة')).toBeInTheDocument();
  });

  it('rafraîchit depuis le serveur connecté, retire immédiatement un item SUSPENDED et signale les erreurs (D-23)', async () => {
    const db = createTestDb('connected-refresh');
    const repos = createDexieRepositories(db);

    await repos.watchCache.applyAuthoritativePull({
      items: [makeWatchItem({ id: 'w-keep' }), makeWatchItem({ id: 'w-suspend-me', title: { fr: 'Fiche bientôt suspendue' } })],
      syncedAt: NOW,
    });

    let nextResponse: WatchRemotePullResponse = {
      kind: 'OK',
      items: [
        makeWatchItem({
          id: 'w-fresh',
          title: { fr: 'Nouvelle recommandation validée 2026' },
          publishedAt: '2026-12-10T15:00:00.000Z',
        }),
      ],
      withdrawnIds: ['w-suspend-me'],
      authoritativeSnapshot: false,
      syncedAt: '2026-12-10T16:30:00.000Z',
    };

    const remoteMock: WatchRemotePort = {
      mode: 'REMOTE_SUPABASE',
      pullPublishedWatchItems: vi.fn(async () => nextResponse),
    };

    const watchService = createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: remoteMock,
      isOnline: () => true,
    });

    render(<App watchService={watchService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));

    expect(await screen.findByText('Fiche bientôt suspendue')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }));
    });

    await waitFor(() => {
      expect(screen.getByText('Nouvelle recommandation validée 2026')).toBeInTheDocument();
    });
    expect(screen.queryByText('Fiche bientôt suspendue')).not.toBeInTheDocument();

    // Simulation d'erreur explicite D-23 lors d'un rafraîchissement
    nextResponse = {
      kind: 'ERROR',
      code: 'WATCH_SYNC_ERROR',
      message: 'Serveur de veille temporairement indisponible (503).',
      retryable: true,
    };

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }));
    });

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Serveur de veille temporairement indisponible (503).')).toBeInTheDocument();
  });

  it('synchronise automatiquement la veille au premier affichage en ligne lorsque le cache distant est vide et résout les libellés de services', async () => {
    const db = createTestDb('auto-sync');
    const repos = createDexieRepositories(db);

    const pullMock = vi.fn(
      async (): Promise<WatchRemotePullResponse> => ({
        kind: 'OK',
        items: [
          makeWatchItem({
            id: 'w-auto-1',
            title: { fr: 'Veille auto-synchronisée OMS', ar: 'يقظة متزامنة تلقائياً' },
            domainIds: ['dom-hygiene-prevention'],
          }),
        ],
        withdrawnIds: [],
        authoritativeSnapshot: true,
        syncedAt: NOW,
      }),
    );

    const watchService = createScientificWatchService({
      watchCache: repos.watchCache,
      catalog: repos.catalog,
      remote: {
        mode: 'REMOTE_SUPABASE',
        pullPublishedWatchItems: pullMock,
      },
      isOnline: () => true,
    });

    render(<App watchService={watchService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));

    expect(await screen.findByText('Veille auto-synchronisée OMS')).toBeInTheDocument();
    expect(pullMock).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Hygiène Hospitalière & Prévention').length).toBeGreaterThanOrEqual(1);
  });
});
