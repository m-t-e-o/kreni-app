/**
 * Plans a trip between two names people know. The planner picks the stops: for
 * every line it finds where to get on and off so that walking and riding
 * together take the least time, directly or with one change.
 */

import type { Position } from './nearbyStops';
import type { TransitJourneyTime } from './transitJourneyTime';
import type { TripArea, TripPoint, TripPointIndex } from './tripPoints';

import { haversineMeters } from './format';
import { type Route, type RouteParentStopsIndex, type RouteTimetable, type Stop } from './gtfs';
import { walkMinutes } from './nearbyStops';
import { isNightRoute } from './nightLines';
import { transitJourneys } from './transitJourneyTime';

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
  directionKey: string;
  fromIndex: number;
  parentStopIds: string[];
  route: Route;
  toIndex: number;
}

export interface TripOption {
  /** Estimated minutes, walking counted heavier; compares options without times. */
  cost: number;
  /** One ride, or two with a change between them. */
  legs: TripLeg[];
  /** Minutes on foot between the stops of a change. */
  transferWalk: number;
  walkFrom: number;
  walkTo: number;
}

export interface TripTime extends TransitJourneyTime {
  legs: TransitJourneyTime[];
}

type TripWay = Omit<TripLeg, 'fromIndex' | 'toIndex'>;

/** A minute on foot is worth more than a minute on board. */
const WALK_WEIGHT = 1.5;
/** What a change costs beyond its walk: the wait and the risk of missing it. */
const TRANSFER_COST = 10;
const TRANSFER_MARGIN_MINUTES = 2;
/** Lines that meet with a longer wait than this are no connection. */
const MAX_WAIT_MS = 30 * 60_000;
/** Stops this close count as one place to change. */
const TRANSFER_METERS = 200;
/** Someone this close to a stop of the neighbourhood is in it. */
const USER_IN_AREA_METERS = 500;

const TRAM_METERS_PER_MINUTE = 330;
const BUS_METERS_PER_MINUTE = 450;
const MINUTES_PER_STOP = 0.6;

const metersBetween = (a: Position, b: Position) => haversineMeters(a.lat, a.lon, b.lat, b.lon);

/** Every line that joins the two ends without a change, best first. */
export function directOptions(
  ways: TripWay[],
  from: TripEnd,
  to: TripEnd,
  stopsById: Map<string, Stop>
) {
  const best = new Map<string, TripOption>();
  for (const way of ways) {
    const ride = rideMinutes(way, stopsById);
    let board = -1;
    let boardCost = Infinity;
    way.parentStopIds.forEach((id, i) => {
      const walkTo = to.stops.get(id);
      if (walkTo !== undefined && board >= 0) {
        const cost = boardCost + ride[i] + walkTo * WALK_WEIGHT;
        if (cost < (best.get(way.route.id)?.cost ?? Infinity)) {
          best.set(way.route.id, {
            cost,
            legs: [{ ...way, fromIndex: board, toIndex: i }],
            transferWalk: 0,
            walkFrom: from.stops.get(way.parentStopIds[board]) ?? 0,
            walkTo,
          });
        }
      }
      const walkFrom = from.stops.get(id);
      if (walkFrom !== undefined && walkFrom * WALK_WEIGHT - ride[i] < boardCost) {
        board = i;
        boardCost = walkFrom * WALK_WEIGHT - ride[i];
      }
    });
  }
  return [...best.values()].sort((a, b) => a.cost - b.cost);
}

export function isNightOption(option: TripOption): boolean {
  return option.legs.some((leg) => isNightRoute(leg.route));
}

/** The next time a trip can be made; null when its lines do not run or do not meet. */
export function nextTripTime(
  option: TripOption,
  tables: Map<string, RouteTimetable>,
  from: TripEnd,
  stopsById: Map<string, Stop>,
  calendar: Record<string, string>,
  nowMs: number
): null | TripTime {
  const readyMs = nowMs + (from.isUser ? option.walkFrom * 60_000 : 0);
  const [firsts, seconds] = option.legs.map((leg) => {
    const table = tables.get(leg.route.id);
    if (!table) return [];
    const [on, off] = [leg.parentStopIds[leg.fromIndex], leg.parentStopIds[leg.toIndex]];
    return transitJourneys(table, on, off, stopsById, calendar, readyMs);
  });
  if (!seconds) {
    const [ride] = firsts;
    return ride ? { ...ride, legs: [ride] } : null;
  }

  const changeMs = (TRANSFER_MARGIN_MINUTES + option.transferWalk) * 60_000;
  let found: null | TripTime = null;
  for (const first of firsts) {
    const second = seconds.find((ride) => ride.departureMs >= first.arrivalMs + changeMs);
    if (!second) break;
    // A later start for the same second ride is less waiting at the change.
    if (found && second !== found.legs[1]) break;
    if (second.departureMs - first.arrivalMs > MAX_WAIT_MS) continue;
    found = { ...first, arrivalMs: second.arrivalMs, legs: [first, second] };
  }
  return found;
}

/** Compares timed options: when you get there, with walking and changes counted in. */
export function tripRank(option: TripOption, time: null | TripTime): number {
  if (!time) return Infinity;
  return (
    time.arrivalMs / 60_000 +
    (option.walkFrom + option.walkTo + option.transferWalk) * WALK_WEIGHT +
    (option.legs.length > 1 ? TRANSFER_COST / 2 : 0)
  );
}

export function tripWays(lines: RouteParentStopsIndex, routesById: Map<string, Route>): TripWay[] {
  return Object.entries(lines).flatMap(([routeId, ways]) => {
    const route = routesById.get(routeId);
    if (!route) return [];
    return Object.entries(ways).map(([directionKey, parentStopIds]) => ({
      directionKey,
      parentStopIds,
      route,
    }));
  });
}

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

/** Estimated minutes on board from the first stop to each one. */
function rideMinutes(way: TripWay, stopsById: Map<string, Stop>): number[] {
  const speed = way.route.type === 0 ? TRAM_METERS_PER_MINUTE : BUS_METERS_PER_MINUTE;
  let total = 0;
  return way.parentStopIds.map((id, i) => {
    const a = stopsById.get(way.parentStopIds[i - 1]);
    const b = stopsById.get(id);
    if (i > 0) total += MINUTES_PER_STOP + (a && b ? metersBetween(a, b) / speed : 1);
    return total;
  });
}

export const findPoint = (index: TripPointIndex, key: string): TripEndPoint | undefined =>
  index.stops.find(({ point }) => tripPointKey(point) === key)?.point ??
  index.areas.find(({ point }) => tripPointKey(point) === key)?.point;

/** Trips with one change, the best for each pair of lines, best first. */
export function transferOptions(
  ways: TripWay[],
  from: TripEnd,
  to: TripEnd,
  stopsById: Map<string, Stop>
) {
  interface Half {
    cost: number;
    end: number;
    walk: number;
    way: TripWay;
  }
  const arrivals = new Map<string, Half[]>();
  const departures = new Map<string, Half[]>();
  const add = (map: Map<string, Half[]>, id: string, half: Half) =>
    map.set(id, [...(map.get(id) ?? []), half]);

  for (const way of ways) {
    const ride = rideMinutes(way, stopsById);
    const ids = way.parentStopIds;
    let end = -1;
    let cost = Infinity;
    for (let i = 0; i < ids.length; i++) {
      if (end >= 0) {
        add(arrivals, ids[i], {
          cost: cost + ride[i],
          end,
          walk: from.stops.get(ids[end]) ?? 0,
          way,
        });
      }
      const walk = from.stops.get(ids[i]);
      if (walk !== undefined && walk * WALK_WEIGHT - ride[i] < cost) {
        end = i;
        cost = walk * WALK_WEIGHT - ride[i];
      }
    }
    end = -1;
    cost = Infinity;
    for (let i = ids.length - 1; i >= 0; i--) {
      if (end >= 0) {
        add(departures, ids[i], {
          cost: cost - ride[i],
          end,
          walk: to.stops.get(ids[end]) ?? 0,
          way,
        });
      }
      const walk = to.stops.get(ids[i]);
      if (walk !== undefined && walk * WALK_WEIGHT + ride[i] < cost) {
        end = i;
        cost = walk * WALK_WEIGHT + ride[i];
      }
    }
  }

  const best = new Map<string, TripOption>();
  for (const [offId, firsts] of arrivals) {
    const off = stopsById.get(offId);
    if (!off) continue;
    for (const [onId, seconds] of departures) {
      const on = stopsById.get(onId);
      // A degree of latitude is 111 km; this skips the exact sum for far stops.
      if (!on || Math.abs(on.lat - off.lat) > 0.002 || Math.abs(on.lon - off.lon) > 0.003) continue;
      const meters = onId === offId ? 0 : metersBetween(off, on);
      if (meters > TRANSFER_METERS) continue;
      const transferWalk = meters ? walkMinutes(meters) : 0;
      for (const first of firsts) {
        for (const second of seconds) {
          if (first.way.route.id === second.way.route.id) continue;
          const cost = first.cost + second.cost + transferWalk * WALK_WEIGHT + TRANSFER_COST;
          const key = `${first.way.route.id}|${second.way.route.id}`;
          if (cost >= (best.get(key)?.cost ?? Infinity)) continue;
          best.set(key, {
            cost,
            legs: [
              {
                ...first.way,
                fromIndex: first.end,
                toIndex: first.way.parentStopIds.indexOf(offId, first.end + 1),
              },
              {
                ...second.way,
                fromIndex: second.way.parentStopIds.lastIndexOf(onId, second.end - 1),
                toIndex: second.end,
              },
            ],
            transferWalk,
            walkFrom: first.walk,
            walkTo: second.walk,
          });
        }
      }
    }
  }
  return [...best.values()].sort((a, b) => a.cost - b.cost);
}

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
