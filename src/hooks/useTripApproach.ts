import { useMemo } from 'react';

import type { Stop } from '../utils/gtfs';
import type { TripLeg, TripTime } from '../utils/tripPlan';

import { useGTFSMode } from '../contexts/GTFSModeContext';
import { useRealtimeStore } from '../stores/realtimeStore';
import { rideView } from '../utils/openTrip';
import { tripIdOf } from '../utils/tripSearch';
import { useRouteTimetable } from './useRouteTimetable';
import { useStaticTripResolver } from './useStaticTripResolver';
import { useVehicleStopPreview } from './useVehicleStopPreview';

/** The same run is in the timetable again tomorrow; that one is not out yet. */
const MAX_AHEAD_MS = 2 * 60 * 60_000;

/**
 * How many stops away the very vehicle this trip starts with is: 0 while it
 * stands at the stop. Null unless its position is known and still ahead of the
 * stop. Worked out as on the vehicle's own card, so the two always agree.
 */
export function useTripApproach(
  leg: TripLeg,
  time: TripTime,
  stopsById: Map<string, Stop>
): null | number {
  const { dataDir } = useGTFSMode();
  const { data: routeTimetable } = useRouteTimetable(leg.route.id, dataDir);
  const tripIds = useMemo(() => Object.keys(routeTimetable ?? {}), [routeTimetable]);
  const resolver = useStaticTripResolver(tripIds, { dataDir });
  const positions = useRealtimeStore((s) => s.vehiclePositions);
  const updates = useRealtimeStore((s) => s.tripUpdates);

  const ride = time.legs[0];
  const wanted = useMemo(
    () => routeTimetable && tripIdOf(routeTimetable, leg, ride),
    [leg, ride, routeTimetable]
  );
  const position = useMemo(() => {
    if (!wanted) return null;
    for (const vehicle of positions.values()) {
      if (vehicle.routeId === leg.route.id && resolver.resolve(vehicle.tripId) === wanted) {
        return vehicle;
      }
    }
    return null;
  }, [leg.route.id, positions, resolver, wanted]);

  const preview = useVehicleStopPreview({
    activeTripId: position?.tripId ?? null,
    clickedTripUpdate: position && updates.get(position.tripId),
    clickedVehiclePos: position,
    routeTimetable,
    stopsById,
  });
  if (!position || !preview?.ride) return null;
  if (time.departureMs - position.timestamp * 1000 > MAX_AHEAD_MS) return null;
  const view = rideView(leg, preview.ride, stopsById);
  return view.kind === 'ride' ? (view.board.stopsAway ?? null) : null;
}
