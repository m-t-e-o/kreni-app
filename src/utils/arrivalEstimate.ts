/**
 * When a vehicle reaches a stop further along its run.
 *
 * The distance to a stop several stops away, as the crow flies, is shorter than
 * the way there and ignores every stop in between, so dividing it by the speed
 * makes vehicles look too close. Here the distance only counts up to the
 * vehicle's next stop; from there on the timetable says how long the run takes.
 *
 * Measured on the afternoon of Friday 1 January 2027, a holiday, against where
 * the vehicles really were: for a vehicle 5 to 12 minutes away the median error
 * was about 60 s for trams and 70 s for buses, where the straight distance was
 * off by about 160 s for both.
 */

import type { TripPlanFile } from './gtfs';

import { haversineMeters } from './format';
import { computeVehicleStopProgress } from './vehicles';

/** A day's runs, by line and platform. */
export type RunIndex = Map<string, { at: number; paces: Pace[]; stopIds: string[] }[]>;

interface Pace {
  offsets: number[];
  /** The minutes at which runs of this pace leave the first stop. */
  starts: Set<number>;
}

/** One run of a line and where our stop is on it. */
interface Run {
  /** Position of our stop in `stopIds`. */
  at: number;
  /** Minutes from the first stop to every stop, by the timetable. */
  offsets: number[];
  stopIds: string[];
}

/** The speed to assume for a vehicle that reports none, in m/s. */
const FALLBACK_SPEED = 5;
/** Within this distance of a stop the vehicle is at it, not past it. */
const NEAR_STOP_METRES = 75;
/**
 * The share of the timetable's minutes a run really takes. The timetable is in
 * whole minutes and leaves slack: five months of delays show trams at 0.92 of it
 * all day. With 1 the estimate came a minute later than the vehicle half the
 * time, and a rider who trusts it misses the ride; with 0.85 it leans early.
 */
const TIMETABLE_PACE = 0.85;

const key = (routeId: string, stopId: string) => `${routeId}|${stopId}`;

/** The run of a line that is at a platform at a given minute of the timetable. */
export function findRun(
  index: RunIndex,
  routeId: string,
  stopId: string,
  minute: number
): null | Run {
  for (const { at, paces, stopIds } of index.get(key(routeId, stopId)) ?? []) {
    for (const { offsets, starts } of paces) {
      if (starts.has(minute - offsets[at])) return { at, offsets, stopIds };
    }
  }
  return null;
}

/** Unpacks a day's timetable so that a run can be looked up by line, platform and minute. */
export function indexRuns(plan: TripPlanFile): RunIndex {
  const index: RunIndex = new Map();
  for (const [routeId, , stops, packedPaces] of plan.lines) {
    const stopIds = stops.map((i) => plan.stops[i]);
    const paces = packedPaces.map(([gaps, steps]): Pace => {
      const offsets = [0];
      for (const gap of gaps) offsets.push(offsets[offsets.length - 1] + gap);
      const starts = new Set<number>();
      let start = 0;
      for (const step of steps) starts.add((start += step));
      return { offsets, starts };
    });
    stopIds.forEach((stopId, at) => {
      const known = index.get(key(routeId, stopId));
      if (known) known.push({ at, paces, stopIds });
      else index.set(key(routeId, stopId), [{ at, paces, stopIds }]);
    });
  }
  return index;
}

/**
 * Seconds until the vehicle is at stop `at` of its run: the distance to its next
 * stop at its own speed, then the timetable's minutes at the pace vehicles really
 * keep. Null once it is past our stop.
 */
export function secondsAlongRun(
  vehicle: { lat: number; lon: number; speed?: number },
  stops: { lat: number; lon: number }[],
  offsets: number[],
  at: number
): null | number {
  const metres = (i: number) =>
    haversineMeters(vehicle.lat, vehicle.lon, stops[i].lat, stops[i].lon);
  const progress = computeVehicleStopProgress(vehicle.lat, vehicle.lon, stops);
  const next = stops.findIndex((_, i) => progress <= i || metres(i) <= NEAR_STOP_METRES);
  if (next < 0 || next > at) return null;
  const toNext = metres(next) / Math.max(vehicle.speed ?? FALLBACK_SPEED, 1);
  return toNext + (offsets[at] - offsets[next]) * 60 * TIMETABLE_PACE;
}
