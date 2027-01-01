/**
 * Finds trips in the packed timetable of a day: every line, up to two changes.
 *
 * It works in rounds, one ride per round. Each round boards every line at every
 * stop reached so far and notes where that leads, so no connection is missed
 * and nothing has to be guessed beforehand. A way to a stop is dropped only when
 * another one is both earlier and less walking.
 */

import type { Position } from './nearbyStops';
import type { PlannedTrip, RideTime, TripEnd, TripLeg } from './tripPlan';

import { haversineMeters } from './format';
import { type Route, type RouteTimetable, type Stop, type TripPlanFile } from './gtfs';
import { walkMinutes } from './nearbyStops';

export interface TripDay {
  midnightMs: number;
  plan: TripPlanFile;
  serviceId: string;
}

/** Trips with the same stops and the same minutes between them, so none overtakes another. */
interface Line {
  directionKey: string;
  midnightMs: number;
  /** Minutes from the first stop to each one. */
  offsets: number[];
  parentStopIds: string[];
  platformIds: string[];
  route: Route;
  serviceId: string;
  /** Ascending, counted from the network's minute 0. */
  starts: number[];
}

interface Onboard {
  from: number;
  ready: Ready;
  /** When this run left its first stop. */
  start: number;
}

/** Standing at a stop, ready to board. */
interface Ready {
  at: number;
  /** Minutes on foot so far. */
  foot: number;
  previous: null | Ride;
  /** The part of `foot` since the last ride. */
  walk: number;
}

interface Ride extends Onboard {
  line: Line;
  to: number;
}

interface TripNetwork {
  /** Station → stations one stop before it, with the shortest ride between them. */
  before: Map<string, Map<string, number>>;
  /** Station → stations close enough to change at, with the walk in minutes. */
  footpaths: Map<string, [string, number][]>;
  /** Station → the lines that call there and where in their list of stops. */
  linesAt: Map<string, [Line, number][]>;
  /** What minute 0 is. */
  zeroMs: number;
}

const MAX_RIDES = 3;
/** Time to spare at a change, beyond the walk. */
const CHANGE_MINUTES = 2;
/** Stops this close count as one place to change. */
const CHANGE_METERS = 200;
/** A minute on foot is worth more than a minute on board. */
const WALK_WEIGHT = 1.5;
/** What a change costs beyond its time: the risk of missing it. */
const CHANGE_COST = 5;

/** Later departures are looked up this many times, for a choice of trips. */
const MAX_SEARCHES = 8;
const MAX_TRIPS = 6;
/** Next to a trip you can make now, one that gets there hours later is noise. */
const MAX_LATER_MINUTES = 90;
/** Most trips are found this near; only when none is does the search go on for a day. */
const NEAR_MINUTES = 120;
const MAX_AHEAD_MINUTES = 24 * 60;

interface Candidate {
  /** When to set off: to walk to the first stop, or to board there. */
  leave: number;
  /** Arrival, with walking and changes counted in. */
  rank: number;
  rides: Ride[];
}

export function buildTripNetwork(
  days: TripDay[],
  routesById: Map<string, Route>,
  stopsById: Map<string, Stop>
): TripNetwork {
  const zeroMs = Math.min(...days.map((day) => day.midnightMs));
  const linesAt: TripNetwork['linesAt'] = new Map();
  const before: TripNetwork['before'] = new Map();
  for (const { midnightMs, plan, serviceId } of days) {
    const shift = (midnightMs - zeroMs) / 60_000;
    const parents = plan.stops.map((id) => stopsById.get(id)?.parentStation || id);
    for (const [routeId, direction, stops, paces] of plan.lines) {
      const route = routesById.get(routeId);
      if (!route) continue;
      const parentStopIds = stops.map((i) => parents[i]);
      const platformIds = stops.map((i) => plan.stops[i]);
      for (const [gaps, steps] of paces) {
        const line: Line = {
          directionKey: String(direction),
          midnightMs,
          offsets: runningTotal([0, ...gaps]),
          parentStopIds,
          platformIds,
          route,
          serviceId,
          starts: runningTotal(steps).map((start) => start + shift),
        };
        parentStopIds.forEach((id, i) => {
          push(linesAt, id, [line, i]);
          if (!i) return;
          const rides = before.get(id) ?? new Map<string, number>();
          before.set(id, rides);
          const from = parentStopIds[i - 1];
          rides.set(from, Math.min(rides.get(from) ?? Infinity, gaps[i - 1]));
        });
      }
    }
  }
  return { before, footpaths: footpathsBetween([...linesAt.keys()], stopsById), linesAt, zeroMs };
}

/** Trips from now on, the best first. */
export function findTrips(
  network: TripNetwork,
  from: TripEnd,
  to: TripEnd,
  nowMs: number
): PlannedTrip[] {
  const now = Math.ceil((nowMs - network.zeroMs) / 60_000);
  const found = new Map<string, Candidate>();
  const left = leastLeft(network, to);
  let start = now;
  let limit = now + NEAR_MINUTES;
  for (let i = 0; i < MAX_SEARCHES && found.size < MAX_TRIPS; i++) {
    const trips = search(network, from, to, left, start, limit);
    if (!trips.length) {
      if (found.size || limit > now + NEAR_MINUTES) break;
      limit = now + MAX_AHEAD_MINUTES;
      continue;
    }
    for (const trip of trips) {
      const lines = trip.rides.map((ride) => ride.line.route.id);
      if (new Set(lines).size < lines.length) continue;
      const key = lines.join('|');
      const known = found.get(key);
      if (!known || compare(trip, known) < 0) found.set(key, trip);
    }
    start = Math.min(...trips.map((trip) => trip.leave)) + 1;
    const ranks = [...found.values()].map((trip) => trip.rank);
    if (ranks.length) limit = Math.min(...ranks) + MAX_LATER_MINUTES;
  }

  const sorted = [...found.values()].sort(compare);
  return sorted
    .filter(
      (trip) =>
        trip.rank <= sorted[0].rank + MAX_LATER_MINUTES &&
        !sorted.some(
          (other) =>
            compare(other, trip) < 0 &&
            other.leave >= trip.leave &&
            other.rides.length <= trip.rides.length
        )
    )
    .map((trip) => plannedTrip(trip, from, to, network.zeroMs));
}

/** The timetable's trip behind a ride; its vehicle reports under that id. */
export function tripIdOf(timetable: RouteTimetable, leg: TripLeg, ride: RideTime): null | string {
  const run = Object.entries(timetable).find(
    ([id, calls]) =>
      id.startsWith(`${ride.serviceId}_`) &&
      calls.length === leg.parentStopIds.length &&
      calls[leg.fromIndex][0] === leg.boardStopId &&
      calls[leg.fromIndex][2] === ride.on &&
      calls[leg.toIndex][2] === ride.off
  );
  return run?.[0] ?? null;
}

/** Sooner there first; of two equals the one that leaves later. */
const compare = (a: Candidate, b: Candidate) => a.rank - b.rank || b.leave - a.leave;

const boards = (ride: Ride) => ride.start + ride.line.offsets[ride.from];
const arrives = (ride: Ride) => ride.start + ride.line.offsets[ride.to];

/** Adds to a list in which nothing is both later and more walking than another. */
function addReady(list: Ready[], ready: Ready): boolean {
  if (list.some((r) => r.at <= ready.at && r.foot <= ready.foot)) return false;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].at >= ready.at && list[i].foot >= ready.foot) list.splice(i, 1);
  }
  list.push(ready);
  return true;
}

/** Index of the first value that is at least `min`. */
function firstAtLeast(values: number[], min: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle] < min) low = middle + 1;
    else high = middle;
  }
  return low;
}

function footpathsBetween(ids: string[], stopsById: Map<string, Stop>) {
  const paths: TripNetwork['footpaths'] = new Map();
  const stops = ids.flatMap((id) => stopsById.get(id) ?? []).sort((a, b) => a.lat - b.lat);
  stops.forEach((a, i) => {
    for (let j = i + 1; j < stops.length; j++) {
      const b = stops[j];
      // A degree of latitude is 111 km; the rest of the list is farther still.
      if (b.lat - a.lat > 0.002) break;
      const meters = metersBetween(a, b);
      if (meters > CHANGE_METERS) continue;
      push(paths, a.id, [b.id, walkMinutes(meters)]);
      push(paths, b.id, [a.id, walkMinutes(meters)]);
    }
  });
  return paths;
}

/**
 * What a trip still costs from each station at the very least: as if the next
 * vehicle were always there. A way that cannot win even so needs no search.
 */
function leastLeft({ before, footpaths }: TripNetwork, to: TripEnd): Map<string, number> {
  const left = new Map<string, number>();
  const queue: string[] = [];
  const reach = (id: string, cost: number) => {
    if (cost >= (left.get(id) ?? Infinity)) return;
    left.set(id, cost);
    queue.push(id);
  };
  for (const [id, walk] of to.stops) reach(id, walk * WALK_WEIGHT);
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    const cost = left.get(id) ?? 0;
    for (const [from, ride] of before.get(id) ?? []) reach(from, cost + ride);
    for (const [from, walk] of footpaths.get(id) ?? [])
      reach(from, cost + walk * (1 + WALK_WEIGHT));
  }
  return left;
}

const metersBetween = (a: Position, b: Position) => haversineMeters(a.lat, a.lon, b.lat, b.lon);

function plannedTrip(
  { rides }: Candidate,
  from: TripEnd,
  to: TripEnd,
  zeroMs: number
): PlannedTrip {
  const legs = rides.map(({ from: fromIndex, line, ready, to: toIndex }, i): TripLeg => ({
    boardStopId: line.platformIds[fromIndex],
    directionKey: line.directionKey,
    fromIndex,
    parentStopIds: line.parentStopIds,
    route: line.route,
    toIndex,
    walkBefore: i > 0 ? ready.walk : 0,
  }));
  const times = rides.map((ride): RideTime => {
    const midnight = (ride.line.midnightMs - zeroMs) / 60_000;
    return {
      arrivalMs: zeroMs + arrives(ride) * 60_000,
      departureMs: zeroMs + boards(ride) * 60_000,
      off: arrives(ride) - midnight,
      on: boards(ride) - midnight,
      serviceId: ride.line.serviceId,
    };
  });
  const last = legs[legs.length - 1];
  return {
    option: {
      legs,
      walkFrom: from.stops.get(legs[0].parentStopIds[legs[0].fromIndex]) ?? 0,
      walkTo: to.stops.get(last.parentStopIds[last.toIndex]) ?? 0,
    },
    time: {
      arrivalMs: times[times.length - 1].arrivalMs,
      departureMs: times[0].departureMs,
      legs: times,
    },
  };
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function runningTotal(steps: number[]): number[] {
  let total = 0;
  return steps.map((step) => (total += step));
}

/** The best trip with one ride, and each better one that more rides make possible. */
function search(
  network: TripNetwork,
  from: TripEnd,
  to: TripEnd,
  left: Map<string, number>,
  start: number,
  /** Only trips that rank better than this. */
  limit: number
): Candidate[] {
  const { footpaths, linesAt } = network;
  const found: Candidate[] = [];
  /** Everything reached so far, so that later rounds only go on from what is new. */
  const reached = new Map<string, Ready[]>();
  let fresh = new Map<string, Ready[]>();
  const arriveAt = (into: Map<string, Ready[]>, id: string, ready: Ready) => {
    let known = reached.get(id);
    if (!known) reached.set(id, (known = []));
    if (!addReady(known, ready)) return;
    const list = into.get(id);
    if (list) addReady(list, ready);
    else into.set(id, [ready]);
  };
  for (const [id, walk] of from.stops) {
    const at = start + (from.isUser ? walk : 0);
    arriveAt(fresh, id, { at, foot: walk, previous: null, walk });
  }

  /** The only lines worth taking when no change is left. */
  const lastLines = new Set(
    [...to.stops.keys()].flatMap((id) => linesAt.get(id) ?? []).map(([l]) => l)
  );

  let best = limit;
  for (let round = 0; round < MAX_RIDES && fresh.size; round++) {
    const isLast = round === MAX_RIDES - 1;
    const next = new Map<string, Ready[]>();
    const boardings = new Map<Line, Onboard[]>();
    for (const [id, readies] of fresh) {
      const least = left.get(id) ?? Infinity;
      for (const ready of readies) {
        const extra = ready.foot * WALK_WEIGHT + round * CHANGE_COST + least;
        if (ready.at + extra >= best) continue;
        for (const [line, i] of linesAt.get(id) ?? []) {
          if (isLast && !lastLines.has(line)) continue;
          const run = line.starts[firstAtLeast(line.starts, ready.at - line.offsets[i])];
          if (run === undefined || run + line.offsets[i] + extra >= best) continue;
          const list = boardings.get(line);
          if (list) list.push({ from: i, ready, start: run });
          else boardings.set(line, [{ from: i, ready, start: run }]);
        }
      }
    }

    let improved: null | Ride = null;
    for (const [line, waiting] of boardings) {
      waiting.sort((a, b) => a.from - b.from);
      const onboard: Onboard[] = [];
      let boarded = 0;
      for (let i = waiting[0].from; i < line.parentStopIds.length; i++) {
        const id = line.parentStopIds[i];
        if (onboard.length) {
          const walkTo = to.stops.get(id);
          const least = left.get(id) ?? Infinity;
          for (const { from: on, ready, start: run } of onboard) {
            const at = run + line.offsets[i];
            const rank = at + ready.foot * WALK_WEIGHT + round * CHANGE_COST;
            if (rank + least >= best) continue;
            const ride: Ride = { from: on, line, ready, start: run, to: i };
            if (walkTo !== undefined && rank + walkTo * WALK_WEIGHT < best) {
              best = rank + walkTo * WALK_WEIGHT;
              improved = ride;
            }
            if (isLast || rank + CHANGE_COST + least >= best) continue;
            const free = at + CHANGE_MINUTES;
            arriveAt(next, id, { at: free, foot: ready.foot, previous: ride, walk: 0 });
            for (const [nearId, walk] of footpaths.get(id) ?? []) {
              const foot = ready.foot + walk;
              arriveAt(next, nearId, { at: free + walk, foot, previous: ride, walk });
            }
          }
        }
        for (; waiting[boarded]?.from === i; boarded++) {
          const { ready, start: run } = waiting[boarded];
          if (onboard.some((o) => o.start <= run && o.ready.foot <= ready.foot)) continue;
          onboard.push(waiting[boarded]);
        }
      }
    }
    if (improved) {
      const rides = withoutWaiting(improved, network);
      const leave = boards(rides[0]) - (from.isUser ? rides[0].ready.walk : 0);
      found.push({ leave, rank: best, rides });
    }
    fresh = next;
  }
  return found;
}

/** The rides up to this one, each on the last run of its line that makes the next one. */
function withoutWaiting(last: Ride, { linesAt }: TripNetwork): Ride[] {
  const rides = [last];
  for (let { previous } = last.ready; previous; previous = previous.ready.previous) {
    const [next] = rides;
    const until = boards(next) - CHANGE_MINUTES - next.ready.walk;
    const { from, line, to } = previous;
    let latest = previous;
    for (const [other, on] of linesAt.get(line.parentStopIds[from]) ?? []) {
      if (other.route.id !== line.route.id) continue;
      const off = other.parentStopIds.indexOf(line.parentStopIds[to], on + 1);
      if (off < 0) continue;
      const start = other.starts[firstAtLeast(other.starts, until - other.offsets[off] + 1) - 1];
      const ride = { ...previous, from: on, line: other, start, to: off };
      if (start !== undefined && boards(ride) > boards(latest)) latest = ride;
    }
    rides.unshift(latest);
  }
  return rides;
}
