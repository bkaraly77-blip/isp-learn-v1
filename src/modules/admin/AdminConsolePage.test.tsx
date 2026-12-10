import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import {
  createAdminGovernanceService,
  type AdminGovernancePort,
  type AuthPort,
  type AuthSession,
} from '../../core/application';

const adminPageSources = import.meta.glob<string>('./AdminConsolePage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-10T17:00:00.000Z';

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

describe('AdminConsolePage (admin/) — RBAC 6 rôles, Audit BR-16 lecture seule, HonestStateCard & FR/AR RTL', () => {
  it('utilise exclusivement des propriétés logiques Tailwind (zéro classe directionnelle physique)', () => {
    const source = Object.values(adminPageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);

    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    expect(source).not.toMatch(physicalDirectionalRegex);
  });

  it('refuse l’accès à AUTEUR via HonestStateCard et autorise RESPONSABLE_EDITORIAL en lecture seule sur audit_logs', async () => {
    const authorAuth = createMockAuth({
      user: {
        id: 'author-1',
        displayName: 'Karim Auteur',
        preferredLocale: 'fr',
        roles: ['AUTEUR'],
        isActive: true,
      },
      authenticatedAt: NOW,
    });

    const adminPort: AdminGovernancePort = {
      mode: 'REMOTE_SUPABASE',
      listManagedUsers: vi.fn(async () => ({ kind: 'OK' as const, data: [] })),
      assignRole: vi.fn(async () => ({ kind: 'OK' as const, data: undefined })),
      revokeRole: vi.fn(async () => ({ kind: 'OK' as const, data: undefined })),
      listAuditLogs: vi.fn(async () => ({
        kind: 'OK' as const,
        data: [
          {
            id: 'aud-1',
            actorUserId: 'admin-1',
            actorRole: 'ADMINISTRATEUR' as const,
            actorType: 'HUMAN_USER' as const,
            action: 'CONTENT_PUBLISHED' as const,
            targetType: 'editorial_resource',
            targetId: 'res-1',
            reason: 'Double validation complète.',
            metadata: {},
            occurredAt: NOW,
          },
        ],
      })),
    };

    const adminService = createAdminGovernanceService({
      adminPort,
      isOnline: () => true,
    });

    const { unmount } = render(<App authAdapter={authorAuth} adminService={adminService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    expect(
      screen.queryByRole('button', { name: /Console d’administration/i }),
    ).not.toBeInTheDocument();

    await act(async () => {
      window.location.hash = '#/plus/admin';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(await screen.findByText('Accès gouvernance refusé')).toBeInTheDocument();
    unmount();

    // Re-render en RESPONSABLE_EDITORIAL : audit_logs visible en lecture seule, mutation rôles bloquée
    const leadAuth = createMockAuth({
      user: {
        id: 'lead-1',
        displayName: 'Salima Responsable',
        preferredLocale: 'fr',
        roles: ['RESPONSABLE_EDITORIAL'],
        isActive: true,
      },
      authenticatedAt: NOW,
    });

    window.location.hash = '#/';
    render(<App authAdapter={leadAuth} adminService={adminService} />);

    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Navigation mobile' })).getByRole('link', {
        name: 'Plus',
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Console d’administration/i }),
    );

    expect(
      await screen.findByText('Gestion des rôles réservée à l’Administrateur'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Double validation complète.')).toBeInTheDocument();
    expect(adminPort.listManagedUsers).not.toHaveBeenCalled();
  });

  it('permet à ADMINISTRATEUR d’attribuer un rôle, consulter audit_logs en lecture seule et basculer en AR (RTL)', async () => {
    const adminAuth = createMockAuth({
      user: {
        id: 'admin-1',
        displayName: 'Youssef Admin',
        preferredLocale: 'fr',
        roles: ['ADMINISTRATEUR'],
        isActive: true,
      },
      authenticatedAt: NOW,
    });

    const users = [
      {
        id: 'user-2',
        displayName: 'Nadia Infirmière',
        preferredLocale: 'fr' as const,
        isActive: true,
        roles: ['APPRENANT' as const],
        updatedAt: NOW,
      },
    ];

    const adminPort: AdminGovernancePort = {
      mode: 'REMOTE_SUPABASE',
      listManagedUsers: vi.fn(async () => ({ kind: 'OK' as const, data: [...users] })),
      assignRole: vi.fn(async (input) => {
        users[0] = { ...users[0], roles: [...users[0].roles, input.role] as never };
        return { kind: 'OK' as const, data: undefined };
      }),
      revokeRole: vi.fn(async () => ({ kind: 'OK' as const, data: undefined })),
      listAuditLogs: vi.fn(async () => ({
        kind: 'OK' as const,
        data: [
          {
            id: 'aud-1',
            actorUserId: 'admin-1',
            actorRole: 'ADMINISTRATEUR' as const,
            actorType: 'HUMAN_USER' as const,
            action: 'ROLE_ASSIGNED' as const,
            targetType: 'user_role_assignment',
            targetId: 'user-2',
            reason: 'Habilitation validée.',
            metadata: {},
            occurredAt: NOW,
          },
        ],
      })),
    };

    const adminService = createAdminGovernanceService({
      adminPort,
      isOnline: () => true,
    });

    render(<App authAdapter={adminAuth} adminService={adminService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Console d’administration/i }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Console d’administration & Audit' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Lecture seule · Append-only')).toBeInTheDocument();

    expect(
      (await screen.findAllByText('Nadia Infirmière')).length,
    ).toBeGreaterThanOrEqual(1);

    fireEvent.change(screen.getByLabelText('Rôle à attribuer'), {
      target: { value: 'RELECTEUR_SCIENTIFIQUE' },
    });
    fireEvent.change(screen.getByLabelText('Motif administratif (BR-16)'), {
      target: { value: 'Nomination comité scientifique' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Attribuer le rôle' }));
    });

    expect(
      await screen.findByText('Rôle attribué et tracé dans le journal BR-16.'),
    ).toBeInTheDocument();
    expect(adminPort.assignRole).toHaveBeenCalledWith(
      expect.objectContaining({
        targetUserId: 'user-2',
        role: 'RELECTEUR_SCIENTIFIQUE',
        reason: 'Nomination comité scientifique',
      }),
    );

    // Bascule en arabe (RTL)
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    fireEvent.click(await screen.findByRole('button', { name: /لوحة الإدارة وسجل التدقيق/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'لوحة الإدارة وسجل التدقيق' }),
    ).toBeInTheDocument();
  });
});
