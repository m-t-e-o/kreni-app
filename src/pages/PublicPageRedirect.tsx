/**
 * Opens the standalone station and line pages' addresses inside the app.
 *
 * On the web these addresses are static files and never reach the SPA. In the
 * Android app they do: App Links hands every kreni.app link to it, and without
 * these routes a station found on Google opened a blank screen.
 */

import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { TRANSIT_MODE } from '../config/modes';
import { useInitialData } from '../hooks/useInitialData';
import { useNavigationStore } from '../stores/navigationStore';
import { findStationPlatform } from '../utils/publicPages';

/** `/linija/11` → line 11 on the map. */
export function LinePageRedirect() {
  const { line = '' } = useParams();
  return <Navigate replace to={`/?route=${encodeURIComponent(line)}`} />;
}

/** `/stanica/kvaternikov-trg` → that station's departures, with the map on it. */
export function StationPageRedirect() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { error, loading, stops } = useInitialData({ dataDir: TRANSIT_MODE.dataDir });
  const requestMapFlyTo = useNavigationStore((s) => s.requestMapFlyTo);

  useEffect(() => {
    if (loading) return;
    const platform = error ? null : findStationPlatform(stops, slug);
    if (platform) {
      // A `?stop=` address selects the stop but leaves the map where it was.
      requestMapFlyTo({ lat: platform.lat, lng: platform.lon, zoom: TRANSIT_MODE.stopZoom });
    }
    navigate(platform ? `/?stop=${encodeURIComponent(platform.id)}` : '/', { replace: true });
  }, [error, loading, navigate, requestMapFlyTo, slug, stops]);

  return (
    <div className="h-full flex items-center justify-center">
      <div className="loading loading-spinner loading-lg" />
    </div>
  );
}
