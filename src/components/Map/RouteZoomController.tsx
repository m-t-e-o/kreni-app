import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';

import type { Stop } from '../../utils/gtfs';

import { flyToBoundsVisible } from './mapCamera';

interface RouteZoomControllerProps {
  platformStops: Stop[];
  routeStops: string[];
  selectedRouteId: null | string;
  zoomTrigger?: number;
}

export function RouteZoomController({
  platformStops,
  routeStops,
  selectedRouteId,
  zoomTrigger = 0,
}: RouteZoomControllerProps) {
  const map = useMap();
  // Which route + trigger the map was last fitted to. Recorded only once the
  // fit has happened: a route's stops arrive after it is selected, and marking
  // the route as handled before then left a newly opened line unframed.
  const fittedKey = useRef<null | string>(null);

  useEffect(() => {
    if (!selectedRouteId) {
      fittedKey.current = null;
      return;
    }
    const key = `${selectedRouteId}:${zoomTrigger}`;
    if (key === fittedKey.current) return;

    const routeStopIds = new Set(routeStops);
    const stopsForRoute = platformStops.filter((s) => routeStopIds.has(s.id));
    if (stopsForRoute.length === 0) return;
    const bounds = L.latLngBounds(stopsForRoute.map((s) => [s.lat, s.lon]));
    if (!bounds.isValid()) return;

    fittedKey.current = key;
    // The route panel opens over the top of the map; frame the line below it.
    flyToBoundsVisible(map, bounds, { anticipatePanel: true, maxZoom: 15 });
  }, [selectedRouteId, routeStops, platformStops, map, zoomTrigger]);

  return null;
}
