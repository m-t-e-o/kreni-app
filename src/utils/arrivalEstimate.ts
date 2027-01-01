/**
 * When a vehicle reaches a stop further along its run.
 *
 * The distance to a stop several stops away, as the crow flies, is shorter than
 * the way there and ignores every stop in between, so dividing it by the speed
 * makes vehicles look too close. Here the distance only counts up to the
 * vehicle's next stop; from there on the timetable says how long the run takes.
 *
 * The position is the only thing the feed says that is taken as true. From the
 * timetable only the order of the stops and the minutes between them are used,
 * never the time of day, and only while the position agrees with them: a vehicle
 * off the line of its run, or past our stop, gets no estimate here and the caller
 * falls back on the straight distance. The one time of day that counts is the
 * start of the run, for a vehicle that still stands at its first stop.
 *
 * Measured on the afternoon of Friday 1 January 2027, a holiday, against where
 * the vehicles really were: for a vehicle 5 to 12 minutes away the median error
 * was about 60 s for trams and 70 s for buses, where the straight distance was
 * off by about 160 s for both. A quarter of all readings were vehicles waiting
 * at their first stop; counting on the timetabled start cut their median error
 * from about 5 minutes (trams) and 7 minutes (buses) to under 2.
 *
 * The board uses this for trams only. Five months of delays show trams at
 * 0.92 to 0.95 of the timetable in every part of a working day, so one pace fits
 * them. Buses take about 1.1 of it by day and 1.2 in the afternoon peak, which
 * this pace would show minutes too early, and no working day has been measured.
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
/** No run averages more than this between stops, in m/s, whatever its timetable says. */
const FASTEST_RUN = 20;
/** Within this distance of a stop the vehicle is at it, not past it. */
const NEAR_STOP_METRES = 75;
/**
 * Further than this from the straight lines between its stops, the vehicle is not
 * on the run the timetable describes: a detour, or a trip id that is not its own.
 * Streets bend, so a vehicle on its run can be a few hundred metres off them.
 */
const OFF_LINE_METRES = 500;
/** No run averages less than this between stops, in m/s, whatever its timetable says. */
const SLOWEST_RUN = 2;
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
 * keep. A vehicle still at its first stop is not expected to leave before the run
 * starts, in `startsInSeconds`. Null once it is past our stop or off the line.
 */
export function secondsAlongRun(
  vehicle: { lat: number; lon: number; speed?: number },
  stops: { lat: number; lon: number }[],
  offsets: number[],
  at: number,
  startsInSeconds = 0
): null | number {
  const metres = (i: number) =>
    haversineMeters(vehicle.lat, vehicle.lon, stops[i].lat, stops[i].lon);
  const progress = computeVehicleStopProgress(vehicle.lat, vehicle.lon, stops);
  const next = stops.findIndex((_, i) => progress <= i || metres(i) <= NEAR_STOP_METRES);
  if (next < 0 || next > at) return null;
  if (metresOffLine(vehicle, stops) > OFF_LINE_METRES) return null;

  let way = 0;
  for (let i = next; i < at; i++) {
    way += haversineMeters(stops[i].lat, stops[i].lon, stops[i + 1].lat, stops[i + 1].lon);
  }
  const ride = (minutes: number) => minutes * 60 * TIMETABLE_PACE;
  const fromNext = Math.min(
    Math.max(ride(offsets[at] - offsets[next]), way / FASTEST_RUN),
    way / SLOWEST_RUN
  );
  const seconds = metres(next) / Math.max(vehicle.speed ?? FALLBACK_SPEED, 1) + fromNext;
  return next === 0 ? Math.max(seconds, startsInSeconds + ride(offsets[at])) : seconds;
}

/**
 * The minutes to show for an estimate, never less than 1. An estimate along the
 * run is rounded to the nearest minute. The straight distance makes vehicles look
 * too close and is rounded up, as it always was. Rounded up, the estimate along
 * the run showed a tram 1 to 5 minutes away a minute or more later than it came
 * in 34% of readings; to the nearest minute that is 18%.
 */
export function shownMinutes(seconds: number, alongRun: boolean): number {
  return Math.max(1, alongRun ? Math.round(seconds / 60) : Math.ceil(seconds / 60));
}

/** How far the vehicle is from the straight lines that join the stops of its run. */
function metresOffLine(
  vehicle: { lat: number; lon: number },
  stops: { lat: number; lon: number }[]
): number {
  const perDegree = 111_320;
  const east = Math.cos((vehicle.lat * Math.PI) / 180) * perDegree;
  const x = (stop: { lon: number }) => (stop.lon - vehicle.lon) * east;
  const y = (stop: { lat: number }) => (stop.lat - vehicle.lat) * perDegree;
  let nearest = Math.hypot(x(stops[0]), y(stops[0]));
  for (let i = 0; i < stops.length - 1; i++) {
    const dx = x(stops[i + 1]) - x(stops[i]);
    const dy = y(stops[i + 1]) - y(stops[i]);
    const length = dx * dx + dy * dy;
    const along = length
      ? Math.max(0, Math.min(1, -(x(stops[i]) * dx + y(stops[i]) * dy) / length))
      : 0;
    nearest = Math.min(nearest, Math.hypot(x(stops[i]) + along * dx, y(stops[i]) + along * dy));
  }
  return nearest;
}
