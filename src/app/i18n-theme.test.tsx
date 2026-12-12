import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LANGUAGE_STORAGE_KEY } from '../core/i18n';
import { App } from './App';
import { setMockSystemPrefersDark } from './test-setup';
import { THEME_STORAGE_KEY } from './theme-context';

describe('ISP-Learn Phase 1 — Bilinguisme FR/AR (RTL) et Thème unifié', () => {
  it('bascule de FR (LTR) vers AR (RTL) puis revient en FR (LTR) avec persistance', async () => {
    render(<App />);

    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Cadre éthique & réglementaire' })).toBeInTheDocument();
    expect(screen.getByText(/Loi n° 18-07/)).toBeInTheDocument();
    expect(screen.getByText(/Loi n° 18-11/)).toBeInTheDocument();

    const arButton = screen.getByRole('button', { name: /العربية/i });
    await act(async () => {
      fireEvent.click(arButton);
    });

    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ar');
    expect(screen.getByRole('heading', { level: 1, name: 'المزيد' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'الإطار الأخلاقي والتنظيمي' })).toBeInTheDocument();

    const frButton = screen.getByRole('button', { name: /Français/i });
    await act(async () => {
      fireEvent.click(frButton);
    });

    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();
  });

  it('bascule le thème entre Clair, Sombre et Système avec persistance', () => {
    let themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    let createdMeta = false;
    if (!themeColorMeta) {
      themeColorMeta = document.createElement('meta');
      themeColorMeta.name = 'theme-color';
      themeColorMeta.content = '#f6f8f7';
      document.head.appendChild(themeColorMeta);
      createdMeta = true;
    }

    try {
      render(<App />);

      const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
      fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));

      const darkButton = screen.getByRole('button', { name: 'Sombre' });
      const lightButton = screen.getByRole('button', { name: 'Clair' });
      const systemButton = screen.getByRole('button', { name: 'Système' });

      fireEvent.click(darkButton);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(themeColorMeta.getAttribute('content')).toBe('#0d1520');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(darkButton).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(lightButton);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(themeColorMeta.getAttribute('content')).toBe('#f6f8f7');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
      expect(lightButton).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(systemButton);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
      expect(systemButton).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(themeColorMeta.getAttribute('content')).toBe('#f6f8f7');

      act(() => {
        setMockSystemPrefersDark(true);
      });
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(themeColorMeta.getAttribute('content')).toBe('#0d1520');
    } finally {
      if (createdMeta) {
        themeColorMeta.remove();
      }
    }
  });
});
