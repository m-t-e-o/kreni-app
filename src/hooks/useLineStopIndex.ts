import { useEffect, useMemo, useState } from 'react';

import type { PlacesIndex, Route, RouteParentStopsIndex, Stop } from '../utils/gtfs';

import { fetchPlaces, fetchRouteParentStops } from '../utils/gtfs';
import { buildLineStopIndex } from '../utils/lineStopSearch';
import { buildTripPointIndex } from '../utils/tripPoints';

const NO_LINES: RouteParentStopsIndex = {};
const NO_PLACES: PlacesIndex = { districts: [], neighbourhoods: [], places: [] };

/**
 * Everything the main search looks through. Lines can be found at once; the
 * stations follow when the file saying which lines stop where has arrived, and
 * the names of places and neighbourhoods with the places file.
 */
export function useLineStopIndex(
  isOpen: boolean,
  parentStops: Stop[],
  routes: Route[],
  routesById: Map<string, Route>,
  dataDir: string
) {
  const [lines, setLines] = useState(NO_LINES);
  const [places, setPlaces] = useState(NO_PLACES);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchRouteParentStops(dataDir)
      .then((data) => !cancelled && setLines(data))
      .catch(() => {});
    fetchPlaces(dataDir)
      .then((data) => !cancelled && setPlaces(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataDir, isOpen]);

  return useMemo(
    () =>
      buildLineStopIndex(
        routes,
        buildTripPointIndex(parentStops, lines, routesById, places),
        places
      ),
    [parentStops, lines, routes, routesById, places]
  );
}
