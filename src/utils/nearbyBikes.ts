/**
 * Which Bajs stations belong to a place on the transit map, and how they are
 * named there. "Bikes" are always the ones that can be rented right now.
 */

import type { BajsStation } from '../hooks/useNextbikeData';
import type { Position } from './nearbyStops';

import { haversineMeters } from './format';
import { normalize } from './searchUtils';

/** Close enough to be offered as the way on from a stop. */
export const BIKES_NEAR_STOP_METERS = 300;

/** Close enough to count as being at the stop itself: marked in a line's stop list. */
export const BIKES_AT_STOP_METERS = 100;

/** Where to look for bikes when the station the user opened has none. */
export const BIKES_ALTERNATIVE_METERS = 1000;

/** Nextbike `bike_types` key of the bikes with a child seat. */
const CHILD_SEAT_TYPE = '409';

/** Said in lower case inside a name. */
const SMALL_WORDS = new Set(['i', 'kod', 'na', 'od', 'pri', 'u', 'za']);
const KEPT_WORDS = new Set(['II', 'III', 'IV', 'VMD']);

/** What is needed to name a station, open it and star it. */
export type BikePlace = Pick<BajsStation, 'lat' | 'lng' | 'name' | 'uid'>;

export interface NearbyBikes {
  /** Straight-line metres. */
  distanceMeters: number;
  station: BajsStation;
}

/** Rents out only cargo bikes; the feed says so nowhere but in the name. */
const CARGO_ONLY = /samo za cargo/i;

const collator = new Intl.Collator('hr', { numeric: true });

/** The feed shouts ("TRG EUGENA KVATERNIKA"); lower-case parts are left as written. */
export function bikeStationName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word, index) => {
      if (KEPT_WORDS.has(word) || word !== word.toUpperCase()) return word;
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.replace(/(^|[^\p{L}])(\p{L})/gu, (_, before: string, letter: string) => {
        return before + letter.toUpperCase();
      });
    })
    .join(' ');
}

export function childSeatBikes(station: BajsStation): number {
  return station.bike_types?.[CHILD_SEAT_TYPE] ?? 0;
}

/** A station that is on the street and working. */
export function isBikeStationInService(station: BajsStation): boolean {
  return !station.maintenance && station.lat !== 0 && station.lng !== 0;
}

/** Stations with a bike to rent within `radiusMeters`, closest first. Empty ones are passed over. */
export function nearestBikes(
  stations: BajsStation[],
  { lat, lon }: Position,
  { limit, radiusMeters }: { limit: number; radiusMeters: number }
): NearbyBikes[] {
  const near: NearbyBikes[] = [];
  for (const station of stations) {
    if (station.bikes_available_to_rent <= 0 || CARGO_ONLY.test(station.name)) continue;
    const distanceMeters = haversineMeters(lat, lon, station.lat, station.lng);
    if (distanceMeters <= radiusMeters) near.push({ distanceMeters, station });
  }
  return near.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
}

/** Stations whose name has every word of the query, starred ones first, then by name. */
export function searchBikeStations(
  stations: BajsStation[],
  query: string,
  isFavourite: (uid: number) => boolean
): BajsStation[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return stations
    .filter((s) => {
      const name = normalize(s.name);
      return words.every((word) => name.includes(word));
    })
    .sort(
      (a, b) =>
        Number(isFavourite(b.uid)) - Number(isFavourite(a.uid)) || collator.compare(a.name, b.name)
    );
}
