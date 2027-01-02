/**
 * Which way each platform of a station goes: every line that leaves from it,
 * beside the end of its run. A rider who knows only the line number finds the
 * platform, and so does one who knows only where they are going.
 */

import type { Route, Stop } from './gtfs';

import { isRouteTypeTram } from './gtfs';

/** A platform lines only end their run on: nothing to board there. */
export interface ArrivalPlatform {
  routes: Route[];
  stop: Stop;
}

export interface PlatformChoice {
  directions: PlatformDirection[];
  stop: Stop;
  tram: boolean;
}

export interface PlatformDirection {
  /**
   * Set for a line that comes back to this station: the end of its run says
   * nothing, the stop it calls at next does.
   */
  loopVia?: string;
  /** The end of the run. */
  place: string;
  routes: Route[];
}

/** One line's usual runs: direction → the platforms it calls at, in order. */
interface LineRuns {
  orderedStops?: Record<string, string[]>;
  route: Route;
}

interface PlatformChoices {
  arriving: ArrivalPlatform[];
  departing: PlatformChoice[];
  /**
   * Platforms no usual run of these lines calls at. Some are served by runs
   * off the usual way, so the caller looks those up one by one.
   */
  unlisted: Stop[];
}

const lineNumber = (route: Route) => Number.parseInt(route.shortName, 10) || Infinity;
const byLineNumber = (a: Route, b: Route) =>
  lineNumber(a) - lineNumber(b) || a.shortName.localeCompare(b.shortName);

export function platformChoices(
  platforms: Stop[],
  lines: LineRuns[],
  stopsById: Map<string, Stop>
): PlatformChoices {
  const arriving: ArrivalPlatform[] = [];
  const departing: PlatformChoice[] = [];
  const unlisted: Stop[] = [];

  for (const stop of platforms) {
    const directions: PlatformDirection[] = [];
    const ending: Route[] = [];
    for (const { orderedStops, route } of lines) {
      for (const run of Object.values(orderedStops ?? {})) {
        const at = run.indexOf(stop.id);
        if (at < 0) continue;
        if (at === run.length - 1) {
          if (!ending.includes(route)) ending.push(route);
          continue;
        }
        const place = stopsById.get(run[run.length - 1])?.name;
        if (!place) continue;
        const loopVia = place === stop.name ? stopsById.get(run[at + 1])?.name : undefined;
        const same = directions.find((d) => d.place === place && d.loopVia === loopVia);
        if (!same) directions.push({ loopVia, place, routes: [route] });
        else if (!same.routes.includes(route)) same.routes.push(route);
      }
    }

    if (directions.length > 0) {
      for (const direction of directions) direction.routes.sort(byLineNumber);
      directions.sort((a, b) => byLineNumber(a.routes[0], b.routes[0]));
      const tram = directions.some((d) => d.routes.some((r) => isRouteTypeTram(r.type)));
      departing.push({ directions, stop, tram });
    } else if (ending.length > 0) {
      arriving.push({ routes: ending.sort(byLineNumber), stop });
    } else {
      unlisted.push(stop);
    }
  }

  const lineCount = (choice: PlatformChoice) =>
    choice.directions.reduce((n, d) => n + d.routes.length, 0);
  // Trams first, the platform with most lines leading; buses by their first line.
  departing.sort(
    (a, b) =>
      Number(b.tram) - Number(a.tram) ||
      (a.tram
        ? lineCount(b) - lineCount(a)
        : byLineNumber(a.directions[0].routes[0], b.directions[0].routes[0])) ||
      a.stop.code.localeCompare(b.stop.code, undefined, { numeric: true })
  );
  arriving.sort((a, b) => byLineNumber(a.routes[0], b.routes[0]));
  return { arriving, departing, unlisted };
}
