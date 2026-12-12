import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { changeAppLanguage } from '../core/i18n';
import { getDefaultIspLearnDatabase } from '../core/infrastructure';

let systemPrefersDark = false;
const listeners = new Set<(event: MediaQueryListEvent) => void>();

export function setMockSystemPrefersDark(matches: boolean): void {
  systemPrefersDark = matches;
  const event = {
    matches,
    media: '(prefers-color-scheme: dark)',
  } as MediaQueryListEvent;
  listeners.forEach((listener) => listener(event));
}

function installMatchMediaMock(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryList => ({
      matches: query === '(prefers-color-scheme: dark)' ? systemPrefersDark : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          listeners.add(listener as (event: MediaQueryListEvent) => void);
        }
      },
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          listeners.delete(listener as (event: MediaQueryListEvent) => void);
        }
      },
      dispatchEvent: () => false,
    }),
  });
}

installMatchMediaMock();

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
  systemPrefersDark = false;
  listeners.clear();
  window.localStorage.clear();
  window.location.hash = '';
});

afterEach(async () => {
  vi.unstubAllEnvs();
  cleanup();
  const db = getDefaultIspLearnDatabase();
  if (db.isOpen()) {
    await Promise.all(db.tables.map((table) => table.clear()));
  }
  window.localStorage.clear();
  window.location.hash = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.style.colorScheme = '';
  await changeAppLanguage('fr');
});
