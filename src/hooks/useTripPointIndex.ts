import { useEffect, useMemo, useState } from 'react';

import type { PlacesIndex, Route, RouteParentStopsIndex, Stop } from '../utils/gtfs';

import { fetchPlaces, fetchRouteParentStops } from '../utils/gtfs';
import { buildTripPointIndex } from '../utils/tripPoints';

const NO_LINES: RouteParentStopsIndex = {};
const NO_PLACES: PlacesIndex = { districts: [], neighbourhoods: [], places: [] };

/**
 * Everything a trip can be searched by. Without the places file (an older
 * deploy, or offline before the first load) the search still finds stops.
 */
export function useTripPointIndex(
  isOpen: boolean,
  parentStops: Stop[],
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

  const index = useMemo(
    () => buildTripPointIndex(parentStops, lines, routesById, places),
    [parentStops, lines, routesById, places]
  );
  return { index, lines };
}
