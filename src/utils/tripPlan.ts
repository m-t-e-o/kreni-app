/**
 * A trip between two names people know: what each end offers, and what a planned
 * trip consists of. The planner picks the stops; `tripSearch.ts` finds the trips.
 */

import type { Position } from './nearbyStops';
import type { TripArea, TripPoint, TripPointIndex } from './tripPoints';

import { haversineMeters } from './format';
import { type Route, type Stop } from './gtfs';
import { walkMinutes } from './nearbyStops';

export interface PlannedTrip {
  option: TripOption;
  time: TripTime;
}

export interface RideTime {
  arrivalMs: number;
  departureMs: number;
  /** Getting off and on in the timetable's own minutes, from midnight of its day. */
  off: number;
  on: number;
  serviceId: string;
}

/** One end of a trip: the stops it can use and the walk to each. */
export interface TripEnd {
  at: Position;
  /** Whether `at` is a real spot; a neighbourhood only has a middle. */
  exact: boolean;
  /** The walk starts now, so the first ride must wait for it. */
  isUser: boolean;
  /** Stop id → minutes on foot. */
  stops: Map<string, number>;
}

export type TripEndPoint = Exclude<TripPoint, { kind: 'district' }>;

export interface TripLeg {
  /** The platform to stand on. */
  boardStopId: string;
  directionKey: string;
  fromIndex: number;
  /** Where this very run calls, first to last. */
  parentStopIds: string[];
  route: Route;
  toIndex: number;
  /** Minutes on foot from where the ride before it ended. */
  walkBefore: number;
}

export interface TripOption {
  /** One ride, or up to three with changes between them. */
  legs: TripLeg[];
  walkFrom: number;
  walkTo: number;
}

export interface TripTime {
  arrivalMs: number;
  departureMs: number;
  legs: RideTime[];
}

/** Someone this close to a stop of the neighbourhood is in it. */
const USER_IN_AREA_METERS = 500;

const metersBetween = (a: Position, b: Position) => haversineMeters(a.lat, a.lon, b.lat, b.lon);

/** Minutes between the two ends on foot, when both are real spots or close by. */
export function walkBetween(from: TripEnd, to: TripEnd): number {
  return walkMinutes(metersBetween(from.at, to.at));
}

/** The stop named like the neighbourhood, or its most central one. */
function middleOf(area: Extract<TripArea, { kind: 'neighbourhood' }>, stops: Stop[]): Position {
  const namesake = stops.find((s) => s.name === area.name);
  if (namesake) return namesake;
  const home = stops.slice(0, area.homeCount || stops.length);
  const mean = {
    lat: home.reduce((sum, s) => sum + s.lat, 0) / home.length,
    lon: home.reduce((sum, s) => sum + s.lon, 0) / home.length,
  };
  return home.reduce((best, s) => (metersBetween(s, mean) < metersBetween(best, mean) ? s : best));
}

export const findPoint = (index: TripPointIndex, key: string): TripEndPoint | undefined =>
  index.stops.find(({ point }) => tripPointKey(point) === key)?.point ??
  index.areas.find(({ point }) => tripPointKey(point) === key)?.point;

/** Reads one end; `user` is given for the start only, to begin from where they stand. */
export function tripEnd(
  point: TripEndPoint,
  stopsById: Map<string, Stop>,
  user: null | Position
): TripEnd {
  if (point.kind === 'stop') {
    return { at: point.stop, exact: true, isUser: false, stops: new Map([[point.stop.id, 0]]) };
  }
  const stops = point.stopIds.flatMap((id) => stopsById.get(id) ?? []);
  const isUser =
    point.kind === 'location' ||
    (!!user &&
      point.kind === 'neighbourhood' &&
      stops.some((s) => metersBetween(user, s) <= USER_IN_AREA_METERS));
  const at =
    point.kind === 'neighbourhood' ? (isUser && user ? user : middleOf(point, stops)) : point.near;
  return {
    at,
    exact: isUser || point.kind === 'place',
    isUser,
    stops: new Map(stops.map((s) => [s.id, walkMinutes(metersBetween(at, s))])),
  };
}

/** Stable name of a choice, for the list of recent ones. */
export function tripPointKey(point: TripEndPoint): string {
  if (point.kind === 'stop') return `stop:${point.stop.id}`;
  return point.kind === 'location' ? 'location' : `${point.kind}:${point.name}`;
}
