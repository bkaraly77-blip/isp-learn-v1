import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ROUTE_HASH_MAP,
  RouterContext,
  buildAiAssistantHash,
  buildAssessmentHash,
  buildCatalogHash,
  buildReaderHash,
  getPrimaryNavForRoute,
  parseLocationFromHash,
  type AppRoute,
  type ParsedLocation,
} from './router-context';

interface RouterProviderProps {
  children: ReactNode;
}

export function RouterProvider({ children }: RouterProviderProps) {
  const [locationState, setLocationState] = useState<ParsedLocation>(() =>
    typeof window !== 'undefined'
      ? parseLocationFromHash(window.location.hash)
      : { route: 'home', params: {} },
  );
  const [readerReturnLocation, setReaderReturnLocation] = useState<ParsedLocation>({
    route: 'catalog',
    params: {},
  });
  const [assessmentReturnLocation, setAssessmentReturnLocation] = useState<ParsedLocation>({
    route: 'more',
    params: {},
  });

  useEffect(() => {
    const handleHashChange = () => {
      setLocationState(parseLocationFromHash(window.location.hash));
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const getHref = useCallback((target: AppRoute) => ROUTE_HASH_MAP[target], []);

  const navigate = useCallback((target: AppRoute) => {
    const targetHash = ROUTE_HASH_MAP[target];
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setLocationState({ route: target, params: {} });
  }, []);

  const openCatalog = useCallback((serviceId?: string) => {
    const targetHash = buildCatalogHash(serviceId);
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setLocationState({
      route: 'catalog',
      params: serviceId && serviceId !== 'ALL' ? { serviceId } : {},
    });
  }, []);

  const openAiAssistant = useCallback((contextResourceId?: string) => {
    const targetHash = buildAiAssistantHash(contextResourceId);
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setLocationState({
      route: 'ai-assistant',
      params: contextResourceId ? { resourceId: contextResourceId } : {},
    });
  }, []);

  const openResource = useCallback(
    (
      resourceId: string,
      options?: { learningPathId?: string; sectionId?: string; returnTo?: AppRoute },
    ) => {
      if (options?.returnTo) {
        setReaderReturnLocation({
          route: options.returnTo === 'content-reader' ? 'catalog' : options.returnTo,
          params: {},
        });
      } else if (locationState.route !== 'content-reader') {
        setReaderReturnLocation(locationState);
      }

      const targetHash = buildReaderHash(
        resourceId,
        options?.learningPathId,
        options?.sectionId,
      );
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setLocationState({
        route: 'content-reader',
        params: {
          resourceId,
          ...(options?.learningPathId ? { learningPathId: options.learningPathId } : {}),
          ...(options?.sectionId ? { sectionId: options.sectionId } : {}),
        },
      });
    },
    [locationState],
  );

  const openAssessment = useCallback(
    (assessmentId?: string, options?: { returnTo?: AppRoute; mode?: 'express' }) => {
      if (options?.returnTo) {
        setAssessmentReturnLocation({
          route: options.returnTo === 'assessments' ? 'more' : options.returnTo,
          params: options.returnTo === 'content-reader' ? locationState.params : {},
        });
      } else if (locationState.route !== 'assessments') {
        setAssessmentReturnLocation(locationState);
      }

      const isExpress = options?.mode === 'express' || assessmentId === 'express';
      const resolvedId = isExpress ? undefined : assessmentId;
      const resolvedMode = isExpress ? 'express' : undefined;

      const targetHash = buildAssessmentHash(resolvedId, resolvedMode);
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setLocationState({
        route: 'assessments',
        params: {
          ...(resolvedId ? { assessmentId: resolvedId } : {}),
          ...(resolvedMode ? { mode: resolvedMode } : {}),
        },
      });
    },
    [locationState],
  );

  const returnFromReader = useCallback(() => {
    const fallback =
      readerReturnLocation.route === 'content-reader'
        ? { route: 'catalog' as AppRoute, params: {} }
        : readerReturnLocation;
    const targetHash =
      fallback.route === 'assessments'
        ? buildAssessmentHash(fallback.params.assessmentId, fallback.params.mode)
        : fallback.route === 'catalog'
          ? buildCatalogHash(fallback.params.serviceId)
          : ROUTE_HASH_MAP[fallback.route];
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setLocationState(fallback);
  }, [readerReturnLocation]);

  const returnFromAssessment = useCallback(() => {
    if (
      assessmentReturnLocation.route === 'content-reader' &&
      assessmentReturnLocation.params.resourceId
    ) {
      const targetHash = buildReaderHash(
        assessmentReturnLocation.params.resourceId,
        assessmentReturnLocation.params.learningPathId,
      );
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setLocationState(assessmentReturnLocation);
      return;
    }

    const fallbackRoute =
      assessmentReturnLocation.route === 'assessments' ||
      assessmentReturnLocation.route === 'content-reader'
        ? 'more'
        : assessmentReturnLocation.route;
    navigate(fallbackRoute);
  }, [assessmentReturnLocation, navigate]);

  const activeNav = getPrimaryNavForRoute(locationState.route);

  const value = useMemo(
    () => ({
      route: locationState.route,
      params: locationState.params,
      activeNav,
      navigate,
      openCatalog,
      openAiAssistant,
      openResource,
      openAssessment,
      returnFromReader,
      returnFromAssessment,
      getHref,
    }),
    [
      locationState,
      activeNav,
      navigate,
      openCatalog,
      openAiAssistant,
      openResource,
      openAssessment,
      returnFromReader,
      returnFromAssessment,
      getHref,
    ],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
