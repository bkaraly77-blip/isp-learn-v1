import { createContext, useContext } from 'react';

export type PrimaryNavId = 'home' | 'catalog' | 'library' | 'scientific-watch' | 'more';
export type AppRoute =
  | PrimaryNavId
  | 'ai-assistant'
  | 'progress'
  | 'weekly-plan'
  | 'content-reader';

export interface RouteParams {
  resourceId?: string;
  learningPathId?: string;
}

export interface ParsedLocation {
  route: AppRoute;
  params: RouteParams;
}

export const ROUTE_HASH_MAP: Record<AppRoute, string> = {
  home: '#/',
  catalog: '#/formations',
  library: '#/bibliotheque',
  'scientific-watch': '#/veille',
  more: '#/plus',
  'ai-assistant': '#/plus/assistant-ia',
  progress: '#/plus/progression',
  'weekly-plan': '#/plus/plan-hebdomadaire',
  'content-reader': '#/lecteur',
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
  '#/plus/progression': 'progress',
  '#/plus/plan-hebdomadaire': 'weekly-plan',
};

export function buildReaderHash(resourceId: string, learningPathId?: string): string {
  const base = `#/lecteur/${encodeURIComponent(resourceId)}`;
  if (learningPathId) {
    return `${base}?path=${encodeURIComponent(learningPathId)}`;
  }
  return base;
}

export function parseLocationFromHash(hash: string): ParsedLocation {
  const trimmed = hash.trim();
  const normalized = trimmed.toLowerCase();

  if (normalized.startsWith('#/lecteur/')) {
    const rawRest = trimmed.slice('#/lecteur/'.length);
    const [rawResourceId, rawQuery] = rawRest.split('?', 2);
    const resourceId = rawResourceId ? decodeURIComponent(rawResourceId) : '';
    let learningPathId: string | undefined;
    if (rawQuery) {
      const searchParams = new URLSearchParams(rawQuery);
      const pathValue = searchParams.get('path');
      if (pathValue) {
        learningPathId = pathValue;
      }
    }
    if (resourceId.length > 0) {
      return {
        route: 'content-reader',
        params: learningPathId ? { resourceId, learningPathId } : { resourceId },
      };
    }
    return { route: 'catalog', params: {} };
  }

  return {
    route: HASH_ROUTE_MAP[normalized] ?? 'home',
    params: {},
  };
}

export function parseRouteFromHash(hash: string): AppRoute {
  return parseLocationFromHash(hash).route;
}

export function getPrimaryNavForRoute(route: AppRoute): PrimaryNavId {
  if (route === 'ai-assistant' || route === 'progress' || route === 'weekly-plan') {
    return 'more';
  }
  if (route === 'content-reader') {
    return 'catalog';
  }
  return route;
}

export interface RouterContextValue {
  route: AppRoute;
  params: RouteParams;
  activeNav: PrimaryNavId;
  navigate: (route: AppRoute) => void;
  openResource: (
    resourceId: string,
    options?: { learningPathId?: string; returnTo?: AppRoute },
  ) => void;
  returnFromReader: () => void;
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
