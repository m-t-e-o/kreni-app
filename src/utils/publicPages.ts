/**
 * Addresses of the standalone station and line pages (`/stanica/<slug>`,
 * `/linija/<line>`). Those pages are static files on kreni.app, but the Android
 * app claims every kreni.app link, so the SPA has to understand them too.
 */

import type { Stop } from './gtfs';

/** Trailing parent-station id, used when two distant stations share a name. */
const STATION_ID_SUFFIX = /-(\d+)$/;

/**
 * The platform to open for a station page address, or null when no station
 * matches. The app shows departures per platform, never for a whole station.
 */
export function findStationPlatform(stops: Stop[], slug: string): null | Stop {
  const platforms = stops.filter((stop) => stop.locationType === 0);
  const wanted = stationSlug(slug);

  // The full slug goes first: some names end in a number ("Ulica Črnomerec 46").
  const byName = platforms.filter((stop) => stationSlug(stop.name) === wanted);
  if (byName.length > 0) return firstWithDepartures(byName);

  const stationId = STATION_ID_SUFFIX.exec(wanted)?.[1];
  if (!stationId) return null;
  const nameSlug = wanted.replace(STATION_ID_SUFFIX, '');
  const byId = platforms.filter(
    (stop) => stop.parentStation === stationId && stationSlug(stop.name) === nameSlug
  );
  return byId.length > 0 ? firstWithDepartures(byId) : null;
}

/** True for addresses that name something to show, which onboarding must not drop. */
export function isPublicPagePath(pathname: string): boolean {
  return /^\/(stanica|linija)\/./.test(pathname);
}

/** "Trg bana J. Jelačića" → "trg-bana-j-jelacica" */
export function stationSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Nothing departs from an end-of-line platform, so any other one is a better landing. */
function firstWithDepartures(platforms: Stop[]): Stop {
  return platforms.find((stop) => !stop.terminus) ?? platforms[0];
}
