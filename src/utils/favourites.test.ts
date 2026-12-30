import { describe, expect, it } from 'vitest';

import type { MapPlaceFavourite } from '../types/mapPlaceFavourite';
import type { Route, Stop } from './gtfs';

import { resolveFavourites } from './favourites';

const route = (id: string, type = 0): Route => ({
  id,
  longName: `Line ${id}`,
  shortName: id,
  type,
});
const stop = (id: string, name: string, code = '1'): Stop => ({
  code,
  id,
  lat: 45.8,
  locationType: 0,
  lon: 15.9,
  name,
  parentStation: null,
});
const byId = <T extends { id: string }>(items: T[]) =>
  new Map(items.map((item) => [item.id, item]));

const routesById = byId([route('6'), route('11'), route('109', 3)]);
const stopsById = byId([
  stop('a', 'Zapruđe'),
  stop('b', 'Črnomerec', '10'),
  stop('c', 'Črnomerec', '2'),
  stop('d', 'Dubrava'),
]);

describe('resolveFavourites', () => {
  it('orders lines by number, not by text', () => {
    const { routes } = resolveFavourites(['109', '11', '6'], [], routesById, stopsById);
    expect(routes.map((r) => r.id)).toEqual(['6', '11', '109']);
  });

  it('orders stops by Croatian name, then platform code', () => {
    const { stops } = resolveFavourites([], ['a', 'd', 'b', 'c'], routesById, stopsById);
    expect(stops.map((s) => s.id)).toEqual(['c', 'b', 'd', 'a']);
  });

  it('counts both kinds and skips ids the dataset does not know', () => {
    const favourites = resolveFavourites(['6', 'train'], ['a', 'gone'], routesById, stopsById);
    expect(favourites.count).toBe(2);
    expect(resolveFavourites(['train'], ['gone'], routesById, stopsById).count).toBe(0);
  });

  it('does not reorder the saved ids', () => {
    const saved = ['11', '6'];
    resolveFavourites(saved, [], routesById, stopsById);
    expect(saved).toEqual(['11', '6']);
  });

  it('takes the Bajs stations out of the saved cycling places', () => {
    const place = (layerId: 'bikeParkings' | 'nextbikeStations', sourceId: string, title: string) =>
      ({
        id: title,
        lat: 45.8,
        layerId,
        lng: 16,
        scope: 'cycling',
        sourceId,
        title,
      }) as MapPlaceFavourite;
    const { bikes, count } = resolveFavourites([], [], routesById, stopsById, [
      place('nextbikeStations', '7', 'ZAPADNI KOLODVOR'),
      place('bikeParkings', '3', 'Parking'),
      place('nextbikeStations', '9', 'ČRNOMEREC'),
    ]);
    expect(bikes.map((b) => b.uid)).toEqual([9, 7]);
    expect(count).toBe(2);
  });
});
