import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ROUTE_HASH_MAP,
  RouterContext,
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
  const [readerReturnRoute, setReaderReturnRoute] = useState<AppRoute>('catalog');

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

  const openResource = useCallback(
    (
      resourceId: string,
      options?: { learningPathId?: string; returnTo?: AppRoute },
    ) => {
      const returnRoute =
        options?.returnTo ??
        (locationState.route === 'content-reader' ? readerReturnRoute : locationState.route);
      setReaderReturnRoute(returnRoute === 'content-reader' ? 'catalog' : returnRoute);

      const targetHash = buildReaderHash(resourceId, options?.learningPathId);
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setLocationState({
        route: 'content-reader',
        params: options?.learningPathId
          ? { resourceId, learningPathId: options.learningPathId }
          : { resourceId },
      });
    },
    [locationState.route, readerReturnRoute],
  );

  const returnFromReader = useCallback(() => {
    const fallbackRoute = readerReturnRoute === 'content-reader' ? 'catalog' : readerReturnRoute;
    navigate(fallbackRoute);
  }, [navigate, readerReturnRoute]);

  const activeNav = getPrimaryNavForRoute(locationState.route);

  const value = useMemo(
    () => ({
      route: locationState.route,
      params: locationState.params,
      activeNav,
      navigate,
      openResource,
      returnFromReader,
      getHref,
    }),
    [locationState, activeNav, navigate, openResource, returnFromReader, getHref],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
