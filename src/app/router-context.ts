import { createContext, useContext } from 'react';

export type PrimaryNavId = 'home' | 'catalog' | 'library' | 'scientific-watch' | 'more';
export type AppRoute = PrimaryNavId | 'ai-assistant';

export const ROUTE_HASH_MAP: Record<AppRoute, string> = {
  home: '#/',
  catalog: '#/formations',
  library: '#/bibliotheque',
  'scientific-watch': '#/veille',
  more: '#/plus',
  'ai-assistant': '#/plus/assistant-ia',
};

const HASH_ROUTE_MAP: Record<string, AppRoute> = {
  '': 'home',
  '#': 'home',
  '#/': 'home',
  '#/formations': 'catalog',
  '#/bibliotheque': 'library',
  '#/veille': 'scientific-watch',
  '#/plus': 'more',
  '#/plus/assistant-ia': 'ai-assistant',
};

export function parseRouteFromHash(hash: string): AppRoute {
  const normalized = hash.trim().toLowerCase();
  return HASH_ROUTE_MAP[normalized] ?? 'home';
}

export function getPrimaryNavForRoute(route: AppRoute): PrimaryNavId {
  return route === 'ai-assistant' ? 'more' : route;
}

export interface RouterContextValue {
  route: AppRoute;
  activeNav: PrimaryNavId;
  navigate: (route: AppRoute) => void;
  getHref: (route: AppRoute) => string;
}

export const RouterContext = createContext<RouterContextValue | null>(null);

export function useRouter(): RouterContextValue {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return context;
}
