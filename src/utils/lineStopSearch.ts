/**
 * The main search: lines and stations in one list. A neighbourhood or a known
 * place is not a row of its own here; its name leads to the stations it has.
 */

import type { PlacesIndex, Route } from './gtfs';

import {
  matchScore,
  type Searchable,
  searchKey,
  type TripPointIndex,
  type TripStop,
} from './tripPoints';

export type SearchRow =
  | {
      /** The other name the search matched, when the station's own does not explain it. */
      alias?: string;
      kind: 'stop';
      stop: TripStop;
    }
  | { kind: 'route'; route: Route };

interface LineStopIndex {
  routes: { key: string; nameKey: string; route: Route }[];
  stops: Searchable<TripStop>[];
}

/** A neighbourhood's name leads to this many of its busiest stations. */
const NEIGHBOURHOOD_STOPS = 3;

const collator = new Intl.Collator('hr', { numeric: true });

export function buildLineStopIndex(
  routes: Route[],
  points: TripPointIndex,
  places: PlacesIndex
): LineStopIndex {
  const byId = new Map<string, Searchable<TripStop>>();
  for (const { key, point } of points.stops) {
    // A station no line stops at has nothing to show.
    if (point.routes.length > 0) byId.set(point.stop.id, { aliases: [], key, point });
  }
  const name = (stopId: string | undefined, labels: string[]) => {
    const entry = stopId === undefined ? undefined : byId.get(stopId);
    if (!entry) return;
    for (const label of labels) {
      const key = searchKey(label);
      if (key !== entry.key) entry.aliases.push({ key, label });
    }
  };

  for (const place of places.places) {
    // The first of a place's stations is the one beside it.
    name(
      place.stops.find((id) => byId.has(id)),
      [place.name, ...place.aliases]
    );
  }
  for (const { aliases, home, name: hood } of places.neighbourhoods) {
    const busiest = home
      .filter((id) => byId.has(id))
      .sort((a, b) => byId.get(b)!.point.routes.length - byId.get(a)!.point.routes.length)
      .slice(0, NEIGHBOURHOOD_STOPS);
    for (const id of busiest) name(id, [hood, ...aliases]);
  }

  return {
    routes: routes.map((route) => ({
      key: searchKey(route.shortName),
      nameKey: searchKey(route.longName),
      route,
    })),
    stops: [...byId.values()],
  };
}

/**
 * A line's number counts for more than its name, and a station's own name for
 * more than a nickname. Typing digits asks for a line: stations answer only when
 * their name starts with the number, so "6" is not every house number with a 6.
 */
export function searchLinesAndStops(
  index: LineStopIndex,
  query: string,
  limit = 30
): { hasMore: boolean; rows: SearchRow[] } {
  const q = searchKey(query);
  if (!q) return { hasMore: false, rows: [] };
  const digits = /^\d+$/.test(q);

  const found: { name: string; order: number; row: SearchRow; score: number; weight: number }[] =
    [];
  for (const { key, nameKey, route } of index.routes) {
    const byNumber =
      key === q ? 0 : key.startsWith(q) ? 2 : q.length >= 2 && key.includes(q) ? 4 : Infinity;
    // A name can be found, but never ahead of a station called the same.
    const byName = digits ? Infinity : Math.max(3, matchScore(nameKey, q));
    const score = Math.min(byNumber, byName);
    if (score === Infinity) continue;
    found.push({
      name: route.shortName,
      order: digits ? 0 : 1,
      row: { kind: 'route', route },
      score,
      // Trams before buses, like everywhere else lines are listed.
      weight: -route.type,
    });
  }
  for (const { aliases, key, point } of index.stops) {
    let score = matchScore(key, q);
    let alias: string | undefined;
    for (const other of aliases) {
      const otherScore = matchScore(other.key, q) + 1;
      if (otherScore < score) {
        score = otherScore;
        alias = key.includes(other.key) ? undefined : other.label;
      }
    }
    if (score === Infinity || (digits && score > 2)) continue;
    found.push({
      name: point.stop.name,
      order: digits ? 1 : 0,
      row: { alias, kind: 'stop', stop: point },
      score,
      weight: point.routes.length,
    });
  }

  found.sort(
    (a, b) =>
      a.score - b.score ||
      a.order - b.order ||
      b.weight - a.weight ||
      collator.compare(a.name, b.name)
  );
  return { hasMore: found.length > limit, rows: found.slice(0, limit).map(({ row }) => row) };
}
