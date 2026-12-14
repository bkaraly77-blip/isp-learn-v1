import { createContext, useContext } from 'react';

export type PrimaryNavId = 'home' | 'catalog' | 'ai-assistant' | 'scientific-watch' | 'more';
export type AppRoute =
  | PrimaryNavId
  | 'library'
  | 'editorial'
  | 'admin'
  | 'progress'
  | 'weekly-plan'
  | 'assessments'
  | 'search'
  | 'content-reader';

export interface RouteParams {
  resourceId?: string;
  learningPathId?: string;
  sectionId?: string;
  assessmentId?: string;
  mode?: 'express';
  serviceId?: string;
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
  editorial: '#/plus/editorial',
  admin: '#/plus/admin',
  progress: '#/plus/progression',
  'weekly-plan': '#/plus/plan-hebdomadaire',
  assessments: '#/plus/evaluations',
  search: '#/recherche',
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
  '#/assistant-ia': 'ai-assistant',
  '#/plus/assistant-ia': 'ai-assistant',
  '#/plus/editorial': 'editorial',
  '#/plus/admin': 'admin',
  '#/plus/progression': 'progress',
  '#/plus/plan-hebdomadaire': 'weekly-plan',
  '#/plus/evaluations': 'assessments',
  '#/recherche': 'search',
};

export function buildCatalogHash(serviceId?: string): string {
  if (!serviceId || serviceId === 'ALL') {
    return ROUTE_HASH_MAP.catalog;
  }
  return `${ROUTE_HASH_MAP.catalog}?service=${encodeURIComponent(serviceId)}`;
}

export function buildReaderHash(
  resourceId: string,
  learningPathId?: string,
  sectionId?: string,
): string {
  const base = `#/lecteur/${encodeURIComponent(resourceId)}`;
  const searchParams = new URLSearchParams();
  if (learningPathId) {
    searchParams.set('path', learningPathId);
  }
  if (sectionId) {
    searchParams.set('section', sectionId);
  }
  const query = searchParams.toString();
  return query.length > 0 ? `${base}?${query}` : base;
}

export function buildAiAssistantHash(contextResourceId?: string): string {
  if (!contextResourceId) {
    return ROUTE_HASH_MAP['ai-assistant'];
  }
  return `${ROUTE_HASH_MAP['ai-assistant']}?resource=${encodeURIComponent(contextResourceId)}`;
}

export function buildAssessmentHash(assessmentId?: string, mode?: 'express'): string {
  if (mode === 'express' || assessmentId === 'express') {
    return `${ROUTE_HASH_MAP.assessments}?mode=express`;
  }
  if (!assessmentId) {
    return ROUTE_HASH_MAP.assessments;
  }
  return `${ROUTE_HASH_MAP.assessments}?assessmentId=${encodeURIComponent(assessmentId)}`;
}

export function parseLocationFromHash(hash: string): ParsedLocation {
  const trimmed = hash.trim();
  const normalized = trimmed.toLowerCase();

  if (normalized.startsWith('#/lecteur/')) {
    const rawRest = trimmed.slice('#/lecteur/'.length);
    const [rawResourceId, rawQuery] = rawRest.split('?', 2);
    const resourceId = rawResourceId ? decodeURIComponent(rawResourceId) : '';
    let learningPathId: string | undefined;
    let sectionId: string | undefined;
    if (rawQuery) {
      const searchParams = new URLSearchParams(rawQuery);
      const pathValue = searchParams.get('path');
      if (pathValue) {
        learningPathId = pathValue;
      }
      const sectionValue = searchParams.get('section');
      if (sectionValue) {
        sectionId = sectionValue;
      }
    }
    if (resourceId.length > 0) {
      return {
        route: 'content-reader',
        params: {
          resourceId,
          ...(learningPathId ? { learningPathId } : {}),
          ...(sectionId ? { sectionId } : {}),
        },
      };
    }
    return { route: 'catalog', params: {} };
  }

  if (normalized.startsWith('#/plus/assistant-ia?') || normalized.startsWith('#/assistant-ia?')) {
    const queryIndex = trimmed.indexOf('?');
    const rawQuery = queryIndex >= 0 ? trimmed.slice(queryIndex + 1) : '';
    const searchParams = new URLSearchParams(rawQuery);
    const resourceValue = searchParams.get('resource');
    return {
      route: 'ai-assistant',
      params: resourceValue ? { resourceId: resourceValue } : {},
    };
  }

  if (normalized.startsWith('#/plus/evaluations?')) {
    const rawQuery = trimmed.slice('#/plus/evaluations?'.length);
    const searchParams = new URLSearchParams(rawQuery);
    const modeValue = searchParams.get('mode');
    if (modeValue === 'express') {
      return {
        route: 'assessments',
        params: { mode: 'express' },
      };
    }
    const assessmentId = searchParams.get('assessmentId')?.trim() ?? '';
    if (assessmentId === 'express') {
      return {
        route: 'assessments',
        params: { mode: 'express' },
      };
    }
    if (assessmentId.length > 0) {
      return {
        route: 'assessments',
        params: { assessmentId },
      };
    }
    return { route: 'assessments', params: {} };
  }

  if (normalized.startsWith('#/plus/evaluations/')) {
    const rawId = trimmed.slice('#/plus/evaluations/'.length);
    const assessmentId = rawId ? decodeURIComponent(rawId) : '';
    if (assessmentId === 'express') {
      return {
        route: 'assessments',
        params: { mode: 'express' },
      };
    }
    if (assessmentId.length > 0) {
      return {
        route: 'assessments',
        params: { assessmentId },
      };
    }
    return { route: 'assessments', params: {} };
  }

  if (normalized.startsWith('#/formations?')) {
    const rawQuery = trimmed.slice('#/formations?'.length);
    const searchParams = new URLSearchParams(rawQuery);
    const serviceValue = searchParams.get('service');
    return {
      route: 'catalog',
      params: serviceValue ? { serviceId: serviceValue } : {},
    };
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
  if (
    route === 'library' ||
    route === 'editorial' ||
    route === 'admin' ||
    route === 'progress' ||
    route === 'weekly-plan' ||
    route === 'assessments'
  ) {
    return 'more';
  }
  if (route === 'content-reader' || route === 'search') {
    return 'catalog';
  }
  return route;
}

export interface RouterContextValue {
  route: AppRoute;
  params: RouteParams;
  activeNav: PrimaryNavId;
  navigate: (route: AppRoute) => void;
  openCatalog: (serviceId?: string) => void;
  openAiAssistant: (contextResourceId?: string) => void;
  openResource: (
    resourceId: string,
    options?: { learningPathId?: string; sectionId?: string; returnTo?: AppRoute },
  ) => void;
  openAssessment: (
    assessmentId?: string,
    options?: { returnTo?: AppRoute; mode?: 'express' },
  ) => void;
  returnFromReader: () => void;
  returnFromAssessment: () => void;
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
