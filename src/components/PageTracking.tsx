import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import { trackPageView } from '../utils/analytics';

/**
 * Counts each screen once. `startAnalytics` has counted the one the app opened on.
 *
 * GA can count address changes by itself, but the map keeps the open stop and line in
 * the address, so every tap on one would be a page view. That setting has to stay off:
 * Admin → Data streams → Enhanced measurement → Page views → browser history events.
 */
export function PageTracking() {
  const { pathname } = useLocation();
  const counted = useRef(pathname);

  useEffect(() => {
    if (pathname === counted.current) return;
    counted.current = pathname;
    trackPageView(pathname);
  }, [pathname]);

  return null;
}
