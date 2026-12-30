import { describe, expect, it } from 'vitest';

import type { BajsStation } from '../hooks/useNextbikeData';

import {
  bikeStationName,
  isBikeStationInService,
  nearestBikes,
  searchBikeStations,
} from './nearbyBikes';
import { normalize } from './searchUtils';

const STOP = { lat: 45.8147, lon: 15.9972 };

/** A station `metres` north of the stop. */
function station(uid: number, metres: number, rentable: number, extra: Partial<BajsStation> = {}) {
  return {
    active_place: 1,
    bike_racks: 18,
    bikes: rentable,
    bikes_available_to_rent: rentable,
    free_racks: 18 - rentable,
    lat: STOP.lat + metres / 111_195,
    lng: STOP.lon,
    maintenance: false,
    name: `S${uid}`,
    uid,
    ...extra,
  } satisfies BajsStation;
}

describe('nearestBikes', () => {
  const uids = (stations: BajsStation[], limit = 2, radiusMeters = 300) =>
    nearestBikes(stations, STOP, { limit, radiusMeters }).map((n) => n.station.uid);

  it('lists the closest first, up to the limit', () => {
    expect(uids([station(1, 250, 4), station(2, 90, 7), station(3, 180, 1)])).toEqual([2, 3]);
  });

  it('passes over an empty station for the next one that has bikes', () => {
    expect(uids([station(1, 40, 0), station(2, 220, 3)], 1)).toEqual([2]);
  });

  it('counts only bikes that can be rented', () => {
    expect(uids([station(1, 40, 0, { bikes: 5 })])).toEqual([]);
  });

  it('offers nothing when every station is too far', () => {
    expect(uids([station(1, 310, 9)])).toEqual([]);
  });
});

describe('isBikeStationInService', () => {
  it('drops stations under maintenance or without a position', () => {
    expect(isBikeStationInService(station(1, 0, 3))).toBe(true);
    expect(isBikeStationInService(station(1, 0, 3, { maintenance: true }))).toBe(false);
    expect(isBikeStationInService(station(1, 0, 3, { lat: 0, lng: 0 }))).toBe(false);
  });
});

describe('bikeStationName', () => {
  it.each([
    ['TRG EUGENA KVATERNIKA', 'Trg Eugena Kvaternika'],
    ['NACIONALNA I SVEUČILIŠNA KNJIŽNICA', 'Nacionalna i Sveučilišna Knjižnica'],
    ['GAJEVA UL. -  UL. NIKOLE TESLE', 'Gajeva Ul. - Ul. Nikole Tesle'],
    ['STROJARSKA VMD ', 'Strojarska VMD'],
    ['S.D. CVJETNO NASELJE', 'S.D. Cvjetno Naselje'],
    ['TRNSKO 34B', 'Trnsko 34B'],
    ['HRIBAROV PRILAZ - samo za cargo 801316', 'Hribarov Prilaz - samo za cargo 801316'],
  ])('%s', (raw, shown) => expect(bikeStationName(raw)).toBe(shown));
});

describe('searchBikeStations', () => {
  const names = (query: string, starred: number[] = []) =>
    searchBikeStations(
      [
        station(1, 0, 3, { name: 'ZAPADNI KOLODVOR' }),
        station(2, 0, 0, { name: 'TRG EUGENA KVATERNIKA' }),
        station(3, 0, 5, { name: 'ČRNOMEREC' }),
      ],
      query,
      (uid) => starred.includes(uid)
    ).map((s) => s.uid);

  it('lists all by name, starred first', () => {
    expect(names('')).toEqual([3, 2, 1]);
    expect(names('', [1])).toEqual([1, 3, 2]);
  });

  it('matches words in any order and without diacritics', () => {
    expect(names('kvaternika trg')).toEqual([2]);
    expect(names('crnomerec')).toEqual([3]);
    expect(names('xyz')).toEqual([]);
    expect(normalize('Zapruđe')).toBe('zaprude');
  });
});

it('does not suggest a station with cargo bikes only', () => {
  const cargo = station(1, 1, 4, { name: 'SAVICA - samo za cargo 801557' });
  const usual = station(2, 2, 1);
  const found = nearestBikes([cargo, usual], STOP, { limit: 2, radiusMeters: 1000 });
  expect(found.map((b) => b.station.uid)).toEqual([2]);
});
