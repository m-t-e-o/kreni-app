/**
 * Turns the favourite ids saved in settings into the rows the favourites modal
 * lists.
 */

import type { MapPlaceFavourite } from '../types/mapPlaceFavourite';
import type { Route, Stop } from './gtfs';
import type { BikePlace } from './nearbyBikes';

export interface Favourites {
  bikes: BikePlace[];
  /** Everything that resolved, across all kinds. */
  count: number;
  routes: Route[];
  stops: Stop[];
}

/** Croatian order (č, ć, š, ž in place), and line 6 before line 11. */
const collator = new Intl.Collator('hr', { numeric: true });

/**
 * Saved ids carry no mode or feed version, so an id that the loaded dataset does
 * not know — a train line while on trams and buses, or a stop a new timetable
 * dropped — is left out rather than shown as a blank row.
 */
export function resolveFavourites(
  favouriteRouteIds: string[],
  favouriteStopIds: string[],
  routesById: Map<string, Route>,
  stopsById: Map<string, Stop>,
  cyclingPlaces: MapPlaceFavourite[] = []
): Favourites {
  const routes = favouriteRouteIds
    .map((id) => routesById.get(id))
    .filter((route) => route !== undefined)
    .sort((a, b) => collator.compare(a.shortName, b.shortName));
  // Platforms of one stop share its name; the code keeps them in a fixed order.
  const stops = favouriteStopIds
    .map((id) => stopsById.get(id))
    .filter((stop) => stop !== undefined)
    .sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.code, b.code));

  const bikes = cyclingPlaces
    .filter((place) => place.layerId === 'nextbikeStations' && Number(place.sourceId) > 0)
    .map(({ lat, lng, sourceId, title }) => ({ lat, lng, name: title, uid: Number(sourceId) }))
    .sort((a, b) => collator.compare(a.name, b.name));

  return { bikes, count: routes.length + stops.length + bikes.length, routes, stops };
}
