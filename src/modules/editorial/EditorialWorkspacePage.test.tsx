import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import {
  createEditorialWorkflowService,
  type AuthPort,
  type AuthSession,
  type EditorialResourceRecord,
  type EditorialWorkflowPort,
  type MediaStoragePort,
  type ValidationReview,
} from '../../core/application';

const editorialPageSources = import.meta.glob<string>('./EditorialWorkspacePage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-10T16:00:00.000Z';

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

function createMockAuth(session: AuthSession | null): AuthPort {
  return {
    getRemoteConfig: () => ({
      mode: 'SUPABASE_CONFIGURED',
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKeyConfigured: true,
    }),
    getSession: async () => session,
    signInWithPassword: async () => session!,
    signOut: async () => {},
    onAuthStateChange: () => () => {},
  };
}

afterEach(() => {
  setNavigatorOnline(true);
  vi.restoreAllMocks();
  window.location.hash = '#/';
});

describe('EditorialWorkspacePage (M11–M13) — 5 onglets, accès rôle, double validation, D-18, médias P1 & FR/AR RTL', () => {
  it('utilise exclusivement des propriétés logiques Tailwind (zéro classe directionnelle physique)', () => {
    const source = Object.values(editorialPageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);

    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    expect(source).not.toMatch(physicalDirectionalRegex);
  });

  it('conserve exactement 5 onglets et masque l’entrée éditoriale pour APPRENANT', async () => {
    const learnerAuth = createMockAuth({
      user: {
        id: 'learner-1',
        displayName: 'Samir Apprenant',
        preferredLocale: 'fr',
        roles: ['APPRENANT'],
        isActive: true,
      },
      authenticatedAt: NOW,
    });

    render(<App authAdapter={learnerAuth} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);
    expect(within(mobileNav).queryByText(/Espace éditorial/i)).not.toBeInTheDocument();

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await waitFor(() => {
      expect(screen.getByText('Samir Apprenant')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Espace éditorial/i })).not.toBeInTheDocument();

    // Navigation directe via hash protégé : HonestStateCard
    await act(async () => {
      window.location.hash = '#/plus/editorial';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(
      await screen.findByText('Espace éditorial disponible en version connectée'),
    ).toBeInTheDocument();
  });

  it('affiche HonestStateCard hors-ligne et rôle insuffisant lorsque configuré', async () => {
    const learnerAuth = createMockAuth({
      user: {
        id: 'learner-1',
        displayName: 'Samir Apprenant',
        preferredLocale: 'fr',
        roles: ['APPRENANT'],
        isActive: true,
      },
      authenticatedAt: NOW,
    });

    const remoteEditorial: EditorialWorkflowPort = {
      mode: 'REMOTE_SUPABASE',
      listResources: vi.fn(async () => ({ kind: 'OK' as const, data: [] })),
      listReviews: vi.fn(async () => ({ kind: 'OK' as const, data: [] })),
      createDraft: vi.fn(),
      updateDraft: vi.fn(),
      submitReview: vi.fn(),
      transitionStatus: vi.fn(),
      createNewVersionFromPublished: vi.fn(),
    };
    const remoteMedia: MediaStoragePort = {
      mode: 'REMOTE_SUPABASE',
      listAssets: vi.fn(async () => ({ kind: 'OK' as const, data: [] })),
      uploadAsset: vi.fn(),
      deleteAsset: vi.fn(),
      getSignedDownloadUrl: vi.fn(),
    };

    const service = createEditorialWorkflowService({
      editorialPort: remoteEditorial,
      mediaPort: remoteMedia,
      isOnline: () => true,
    });

    render(<App authAdapter={learnerAuth} editorialService={service} />);

    await act(async () => {
      window.location.hash = '#/plus/editorial';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(await screen.findByText('Rôle éditorial requis')).toBeInTheDocument();

    // Hors ligne
    setNavigatorOnline(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(
      await screen.findByText('Espace éditorial indisponible hors ligne'),
    ).toBeInTheDocument();
  });

  it('permet création brouillon, blocage D-18, upload média P1, relecture et parité FR/AR RTL', async () => {
    const authorSession: AuthSession = {
      user: {
        id: 'author-1',
        displayName: 'Amina Auteure',
        preferredLocale: 'fr',
        roles: ['AUTEUR'],
        isActive: true,
      },
      authenticatedAt: NOW,
    };

    const resourcesStore: EditorialResourceRecord[] = [
      {
        id: 'res-in-review',
        canonicalSlug: 'asepsie-generale',
        version: '1.0.0',
        kind: 'PROCEDURE',
        titleFr: 'Asepsie générale',
        titleAr: 'التعقيم العام',
        summaryFr: 'Procédure de formation continue.',
        status: 'IN_REVIEW',
        authorUserId: 'author-2',
        nonClinicalDisclaimer: true,
        containsRealPatientData: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];
    const reviewsStore: ValidationReview[] = [
      {
        id: 'rev-1',
        resourceId: 'res-in-review',
        version: '1.0.0',
        track: 'SCIENTIFIC',
        outcome: 'APPROVED',
        reviewerId: 'sci-1',
        actorType: 'HUMAN_REVIEWER',
        reviewedAt: NOW,
      },
    ];

    const editorialPort: EditorialWorkflowPort = {
      mode: 'REMOTE_SUPABASE',
      listResources: vi.fn(async () => ({ kind: 'OK' as const, data: [...resourcesStore] })),
      listReviews: vi.fn(async () => ({ kind: 'OK' as const, data: [...reviewsStore] })),
      createDraft: vi.fn(async (input) => {
        const created: EditorialResourceRecord = {
          id: 'res-new-draft',
          canonicalSlug: input.canonicalSlug,
          version: input.version,
          kind: input.kind,
          titleFr: input.titleFr,
          summaryFr: input.summaryFr,
          status: 'DRAFT',
          authorUserId: input.authorUserId,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
          createdAt: NOW,
          updatedAt: NOW,
        };
        resourcesStore.unshift(created);
        return { kind: 'OK' as const, data: created };
      }),
      updateDraft: vi.fn(),
      submitReview: vi.fn(),
      transitionStatus: vi.fn(async (input) => {
        const updated = { ...resourcesStore[0], status: input.toStatus };
        resourcesStore[0] = updated;
        return { kind: 'OK' as const, data: updated };
      }),
      createNewVersionFromPublished: vi.fn(),
    };

    const mediaPort: MediaStoragePort = {
      mode: 'REMOTE_SUPABASE',
      listAssets: vi.fn(async () => ({ kind: 'OK' as const, data: [] })),
      uploadAsset: vi.fn(async (input) => ({
        kind: 'OK' as const,
        data: {
          id: 'asset-1',
          resourceId: input.resourceId,
          resourceVersion: input.resourceVersion,
          storageBucket: 'editorial-media-p1' as const,
          storagePath: `resources/${input.resourceId}/v${input.resourceVersion}/asset-1-${input.fileName}`,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          titleFr: input.titleFr,
          containsRealPatientData: false as const,
          uploadedBy: input.uploadedBy,
          createdAt: NOW,
        },
      })),
      deleteAsset: vi.fn(async () => ({ kind: 'OK' as const, data: undefined })),
      getSignedDownloadUrl: vi.fn(async () => ({
        kind: 'OK' as const,
        data: {
          signedUrl: 'https://example.supabase.co/signed-url',
          expiresAt: NOW,
        },
      })),
    };

    const editorialService = createEditorialWorkflowService({
      editorialPort,
      mediaPort,
      isOnline: () => true,
      now: () => NOW,
    });

    render(
      <App authAdapter={createMockAuth(authorSession)} editorialService={editorialService} />,
    );

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    const editorialBtn = await screen.findByRole('button', { name: /Espace éditorial/i });
    fireEvent.click(editorialBtn);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace éditorial (M11–M13)' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    // Création nouveau brouillon avec blocage D-18 puis correction
    fireEvent.click(screen.getByRole('button', { name: 'Nouveau brouillon' }));
    fireEvent.change(screen.getByLabelText('Slug canonique'), {
      target: { value: 'soins-plaies' },
    });
    fireEvent.change(screen.getByLabelText('Titre (FR)'), {
      target: { value: 'Soins des plaies' },
    });
    fireEvent.change(screen.getByLabelText('Résumé pédagogique (FR)'), {
      target: { value: 'Dossier patient NIN 198816001234567890' },
    });
    fireEvent.click(
      screen.getByLabelText(/Je certifie l’absence totale de toute donnée patient réelle/i),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));

    expect(
      await screen.findByText('Soumission bloquée par le garde-fou D-18 / BR-15'),
    ).toBeInTheDocument();
    expect(editorialPort.createDraft).not.toHaveBeenCalled();

    // Correction du résumé sans donnée patient
    fireEvent.change(screen.getByLabelText('Résumé pédagogique (FR)'), {
      target: { value: 'Principes documentaires d’asepsie des plaies.' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    });

    expect(await screen.findByText('Brouillon enregistré sur le serveur.')).toBeInTheDocument();

    // Upload média P1
    const pdfFile = new File(['%PDF-1.4'], 'guide-plaies.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Fichier PDF ou schéma HD'), {
      target: { files: [pdfFile] },
    });
    fireEvent.change(screen.getByLabelText('Titre du média (FR)'), {
      target: { value: 'Guide PDF plaies' },
    });
    fireEvent.click(
      screen.getByLabelText(/Je certifie que cette pièce jointe ne contient aucune donnée patient/i),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Téléverser le média P1' }));
    });

    expect(await screen.findByText('Média P1 téléversé et journalisé (BR-16).')).toBeInTheDocument();
    expect(screen.getByText('Guide PDF plaies')).toBeInTheDocument();

    // Bascule en arabe (RTL) depuis Plus puis retour sur l'espace éditorial
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    fireEvent.click(await screen.findByRole('button', { name: /الفضاء التحريري/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'الفضاء التحريري (M11–M13)' }),
    ).toBeInTheDocument();
  });
});
