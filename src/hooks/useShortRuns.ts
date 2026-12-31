import { useEffect, useState } from 'react';

import type { TripStripProps } from '../components/common/TripStrip';
import type { RouteTimetable } from '../utils/gtfs';

import { fetchRouteTimetable } from '../utils/gtfs';
import { servesLeg } from '../utils/openTrip';

/**
 * For departures of a planned trip's line that turn back before the stop to get
 * off at: the name of the last stop they do serve. Null for all others, while
 * the timetable is loading and without a trip.
 */
export function useShortRuns(
  strip: null | TripStripProps | undefined,
  dataDir: string
): (tripId: string) => null | string {
  const [loaded, setLoaded] = useState<null | { routeId: string; table: RouteTimetable }>(null);
  const leg = strip?.trip.option.legs[strip.legIndex];
  const routeId = leg?.route.id;

  useEffect(() => {
    if (!routeId) return;
    let cancelled = false;
    fetchRouteTimetable(routeId, dataDir).then(
      (table) => !cancelled && setLoaded({ routeId, table }),
      () => undefined
    );
    return () => {
      cancelled = true;
    };
  }, [dataDir, routeId]);

  return (tripId) => {
    const tripStops = loaded?.routeId === routeId ? loaded?.table[tripId] : undefined;
    if (!strip || !leg || !tripStops || servesLeg(leg, tripStops, strip.stopsById)) return null;
    return strip.stopsById.get(tripStops[tripStops.length - 1][0])?.name ?? '';
  };
}
