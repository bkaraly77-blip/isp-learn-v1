import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ROUTE_HASH_MAP,
  RouterContext,
  getPrimaryNavForRoute,
  parseRouteFromHash,
  type AppRoute,
} from './router-context';

interface RouterProviderProps {
  children: ReactNode;
}

export function RouterProvider({ children }: RouterProviderProps) {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseRouteFromHash(window.location.hash) : 'home',
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseRouteFromHash(window.location.hash));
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
    setRoute(target);
  }, []);

  const activeNav = getPrimaryNavForRoute(route);

  const value = useMemo(
    () => ({
      route,
      activeNav,
      navigate,
      getHref,
    }),
    [route, activeNav, navigate, getHref],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
