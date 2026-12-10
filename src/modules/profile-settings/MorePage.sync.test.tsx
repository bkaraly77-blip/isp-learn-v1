import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type {
  AuthPort,
  AuthSession,
  OutboxSyncService,
  SyncOutboxMetaRecord,
  SyncStatusSnapshot,
} from '../../core/application';

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

function createConnectedAuthAdapter(): AuthPort {
  const session: AuthSession = {
    user: {
      id: 'user-sync-1',
      displayName: 'Samira Infirmière',
      preferredLocale: 'fr',
      roles: ['APPRENANT'],
      isActive: true,
    },
    authenticatedAt: '2026-12-10T16:00:00.000Z',
  };

  return {
    getRemoteConfig: () => ({
      mode: 'SUPABASE_CONFIGURED',
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKeyConfigured: true,
    }),
    getSession: vi.fn(async () => session),
    signInWithPassword: vi.fn(async () => session),
    signOut: vi.fn(async () => {}),
    onAuthStateChange: () => () => {},
  };
}

function createMockSyncService(initial: {
  snapshot: SyncStatusSnapshot;
  deadLetters?: SyncOutboxMetaRecord[];
}): {
  service: OutboxSyncService;
  setSnapshot: (next: SyncStatusSnapshot, deadLetters?: SyncOutboxMetaRecord[]) => void;
  syncNowMock: ReturnType<typeof vi.fn>;
  retryMock: ReturnType<typeof vi.fn>;
  discardMock: ReturnType<typeof vi.fn>;
} {
  let currentSnapshot = initial.snapshot;
  let currentDeadLetters = initial.deadLetters ?? [];
  const listeners = new Set<(snapshot: SyncStatusSnapshot) => void>();

  const syncNowMock = vi.fn(async () => ({
    executed: true,
    pushedCount: 1,
    syncedCount: 1,
    retryableCount: 0,
    deadLetterCount: 0,
    conflictCopyCount: 0,
    removedSuspendedCount: 0,
    authExpired: false,
    snapshot: currentSnapshot,
  }));

  const retryMock = vi.fn(async (outboxId: string) => {
    currentDeadLetters = currentDeadLetters.filter((item) => item.id !== outboxId);
    currentSnapshot = {
      ...currentSnapshot,
      mode: 'PENDING',
      pendingCount: 1,
      deadLetterCount: currentDeadLetters.length,
    };
    listeners.forEach((l) => l(currentSnapshot));
    return currentSnapshot;
  });

  const discardMock = vi.fn(async (outboxId: string) => {
    currentDeadLetters = currentDeadLetters.filter((item) => item.id !== outboxId);
    currentSnapshot = {
      ...currentSnapshot,
      mode: 'UP_TO_DATE',
      deadLetterCount: currentDeadLetters.length,
    };
    listeners.forEach((l) => l(currentSnapshot));
    return currentSnapshot;
  });

  const service: OutboxSyncService = {
    getStatus: vi.fn(async () => currentSnapshot),
    listDeadLetterItems: vi.fn(async () => currentDeadLetters),
    syncNow: syncNowMock,
    retryDeadLetterItem: retryMock,
    discardDeadLetterItem: discardMock,
    resumeAfterReauth: vi.fn(async () => currentSnapshot),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    service,
    setSnapshot: (next, deadLetters) => {
      currentSnapshot = next;
      if (deadLetters !== undefined) {
        currentDeadLetters = deadLetters;
      }
      listeners.forEach((l) => l(currentSnapshot));
    },
    syncNowMock,
    retryMock,
    discardMock,
  };
}

describe('MorePage — État discret Outbox Sync (FR/AR, RTL, WCAG 2.2 AA)', () => {
  afterEach(() => {
    setNavigatorOnline(true);
  });

  it('affiche l’état local honnête sans configuration serveur en FR (LTR) et AR (RTL) avec 5 onglets', async () => {
    render(<App />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    expect(
      screen.getByRole('heading', { level: 2, name: /Synchronisation Outbox/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Mode local uniquement')).toBeInTheDocument();
    expect(
      screen.getByText(/aucune synchronisation distante n’est active/i),
    ).toBeInTheDocument();

    // Bascule en arabe (RTL)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });

    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByText('الوضع المحلي فقط')).toBeInTheDocument();
    expect(
      screen.getByText(/لا توجد أي مزامنة بعيدة نشطة/i),
    ).toBeInTheDocument();
  });

  it('affiche éléments en attente, état hors-ligne honnête, pause 401 et DEAD_LETTER D-23 en FR et AR', async () => {
    const authAdapter = createConnectedAuthAdapter();
    const deadLetterItem: SyncOutboxMetaRecord = {
      id: 'dl-1',
      idempotencyKey: '44444444-4444-4444-8444-444444444444',
      entityStore: 'favorites_and_plans',
      entityId: 'note-1',
      operation: 'CREATE',
      payload: { id: 'note-1' },
      baseRevision: null,
      clientTimestamp: '2026-12-10T16:00:00.000Z',
      status: 'DEAD_LETTER',
      attemptCount: 1,
      nextRetryAt: null,
      inFlightSince: null,
      lastErrorCode: 'HTTP_422',
      lastErrorMessage: 'Rejet serveur : payload invalide.',
      createdAt: '2026-12-10T16:00:00.000Z',
      updatedAt: '2026-12-10T16:00:00.000Z',
    };

    const mock = createMockSyncService({
      snapshot: {
        mode: 'PENDING',
        isConfigured: true,
        isAuthenticated: true,
        isOnline: true,
        isSyncing: false,
        authPaused: false,
        pendingCount: 2,
        retryableCount: 0,
        deadLetterCount: 0,
        lastSyncedAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        conflictCopyCount: 0,
      },
    });

    render(<App authAdapter={authAdapter} syncService={mock.service} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    await waitFor(() => {
      expect(screen.getByText('En attente d’envoi')).toBeInTheDocument();
    });
    expect(screen.getByText(/2 élément\(s\) en attente d’envoi/)).toBeInTheDocument();

    const syncButton = screen.getByRole('button', { name: 'Synchroniser maintenant' });
    expect(syncButton).toBeEnabled();
    await act(async () => {
      fireEvent.click(syncButton);
    });
    expect(mock.syncNowMock).toHaveBeenCalledTimes(1);

    // Passage hors ligne -> bouton désactivé + message honnête
    await act(async () => {
      mock.setSnapshot({
        mode: 'OFFLINE',
        isConfigured: true,
        isAuthenticated: true,
        isOnline: false,
        isSyncing: false,
        authPaused: false,
        pendingCount: 2,
        retryableCount: 0,
        deadLetterCount: 0,
        lastSyncedAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        conflictCopyCount: 0,
      });
    });
    expect(screen.getByText('Hors ligne — Enregistré sur cet appareil')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Synchroniser maintenant' })).toBeDisabled();

    // Pause 401 -> reconnexion requise
    await act(async () => {
      mock.setSnapshot({
        mode: 'AUTH_REQUIRED',
        isConfigured: true,
        isAuthenticated: true,
        isOnline: true,
        isSyncing: false,
        authPaused: true,
        pendingCount: 2,
        retryableCount: 0,
        deadLetterCount: 0,
        lastSyncedAt: null,
        lastErrorCode: 'SYNC_AUTH_REQUIRED',
        lastErrorMessage: 'Reconnexion requise',
        conflictCopyCount: 0,
      });
    });
    expect(screen.getByText('Reconnexion requise')).toBeInTheDocument();
    expect(screen.getByText(/session a expiré/i)).toBeInTheDocument();

    // DEAD_LETTER explicite (D-23) + action Réessayer / Supprimer
    await act(async () => {
      mock.setSnapshot(
        {
          mode: 'ACTION_REQUIRED',
          isConfigured: true,
          isAuthenticated: true,
          isOnline: true,
          isSyncing: false,
          authPaused: false,
          pendingCount: 0,
          retryableCount: 0,
          deadLetterCount: 1,
          lastSyncedAt: null,
          lastErrorCode: 'HTTP_422',
          lastErrorMessage: 'Rejet serveur : payload invalide.',
          conflictCopyCount: 1,
        },
        [deadLetterItem],
      );
    });

    expect(screen.getByText('Action requise')).toBeInTheDocument();
    expect(screen.getByText('Rejet serveur : payload invalide.')).toBeInTheDocument();
    expect(
      screen.getByText(/une copie locale horodatée a été conservée/i),
    ).toBeInTheDocument();

    // Bascule en arabe (RTL) sur cet écran d'erreur
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByText('يتطلب إجراءً')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'حذف من القائمة' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'حذف من القائمة' }));
    });
    expect(mock.discardMock).toHaveBeenCalledWith('dl-1');
  });
});
