/**
 * The part of a trip's route that still lies ahead of its vehicle.
 *
 * Everything is measured as metres travelled along the trip's path. A position
 * alone does not say where on the path a vehicle is — a loop line runs through
 * the same place twice, and many streets are driven out and back — so each stop
 * is placed on the path first, in trip order, and the next stop then tells
 * which pass the vehicle is on.
 */

export interface TripPath {
  /** Metres from the start of the path to each of `points`. */
  distances: number[];
  /** [lat, lon] in the direction of travel. */
  points: LatLonTuple[];
  /** Metres from the start of the path to each stop of the trip; never decreases. */
  stopDistances: number[];
}

interface LatLon {
  lat: number;
  lon: number;
}

type LatLonTuple = [number, number];

interface PathPosition {
  /** Metres from the start of the path. */
  distance: number;
  /** Metres between the position and the path itself. */
  offset: number;
}

const METERS_PER_DEGREE = (Math.PI / 180) * 6_371_000;

/** A shape that misses one of the trip's stops by more than this is not that trip's shape. */
const MAX_STOP_OFFSET_METERS = 150;

/**
 * What a metre outside the expected stretch weighs against a metre away from
 * the path. Low enough that a vehicle a little past its "next" stop is still
 * found where it is, high enough that the same street driven later is not.
 */
const OUTSIDE_STRETCH_WEIGHT = 0.25;

/**
 * The path a trip drives: its shape, or straight lines between its stops when
 * there is no shape (or not one that passes them all).
 */
export function buildTripPath(
  shape: readonly LatLonTuple[] | undefined,
  stops: readonly LatLon[]
): null | TripPath {
  if (stops.length < 2) return null;
  if (shape && shape.length > 1) {
    const points = [...shape];
    const distances = measure(points);
    const stopDistances = placeStops(points, distances, stops);
    if (stopDistances) return { distances, points, stopDistances };
  }
  const points = stops.map(({ lat, lon }): LatLonTuple => [lat, lon]);
  const distances = measure(points);
  return { distances, points, stopDistances: distances };
}

/**
 * Where on the path a position is, given the stretch (metres from–to) it is
 * expected on.
 */
export function locateOnPath(
  path: TripPath,
  { lat, lon }: LatLon,
  [from, to]: readonly [number, number]
): PathPosition {
  let best: PathPosition = { distance: 0, offset: Infinity };
  let bestScore = Infinity;
  for (let i = 0; i < path.points.length - 1; i++) {
    const { offset, t } = project(lat, lon, path.points[i], path.points[i + 1]);
    const distance = path.distances[i] + t * (path.distances[i + 1] - path.distances[i]);
    const outside = Math.max(0, from - distance, distance - to);
    const score = offset + outside * OUTSIDE_STRETCH_WEIGHT;
    if (score < bestScore) {
      bestScore = score;
      best = { distance, offset };
    }
  }
  return best;
}

/** The path from `distance` to the trip's last stop; empty once that is behind. */
export function sliceAhead(path: TripPath, distance: number): LatLonTuple[] {
  const from = Math.max(0, distance);
  const end = path.stopDistances[path.stopDistances.length - 1];
  if (from >= end) return [];
  const between = path.points.filter((_, i) => path.distances[i] > from && path.distances[i] < end);
  return [pointAt(path, from), ...between, pointAt(path, end)];
}

/** The stretch leading to a stop: from the stop before it, or the start of the path. */
export function stretchTo(path: TripPath, stopIndex: number): [number, number] {
  return [stopIndex > 0 ? path.stopDistances[stopIndex - 1] : 0, path.stopDistances[stopIndex]];
}

function measure(points: readonly LatLonTuple[]): number[] {
  let total = 0;
  return points.map((point, i) => {
    if (i > 0) total += project(point[0], point[1], points[i - 1], points[i - 1]).offset;
    return total;
  });
}

/**
 * Finds each stop on the path so that they come in trip order and lie as close
 * to it as possible overall. Taking the nearest point per stop would put the
 * end of a loop line at its beginning.
 */
function placeStops(
  points: readonly LatLonTuple[],
  distances: readonly number[],
  stops: readonly LatLon[]
): null | number[] {
  const segments = points.length - 1;
  /** Per stop and segment: where the stop projects, and which segment the stop before it is on. */
  const placed: Array<Array<{ distance: number; previous: number }>> = [];
  let costs: number[] = new Array<number>(segments).fill(0);

  for (const [stopIndex, stop] of stops.entries()) {
    const row: Array<{ distance: number; previous: number }> = [];
    const rowCosts: number[] = [];
    let cheapestBefore = -1;
    for (let s = 0; s < segments; s++) {
      const { offset, t } = project(stop.lat, stop.lon, points[s], points[s + 1]);
      const distance = distances[s] + t * (distances[s + 1] - distances[s]);
      let previous = cheapestBefore;
      if (
        stopIndex > 0 &&
        placed[stopIndex - 1][s].distance <= distance &&
        (previous === -1 || costs[s] < costs[previous])
      ) {
        previous = s;
      }
      const reachable = stopIndex === 0 || previous !== -1;
      const before = stopIndex === 0 ? 0 : costs[previous];
      rowCosts.push(
        reachable && offset <= MAX_STOP_OFFSET_METERS ? before + offset * offset : Infinity
      );
      row.push({ distance, previous });
      if (cheapestBefore === -1 || costs[s] < costs[cheapestBefore]) cheapestBefore = s;
    }
    placed.push(row);
    costs = rowCosts;
  }

  let segment = costs.indexOf(Math.min(...costs));
  if (costs[segment] === Infinity) return null;
  const result: number[] = [];
  for (let stopIndex = stops.length - 1; stopIndex >= 0; stopIndex--) {
    const { distance, previous } = placed[stopIndex][segment];
    result.unshift(distance);
    segment = previous;
  }
  return result;
}

function pointAt(path: TripPath, distance: number): LatLonTuple {
  const { distances, points } = path;
  const next = distances.findIndex((d) => d >= distance);
  if (next === -1) return points[points.length - 1];
  if (next === 0) return points[0];
  const t = (distance - distances[next - 1]) / (distances[next] - distances[next - 1]);
  const [lat1, lon1] = points[next - 1];
  const [lat2, lon2] = points[next];
  return [lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t];
}

/** Closest point of segment a→b: how far along it (0–1), and how many metres away. */
function project(
  lat: number,
  lon: number,
  a: LatLonTuple,
  b: LatLonTuple
): { offset: number; t: number } {
  // Flat around the position: at city scale the error is far below GPS scatter.
  const lonScale = METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const ax = (a[1] - lon) * lonScale;
  const ay = (a[0] - lat) * METERS_PER_DEGREE;
  const dx = (b[1] - a[1]) * lonScale;
  const dy = (b[0] - a[0]) * METERS_PER_DEGREE;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSq)) : 0;
  return { offset: Math.hypot(ax + t * dx, ay + t * dy), t };
}
