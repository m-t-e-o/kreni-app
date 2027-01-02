/**
 * Pure helper functions for the SearchModal and its sub-components.
 */

import { Bus, TrainFront } from 'lucide-react';

import type { Route, Stop } from './gtfs';

import { routeTypeColor } from './routeStyle';

/** A line or a station offered before anything is typed. */
export type SearchShortcut = { data: Route; type: 'route' } | { data: Stop; type: 'stop' };

interface RecentItem {
  id: string;
  timestamp: number;
}

/** Returns the icon component and colour for a given platform stop route type. */
export function getStopTypeIcons(routeType?: number): { color: string; Icon: typeof TrainFront } {
  return { color: routeTypeColor(routeType ?? 0), Icon: routeType === 3 ? Bus : TrainFront };
}

/** Lowercase + strip diacritics so "crnomerec" matches "Črnomerec" and "zaprude" "Zapruđe". */
export function normalize(str: string): string {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/đ/g, 'd');
}

/**
 * What the empty search screen offers: saved lines and stations first, then the
 * ones opened last, each once. A station counts once whichever of its platforms
 * was saved or opened.
 */
export function savedAndRecent(
  saved: { routeIds: string[]; stopIds: string[] },
  recent: { routes: RecentItem[]; stops: RecentItem[] },
  routesById: Map<string, Route>,
  stopsById: Map<string, Stop>,
  limit = 6
): SearchShortcut[] {
  const newestFirst = [
    ...recent.routes.map((item) => ({ ...item, type: 'route' as const })),
    ...recent.stops.map((item) => ({ ...item, type: 'stop' as const })),
  ].sort((a, b) => b.timestamp - a.timestamp);

  const shortcuts: SearchShortcut[] = [];
  const taken = new Set<string>();
  for (const { id, type } of [
    ...saved.routeIds.map((routeId) => ({ id: routeId, type: 'route' as const })),
    ...saved.stopIds.map((stopId) => ({ id: stopId, type: 'stop' as const })),
    ...newestFirst,
  ]) {
    const shortcut: SearchShortcut | undefined =
      type === 'route'
        ? withData('route', routesById.get(id))
        : withData('stop', stopsById.get(id));
    if (!shortcut) continue;
    const key =
      shortcut.type === 'route'
        ? `route:${shortcut.data.id}`
        : `stop:${shortcut.data.parentStation ?? shortcut.data.id}`;
    if (taken.has(key)) continue;
    taken.add(key);
    shortcuts.push(shortcut);
    if (shortcuts.length === limit) break;
  }
  return shortcuts;
}

/** Platforms sharing this key are one station: same parent, or same name when GTFS gives none. */
export function stopGroupKey(stop: Stop): string {
  return stop.parentStation ? `parent:${stop.parentStation}` : `name:${stop.name.toLowerCase()}`;
}

function withData(type: 'route', data: Route | undefined): SearchShortcut | undefined;
function withData(type: 'stop', data: Stop | undefined): SearchShortcut | undefined;
function withData(type: 'route' | 'stop', data: Route | Stop | undefined) {
  return data ? ({ data, type } as SearchShortcut) : undefined;
}
