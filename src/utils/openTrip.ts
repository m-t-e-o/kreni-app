/**
 * A planned trip the user opened, kept while they look at its stops and
 * vehicles, so that each of those can say what it means for the trip.
 */

import type { Stop } from './gtfs';
import type { TripEndPoint, TripLeg, TripOption } from './tripPlan';

export interface OpenTrip {
  /** The platform to stand on for each leg. */
  boardStopIds: string[];
  /** What the user searched for; reopens the same results. */
  ends: { from: TripEndPoint; to: TripEndPoint };
  option: TripOption;
}

/** Where a vehicle is on its own trip, and what that trip calls at. */
export interface RideVehicle {
  /** Null while its position is unknown or cannot be trusted. */
  position: null | { atStop: boolean; stopIndex: number };
  /** [stopId, sequence, minutes from midnight] in the order served. */
  tripStops: [string, number, number][];
}

/** What a vehicle means for a leg. `null` stops away: already behind it. */
export type RideView =
  { board: RideStop; kind: 'ride'; off: RideStop } | { kind: 'elsewhere' } | { kind: 'passed' };

interface RideStop {
  /** Scheduled, minutes from midnight. */
  minutes: number;
  /** 0 = standing there, 1 = its next stop; undefined = position unknown. */
  stopsAway?: null | number;
}

/** The leg that starts at this platform, or -1. */
export const legFromStop = (trip: OpenTrip, stopId: string) => trip.boardStopIds.indexOf(stopId);

/** The leg ridden on this line, or -1. */
export const legOnRoute = (trip: OpenTrip, routeId: string) =>
  trip.option.legs.findIndex((leg) => leg.route.id === routeId);

export function rideView(
  leg: TripLeg,
  { position, tripStops }: RideVehicle,
  stopsById: Map<string, Stop>
): RideView {
  const calls = tripStops.map(([id]) => stopsById.get(id)?.parentStation || id);
  const boardAt = calls.indexOf(leg.parentStopIds[leg.fromIndex]);
  const offAt = calls.indexOf(leg.parentStopIds[leg.toIndex], boardAt + 1);
  // The other direction, or a run that turns back earlier.
  if (boardAt < 0 || offAt < 0) return { kind: 'elsewhere' };

  const stopAt = (index: number): RideStop => {
    const minutes = tripStops[index][2];
    if (!position) return { minutes };
    const away = index - position.stopIndex + (position.atStop ? 0 : 1);
    return { minutes, stopsAway: index < position.stopIndex ? null : away };
  };
  const off = stopAt(offAt);
  return off.stopsAway === null
    ? { kind: 'passed' }
    : { board: stopAt(boardAt), kind: 'ride', off };
}

/** Whether this run calls at both ends of the leg, in that order. */
export const servesLeg = (
  leg: TripLeg,
  tripStops: RideVehicle['tripStops'],
  stopsById: Map<string, Stop>
) => rideView(leg, { position: null, tripStops }, stopsById).kind !== 'elsewhere';
