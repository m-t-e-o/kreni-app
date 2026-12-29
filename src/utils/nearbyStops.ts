/**
 * Pure logic behind the nearby-stops card: which stations are around the user,
 * in what order, and how far away they are on foot.
 */

import type { Route, Stop } from './gtfs';

import { haversineMeters } from './format';
import { findNearestStops } from './gtfs';
import { isNightRoute } from './nightLines';
import { stopGroupKey } from './searchUtils';

export interface NearbyStopGroup {
  /** Straight-line metres to the closest platform. */
  distanceMeters: number;
  key: string;
  name: string;
  /** Every platform of the station, closest first. */
  platforms: Stop[];
}

export interface Position {
  lat: number;
  lon: number;
}

/** GPS jitter on a standing phone stays inside this; a rider walking on does not. */
const SETTLE_METERS = 25;

/** 4.8 km/h. */
const WALK_METERS_PER_MINUTE = 80;

/** Streets are longer than the straight line we measure. */
const WALK_DETOUR = 1.3;

/** 360 px less the card's margins (16), its padding (32) and the badges' indent (24). */
const BADGE_ROW_PX = 288;
const BADGE_GAP_PX = 4;
/** "+20" and the gap before it. */
const OVERFLOW_COUNT_PX = 28;

const collator = new Intl.Collator('hr', { numeric: true });

/**
 * How many of the lines' badges fit on one line of the card on a 360 px screen,
 * with room left for the "+N" when some do not. Estimated from the text rather
 * than measured, so the first paint is already right.
 */
export function badgesOnOneLine(routes: Route[]): number {
  let used = 0;
  let fitting = 0;
  for (const route of routes) {
    used += (used > 0 ? BADGE_GAP_PX : 0) + badgeWidthPx(route);
    if (used <= BADGE_ROW_PX - OVERFLOW_COUNT_PX) fitting += 1;
  }
  return used <= BADGE_ROW_PX ? routes.length : fitting;
}

/**
 * One entry per station, closest first. All its platforms stay in the entry:
 * the one across the street is the same stop in the other direction, and a
 * terminal with a dozen of them must not push every other stop off the list.
 */
export function groupNearbyStops(
  platformStops: Stop[],
  { lat, lon }: Position,
  { limit, radiusKm }: { limit: number; radiusKm: number }
): NearbyStopGroup[] {
  const groups = new Map<string, NearbyStopGroup>();
  for (const { distance, ...stop } of findNearestStops(
    platformStops,
    lat,
    lon,
    platformStops.length
  )) {
    const key = stopGroupKey(stop);
    const group = groups.get(key);
    if (group) {
      group.platforms.push(stop);
    } else if (distance <= radiusKm && groups.size < limit) {
      groups.set(key, {
        distanceMeters: distance * 1000,
        key,
        name: stop.name,
        platforms: [stop],
      });
    }
  }
  return [...groups.values()];
}

/** Lines serving any of the platforms, each once, 6 before 11. */
export function mergeRoutes(routeLists: Route[][]): Route[] {
  const byId = new Map(routeLists.flat().map((route) => [route.id, route]));
  return [...byId.values()].sort((a, b) => collator.compare(a.shortName, b.shortName));
}

/**
 * The position the list is ordered by. Holds still until the user has really
 * moved, so rows do not swap places under a finger every time the GPS twitches.
 */
export function settlePosition(settled: Position, latest: Position): Position {
  const moved = haversineMeters(settled.lat, settled.lon, latest.lat, latest.lon);
  return moved < SETTLE_METERS ? settled : latest;
}

/** Rough minutes on foot, rounded up: better early at the stop than late. */
export function walkMinutes(distanceMeters: number): number {
  return Math.max(1, Math.ceil((distanceMeters * WALK_DETOUR) / WALK_METERS_PER_MINUTE));
}

/** A `badge-xs`: 8 px either side of bold 10 px digits, and the moon on a night line. */
function badgeWidthPx(route: Route): number {
  return 16 + route.shortName.length * 6.5 + (isNightRoute(route) ? 22 : 0);
}
