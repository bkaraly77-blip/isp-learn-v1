import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PwaRegistrationHandlers, PwaUpdateAdapter } from '../core/application';
import { changeAppLanguage } from '../core/i18n';
import { ar } from '../core/i18n/locales/ar';
import { fr } from '../core/i18n/locales/fr';
import { App } from './App';

function flattenDictionary(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenDictionary(value as Record<string, unknown>, fullKey));
    } else {
      result[fullKey] = String(value ?? '');
    }
  }
  return result;
}

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

function createControlledPwaAdapter() {
  let latestHandlers: PwaRegistrationHandlers | null = null;
  const applyUpdateMock = vi.fn(async () => {});

  const adapter: PwaUpdateAdapter = {
    register(handlers: PwaRegistrationHandlers) {
      latestHandlers = handlers;
      return applyUpdateMock;
    },
  };

  return {
    adapter,
    applyUpdateMock,
    triggerNeedRefresh: () => {
      if (!latestHandlers) {
        throw new Error('PWA handlers not registered yet');
      }
      latestHandlers.onNeedRefresh();
    },
    triggerOfflineReady: () => {
      if (!latestHandlers) {
        throw new Error('PWA handlers not registered yet');
      }
      latestHandlers.onOfflineReady();
    },
    triggerRegisterError: (err: unknown) => {
      if (!latestHandlers) {
        throw new Error('PWA handlers not registered yet');
      }
      latestHandlers.onRegisterError(err);
    },
  };
}

describe('ISP-Learn Phase 5 — PWA prompt de mise à jour, indicateur hors-ligne & parité FR/AR', () => {
  afterEach(() => {
    setNavigatorOnline(true);
  });

  it('affiche le prompt discret de mise à jour SW en FR et AR (RTL) sans rechargement forcé', async () => {
    const controlled = createControlledPwaAdapter();
    render(<App pwaAdapter={controlled.adapter} />);

    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument();

    act(() => {
      controlled.triggerNeedRefresh();
    });

    const prompt = screen.getByText('Nouvelle version disponible').closest('[role="status"]');
    expect(prompt).not.toBeNull();
    expect(prompt).toHaveAttribute('aria-live', 'polite');
    expect(controlled.applyUpdateMock).not.toHaveBeenCalled();

    fireEvent.click(within(prompt as HTMLElement).getByRole('button', { name: 'Plus tard' }));
    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument();
    expect(controlled.applyUpdateMock).not.toHaveBeenCalled();

    await act(async () => {
      await changeAppLanguage('ar');
    });

    expect(document.documentElement.dir).toBe('rtl');
    act(() => {
      controlled.triggerNeedRefresh();
    });

    const arPrompt = screen.getByText('يتوفر إصدار جديد').closest('[role="status"]');
    expect(arPrompt).not.toBeNull();

    fireEvent.click(within(arPrompt as HTMLElement).getByRole('button', { name: 'تحديث الآن' }));

    await waitFor(() => {
      expect(controlled.applyUpdateMock).toHaveBeenCalledTimes(1);
    });
  });

  it('affiche la notification offlineReady et signale honnêtement une erreur Service Worker (D-23)', () => {
    const controlled = createControlledPwaAdapter();
    render(<App pwaAdapter={controlled.adapter} />);

    act(() => {
      controlled.triggerOfflineReady();
    });

    expect(screen.getByText('Prêt pour le mode hors-ligne')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la notification' }));
    expect(screen.queryByText('Prêt pour le mode hors-ligne')).not.toBeInTheDocument();

    act(() => {
      controlled.triggerRegisterError(new Error('SW registration blocked'));
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(within(alert).getByText('Service Worker indisponible')).toBeInTheDocument();
    expect(within(alert).getByText('SW registration blocked')).toBeInTheDocument();

    fireEvent.click(within(alert).getByRole('button', { name: 'Fermer la notification' }));
    expect(screen.queryByText('Service Worker indisponible')).not.toBeInTheDocument();
  });

  it('affiche un indicateur discret Hors ligne · Prêt / دون إنترنت · جاهز via navigator.onLine sans bloquer la navigation locale', async () => {
    const controlled = createControlledPwaAdapter();
    setNavigatorOnline(false);
    render(<App pwaAdapter={controlled.adapter} />);

    expect(screen.getByText('Hors ligne · Prêt')).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Veille scientifique' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Aucune fiche de veille en cache local')).toBeInTheDocument();

    await act(async () => {
      await changeAppLanguage('ar');
    });
    expect(screen.getByText('دون إنترنت · جاهز')).toBeInTheDocument();

    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('online'));
    });

    expect(screen.queryByText('دون إنترنت · جاهز')).not.toBeInTheDocument();
    expect(screen.queryByText('Hors ligne · Prêt')).not.toBeInTheDocument();
    expect(screen.getByText('متصل')).toBeInTheDocument();

    act(() => {
      setNavigatorOnline(false);
      window.dispatchEvent(new Event('offline'));
    });

    expect(screen.getByText('دون إنترنت · جاهز')).toBeInTheDocument();
  });

  it('garantit la parité complète et non vide des dictionnaires FR et AR', () => {
    const flatFr = flattenDictionary(fr as unknown as Record<string, unknown>);
    const flatAr = flattenDictionary(ar as unknown as Record<string, unknown>);

    const frKeys = Object.keys(flatFr).sort();
    const arKeys = Object.keys(flatAr).sort();

    expect(arKeys).toEqual(frKeys);
    for (const key of frKeys) {
      expect(flatFr[key].trim().length, `FR key empty: ${key}`).toBeGreaterThan(0);
      expect(flatAr[key].trim().length, `AR key empty: ${key}`).toBeGreaterThan(0);
    }
  });

  it('affiche le bouton d’installation PWA sur beforeinstallprompt et le masque en mode standalone', async () => {
    const controlled = createControlledPwaAdapter();
    const originalMatchMedia = window.matchMedia;

    try {
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(<App pwaAdapter={controlled.adapter} />);

      const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
      fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

      const main = screen.getByRole('main');
      expect(within(main).getByRole('button', { name: /Guide d’utilisation/i })).toBeInTheDocument();
      expect(within(main).getByRole('button', { name: /Bibliothèque/i })).toBeInTheDocument();
      expect(within(main).queryByRole('button', { name: 'Installer ISP-Learn' })).not.toBeInTheDocument();

      const promptMock = vi.fn(async () => {});
      const promptEvent = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
      };
      promptEvent.prompt = promptMock;
      promptEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

      act(() => {
        window.dispatchEvent(promptEvent);
      });

      const installBtn = await screen.findByRole('button', { name: 'Installer ISP-Learn' });
      await act(async () => {
        fireEvent.click(installBtn);
      });

      expect(promptMock).toHaveBeenCalledTimes(1);
      expect(await screen.findByText('ISP-Learn a été installé sur votre appareil.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Installer ISP-Learn' })).not.toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
