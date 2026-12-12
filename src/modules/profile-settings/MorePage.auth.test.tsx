import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { AuthPort, AuthSession } from '../../core/application';

const morePageSources = import.meta.glob<string>('./MorePage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

function createConfiguredMockAuthAdapter(initialSession: AuthSession | null = null): AuthPort {
  let currentSession = initialSession;

  return {
    getRemoteConfig: () => ({
      mode: 'SUPABASE_CONFIGURED',
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKeyConfigured: true,
    }),
    getSession: vi.fn(async () => currentSession),
    signInWithPassword: vi.fn(async () => {
      currentSession = {
        user: {
          id: 'user-1',
          displayName: 'Karim Infirmier',
          preferredLocale: 'fr',
          roles: ['AUTEUR', 'RELECTEUR_PEDAGOGIQUE'],
          isActive: true,
        },
        authenticatedAt: '2026-12-10T12:30:00.000Z',
      };
      return currentSession;
    }),
    signOut: vi.fn(async () => {
      currentSession = null;
    }),
    onAuthStateChange: () => () => {},
  };
}

describe('MorePage — Authentification optionnelle FR/AR & mode local sans compte', () => {
  afterEach(() => {
    setNavigatorOnline(true);
  });

  it('affiche l’état honnête « Mode local uniquement — serveur non configuré » en FR (LTR) et AR (RTL) sans casser les 5 destinations', async () => {
    render(<App />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();
    expect(
      screen.getByText('Mode local uniquement — serveur non configuré'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Adresse e-mail professionnelle')).not.toBeInTheDocument();

    // Bascule en arabe (RTL)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });

    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByText('الوضع المحلي فقط — الخادم غير مهيأ')).toBeInTheDocument();
  });

  it('permet la connexion optionnelle, affiche les rôles traduits FR/AR et la déconnexion quand configuré', async () => {
    const adapter = createConfiguredMockAuthAdapter();
    render(<App authAdapter={adapter} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Adresse e-mail professionnelle')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Adresse e-mail professionnelle'), {
      target: { value: 'karim@isp.dz' },
    });
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'motdepasse123' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Se connecter (optionnel)' }));
    });

    expect(screen.getByText('Karim Infirmier')).toBeInTheDocument();
    expect(screen.getByText('Auteur')).toBeInTheDocument();
    expect(screen.getByText('Relecteur pédagogique')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });

    expect(screen.getByText('مؤلف')).toBeInTheDocument();
    expect(screen.getByText('مراجع بيداغوجي')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'تسجيل الخروج والعودة للوضع المحلي' }),
      );
    });

    expect(screen.getByLabelText('البريد الإلكتروني المهني')).toBeInTheDocument();
  });

  it('désactive honnêtement le formulaire de connexion lorsque l’appareil est hors ligne', async () => {
    setNavigatorOnline(false);
    const adapter = createConfiguredMockAuthAdapter();
    render(<App authAdapter={adapter} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Adresse e-mail professionnelle')).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: 'Se connecter (optionnel)' })).toBeDisabled();
  });

  it('permet de partager ISP-Learn via Web Share API ou copie presse-papiers sans classes directionnelles physiques (C-10)', async () => {
    const source = Object.values(morePageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);
    expect(source).not.toMatch(
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|origin-left|origin-right)-/,
    );

    const originalShare = navigator.share;
    const writeTextSpy = vi.fn(async () => {});
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    try {
      render(<App />);
      const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
      fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Partager ISP-Learn/i }));
      });
      expect(writeTextSpy).toHaveBeenCalledWith(window.location.origin);
      expect(await screen.findByText('Lien copié dans le presse-papiers.')).toBeInTheDocument();

      const abortError = new Error('User cancelled');
      abortError.name = 'AbortError';
      const shareMock = vi.fn(async () => {
        throw abortError;
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: shareMock,
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Partager ISP-Learn/i }));
      });
      expect(shareMock).toHaveBeenCalledTimes(1);
      expect(writeTextSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: originalShare,
      });
    }
  });
});
