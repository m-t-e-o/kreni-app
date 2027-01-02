/**
 * The names a trip can be searched by: stops, neighbourhoods, known places and
 * the user's location, each with the stops the planner may use for it.
 */

import type { Position } from './nearbyStops';

import { haversineMeters } from './format';
import { type PlacesIndex, type Route, type RouteParentStopsIndex, type Stop } from './gtfs';
import { normalize } from './searchUtils';

/** Everything a search can find; the user's location has no name to search by. */
export type NamedTripPoint = Exclude<TripPoint, { kind: 'location' }>;

export interface Searchable<T> {
  aliases: { key: string; label: string }[];
  key: string;
  point: T;
}

/** A name that covers several stops. */
export type TripArea =
  | { district: string; homeCount: number; kind: 'neighbourhood'; name: string; stopIds: string[] }
  | { kind: 'location'; near: Position; stopIds: string[] }
  | { kind: 'place'; name: string; near: Position; stopIds: string[] };

export interface TripDistrict {
  kind: 'district';
  name: string;
  neighbourhoods: Extract<TripArea, { kind: 'neighbourhood' }>[];
}

export type TripPoint = TripArea | TripDistrict | TripStop;

export interface TripPointIndex {
  areas: Searchable<NamedArea>[];
  districts: Searchable<TripDistrict>[];
  stops: Searchable<TripStop>[];
}

export interface TripPointMatch {
  /** The other name the search matched, when the shown one does not explain it. */
  alias?: string;
  point: NamedTripPoint;
}

export interface TripStop {
  /** Neighbourhood it stands in; tells apart stops that share a name. */
  area?: Extract<TripArea, { kind: 'neighbourhood' }>;
  kind: 'stop';
  routes: Route[];
  stop: Stop;
}

type NamedArea = Exclude<TripArea, { kind: 'location' }>;

/** "Moja lokacija" offers the stops this far around, or the nearest ones beyond. */
const LOCATION_RADIUS_METERS = 700;
const LOCATION_FALLBACK_STOPS = 5;
const LOCATION_MAX_STOPS = 12;

const collator = new Intl.Collator('hr', { numeric: true });

/** Lower case, no diacritics or punctuation, single spaces. */
export const searchKey = (text: string) =>
  normalize(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function buildTripPointIndex(
  parentStops: Stop[],
  lines: RouteParentStopsIndex,
  routesById: Map<string, Route>,
  places: PlacesIndex
): TripPointIndex {
  const routesByStop = new Map<string, Map<string, Route>>();
  for (const [routeId, ways] of Object.entries(lines)) {
    const route = routesById.get(routeId);
    if (!route) continue;
    for (const stopId of Object.values(ways).flat()) {
      const routes = routesByStop.get(stopId) ?? new Map<string, Route>();
      routes.set(routeId, route);
      routesByStop.set(stopId, routes);
    }
  }

  const known = new Set(parentStops.map((s) => s.id));
  const searchable = <T>(point: T, name: string, aliases: string[]): Searchable<T> => ({
    aliases: aliases.map((label) => ({ key: searchKey(label), label })),
    key: searchKey(name),
    point,
  });

  const areaOf = new Map<string, TripStop['area']>();
  const districts = places.districts.map(({ aliases, name }) =>
    searchable<TripDistrict>({ kind: 'district', name, neighbourhoods: [] }, name, aliases)
  );
  const areas: Searchable<NamedArea>[] = [];
  for (const { aliases, district, edge, home, name } of places.neighbourhoods) {
    const stopIds = [...home, ...edge].filter((id) => known.has(id));
    if (!stopIds.length) continue;
    const point = {
      district: districts[district].point.name,
      /** The first stops are its own, the rest just over the border. */
      homeCount: home.filter((id) => known.has(id)).length,
      kind: 'neighbourhood' as const,
      name,
      stopIds,
    };
    for (const id of home) areaOf.set(id, point);
    districts[district].point.neighbourhoods.push(point);
    areas.push(searchable<NamedArea>(point, name, aliases));
  }

  const stopNames = new Map(parentStops.map((s) => [s.id, searchKey(s.name)]));
  for (const { aliases, lat, lon, name, stops } of places.places) {
    const stopIds = stops.filter((id) => known.has(id));
    // A place whose stop has the same name would only be a second row for it.
    if (!stopIds.length || stopIds.some((id) => stopNames.get(id) === searchKey(name))) continue;
    areas.push(
      searchable<NamedArea>({ kind: 'place', name, near: { lat, lon }, stopIds }, name, aliases)
    );
  }

  return {
    areas,
    districts: districts.filter((d) => d.point.neighbourhoods.length > 0),
    stops: parentStops.map((stop) =>
      searchable<TripStop>(
        {
          area: areaOf.get(stop.id),
          kind: 'stop',
          routes: [...(routesByStop.get(stop.id)?.values() ?? [])].sort(
            (a, b) => a.type - b.type || collator.compare(a.shortName, b.shortName)
          ),
          stop,
        },
        stop.name,
        []
      )
    ),
  };
}

/** The stops around the user as an area of their own; null where ZET has none near. */
export function locationArea(position: Position, index: TripPointIndex): null | TripArea {
  const byDistance = index.stops
    .filter(({ point }) => point.routes.length > 0)
    .map(({ point }) => ({
      distance: haversineMeters(position.lat, position.lon, point.stop.lat, point.stop.lon),
      id: point.stop.id,
    }))
    .sort((a, b) => a.distance - b.distance);
  const near = byDistance.filter((s) => s.distance <= LOCATION_RADIUS_METERS);
  const stopIds = (
    near.length
      ? near.slice(0, LOCATION_MAX_STOPS)
      : byDistance.filter((s) => s.distance <= 5_000).slice(0, LOCATION_FALLBACK_STOPS)
  ).map((s) => s.id);
  return stopIds.length ? { kind: 'location', near: position, stopIds } : null;
}

/** Lower is better; Infinity is no match. */
export function matchScore(key: string, q: string): number {
  if (key === q) return 0;
  if (key.startsWith(`${q} `)) return 1;
  if (key.startsWith(q)) return 2;
  const words = key.split(' ');
  // "trg jelac" finds "Trg bana J. Jelačića".
  if (q.split(' ').every((part) => words.some((word) => word.startsWith(part)))) return 3;
  return q.length >= 3 && key.includes(q) ? 4 : Infinity;
}

/**
 * Search over every kind of name at once. An exact name comes first, then names
 * that start with the text, then ones that contain it; busier stops before
 * quieter ones, so "trg" finds Trg bana J. Jelačića and not Britanski trg first.
 */
export function searchTripPoints(
  index: TripPointIndex,
  query: string,
  limit = 20
): { hasMore: boolean; matches: TripPointMatch[] } {
  const q = searchKey(query);
  if (!q) return { hasMore: false, matches: [] };

  const found: (TripPointMatch & { order: number; score: number; weight: number })[] = [];
  const collect = <T extends NamedTripPoint>(
    items: Searchable<T>[],
    order: number,
    weightOf: (point: T) => number
  ) => {
    for (const { aliases, key, point } of items) {
      let score = matchScore(key, q);
      let alias: string | undefined;
      for (const other of aliases) {
        // At the same score the name itself wins: it needs no explaining.
        const otherScore = matchScore(other.key, q);
        if (otherScore < score) {
          score = otherScore;
          alias = other.label;
        }
      }
      if (score < Infinity) found.push({ alias, order, point, score, weight: weightOf(point) });
    }
  };
  collect(index.areas, 0, (p) => p.stopIds.length);
  collect(index.stops, 1, (p) => p.routes.length);
  collect(index.districts, 2, () => 0);

  found.sort(
    (a, b) =>
      a.score - b.score ||
      a.order - b.order ||
      b.weight - a.weight ||
      collator.compare(tripPointName(a.point), tripPointName(b.point))
  );
  return {
    hasMore: found.length > limit,
    matches: found.slice(0, limit).map(({ alias, point }) => ({ alias, point })),
  };
}

/**
 * The points in a list whose name does not say which one is meant: a stop that
 * shares it with another stop, or an area that shares it with anything else.
 */
export function sharedNames(points: NamedTripPoint[]): Set<NamedTripPoint> {
  const nameKey = (point: NamedTripPoint) => searchKey(tripPointName(point));
  return new Set(
    points.filter((point) =>
      points.some(
        (other) =>
          other !== point &&
          (point.kind !== 'stop' || other.kind === 'stop') &&
          nameKey(other) === nameKey(point)
      )
    )
  );
}

export function tripPointName(point: NamedTripPoint): string {
  return point.kind === 'stop' ? point.stop.name : point.name;
}
