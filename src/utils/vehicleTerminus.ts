/**
 * Where a vehicle is relative to the two ends of its own trip.
 *
 * ZET's feed carries no "stopped at" signal (every vehicle reports
 * IN_TRANSIT_TO with an empty stop id), so this is worked out from the three
 * things that can be trusted: the GPS position, the trip's timetable, and how
 * long the position has stayed put. A phase is only returned when those agree;
 * anything ambiguous is `null` and the caller shows the ordinary next-stop view.
 *
 * The ends are stations, not points. A terminal such as Črnomerec or Dubrava is
 * a dozen platforms spread over a few hundred metres, one per line, with shared
 * set-down platforms and turning loops between them. A vehicle laying over
 * there is usually nowhere near its own platform, and an arriving one drives
 * past another line's platform on its way in — so "in the terminal" is measured
 * against every platform of the station, and "at its stop" against its own.
 */

import { haversineMeters } from './format';

export interface TerminusInput<S extends TerminusStop = TerminusStop> {
  /** Scheduled end of the trip, seconds from now (negative once it has passed). */
  endInSeconds: number;
  lat: number;
  lon: number;
  /**
   * Every platform of the station a stop belongs to, the stop itself included.
   * A stop with no station is its own single platform.
   */
  platformsOf: (stop: S) => readonly TerminusStop[];
  /** Position along the trip in stop units — `computeVehicleStopProgress`. */
  progress: number;
  /** Scheduled start of the trip, seconds from now (negative once it has passed). */
  startInSeconds: number;
  /** Seconds the position has not moved. */
  stationarySeconds?: number;
  /** The trip's stops in order. */
  stops: readonly S[];
}

/**
 * - `boarding` — standing at its own first stop, yet to leave.
 * - `layover` — in the first stop's terminal (or held just short of it), yet to
 *   pull up to its own stop.
 * - `departed` — has left, and is on the stretch to the second stop.
 * - `finalApproach` — the last stop of the trip is the next one.
 * - `arrived` — at the last stop, or past it inside that terminal.
 * - `ended` — past the last stop and out of the terminal: off to the depot.
 */
export type TerminusPhase =
  'arrived' | 'boarding' | 'departed' | 'ended' | 'finalApproach' | 'layover';

export interface TerminusStop {
  lat: number;
  lon: number;
}

/** Within this of a platform the vehicle is at it; allows for GPS scatter and vehicle length. */
const PLATFORM_METERS = 30;

/**
 * Within this of any platform the vehicle is inside the station. Measured on
 * live vehicles: turning loops put a waiting tram up to ~80 m from the nearest
 * platform of its terminal.
 */
const STATION_REACH_METERS = 90;

/** A vehicle held this close behind its first stop is waiting for it, station or not. */
const HELD_SHORT_METERS = 300;

/** Standing this long, before its departure time, is waiting rather than a red light. */
const HELD_SHORT_STATIONARY_SECONDS = 60;

/** A position this fresh is a vehicle on the move. */
const MOVING_WITHIN_SECONDS = 45;

/** Nobody leaves much before time: an "early departure" beyond this is a vehicle repositioning. */
const EARLY_DEPARTURE_SECONDS = 60;

/**
 * Past this the timetable no longer explains a vehicle at its origin: it is
 * parked on an old trip, not about to run this one.
 */
const OVERDUE_LIMIT_SECONDS = 10 * 60;

/** The first stretch takes minutes; "departed" this long after time is a stale trip. */
const DEPARTED_LIMIT_SECONDS = 30 * 60;

/** Projection is clamped to the trip, so "at the very start/end" needs a little slack. */
const AT_START = 0.02;
const AT_END = 0.005;

export function vehicleTerminusPhase<S extends TerminusStop>(
  input: TerminusInput<S>
): null | TerminusPhase {
  const {
    endInSeconds,
    lat,
    lon,
    platformsOf,
    progress,
    startInSeconds,
    stationarySeconds = 0,
    stops,
  } = input;
  if (stops.length < 2) return null;

  const lastIndex = stops.length - 1;
  const first = stops[0];
  const last = stops[lastIndex];
  const distanceTo = (point: TerminusStop) => haversineMeters(lat, lon, point.lat, point.lon);
  const stationDistance = (stop: S) =>
    Math.min(distanceTo(stop), ...platformsOf(stop).map(distanceTo));

  const fromFirst = distanceTo(first);
  const fromLast = distanceTo(last);
  const inOriginStation = stationDistance(first) <= STATION_REACH_METERS;
  const moving = stationarySeconds <= MOVING_WITHIN_SECONDS;
  const notYetStarted = progress <= AT_START;
  const pastEnd = progress >= lastIndex - AT_END;

  const origin = ((): null | TerminusPhase => {
    if (progress >= 1) return null;

    const underWay =
      !notYetStarted &&
      fromFirst > PLATFORM_METERS &&
      startInSeconds <= EARLY_DEPARTURE_SECONDS &&
      startInSeconds >= -DEPARTED_LIMIT_SECONDS &&
      (moving || !inOriginStation);
    if (underWay) return 'departed';

    if (startInSeconds < -OVERDUE_LIMIT_SECONDS) return null;
    const heldShort =
      fromFirst <= HELD_SHORT_METERS &&
      (notYetStarted ||
        (startInSeconds > 0 &&
          progress < 0.5 &&
          stationarySeconds >= HELD_SHORT_STATIONARY_SECONDS));
    if (!inOriginStation && !heldShort) return null;
    return fromFirst <= PLATFORM_METERS ? 'boarding' : 'layover';
  })();

  const end = ((): null | TerminusPhase => {
    // A trip cannot be finishing before it was due to begin. The feed does pair
    // vehicles with trips that start later from the far end of the line.
    if (startInSeconds > 0) return null;
    if (fromLast <= PLATFORM_METERS) {
      // On a loop line the last stop is also where the trip starts, so being
      // beside it only means "arrived" on the final stretch or once the trip
      // is mostly over by the clock.
      return progress > lastIndex - 1 || startInSeconds + endInSeconds <= 0 ? 'arrived' : null;
    }
    if (pastEnd) {
      if (stationDistance(last) <= STATION_REACH_METERS) return 'arrived';
      // Beyond the last stop and out of the station: only "ended" once the
      // timetable agrees — the projection clamps for any vehicle off the far end.
      return endInSeconds <= EARLY_DEPARTURE_SECONDS ? 'ended' : null;
    }
    if (progress <= lastIndex - 1) return null;
    // Standing on the last stretch long after the trip was due to finish is a
    // vehicle parked beside the line, not one about to pull in.
    return moving || endInSeconds >= -OVERDUE_LIMIT_SECONDS ? 'finalApproach' : null;
  })();

  if (origin && end) {
    // Both ends match on a loop line (first and last stop in one station) or a
    // two-stop trip. The clock settles it: before the trip's midpoint it is
    // still the start that is in play.
    return startInSeconds + endInSeconds > 0 ? origin : end;
  }
  return origin ?? end;
}
