import { describe, expect, it } from 'vitest';

import type { PlacesIndex, Route, RouteParentStopsIndex, Stop } from './gtfs';

import {
  buildTripPointIndex,
  locationArea,
  searchTripPoints,
  sharedNames,
  tripPointName,
} from './tripPoints';

const stop = (id: string, name: string, lat = 45.8, lon = 16) =>
  ({ id, lat, locationType: 1, lon, name }) as Stop;
const stops = [
  stop('1', 'Trg bana J. Jelačića'),
  stop('2', 'Britanski trg', 45.81),
  stop('3', 'Bolnica Rebro', 45.82),
  stop('4', 'Dubrava', 45.8, 16.04),
  stop('5', 'Dubrava', 45.9, 16.2),
];
const routes = new Map(
  ['6', '11', '12', '205'].map((id) => [
    id,
    { id, longName: id, shortName: id, type: id === '205' ? 3 : 0 } as Route,
  ])
);
const lines: RouteParentStopsIndex = {
  '6': { '0': ['2', '1'] },
  '11': { '0': ['2', '1', '4'], '1': ['4', '1', '2'] },
  '12': { '0': ['1', '4'] },
  '205': { '0': ['5', '3'] },
};
const places: PlacesIndex = {
  districts: [
    { aliases: ['Centar'], name: 'Donji grad' },
    { aliases: [], name: 'Gornja Dubrava' },
  ],
  neighbourhoods: [
    { aliases: ['Jelačić plac'], district: 0, edge: ['2'], home: ['1'], name: 'Kaptol' },
    { aliases: [], district: 1, edge: [], home: ['4'], name: 'Dubrava' },
    { aliases: [], district: 1, edge: [], home: ['gone'], name: 'Prazno' },
  ],
  places: [
    { aliases: ['Rebro'], lat: 45.82, lon: 16, name: 'KBC Zagreb Rebro', stops: ['3'] },
    { aliases: ['Britanac'], lat: 45.81, lon: 16, name: 'Britanski trg', stops: ['2'] },
  ],
};
const index = buildTripPointIndex(stops, lines, routes, places);
const names = (query: string) =>
  searchTripPoints(index, query).matches.map((m) => `${m.point.kind}:${tripPointName(m.point)}`);

describe('trip point search', () => {
  it('puts the busier stop first and matches words in any order', () => {
    expect(names('trg')[0]).toBe('stop:Trg bana J. Jelačića');
    expect(names('jelacica trg')).toEqual(['stop:Trg bana J. Jelačića']);
  });

  it('marks only the rows whose name does not say which one is meant', () => {
    const shared = (query: string) => {
      const points = searchTripPoints(index, query).matches.map((m) => m.point);
      const alike = sharedNames(points);
      return points.filter((p) => alike.has(p)).map((p) => `${p.kind}:${tripPointName(p)}`);
    };
    expect(shared('dubrava')).toEqual(['neighbourhood:Dubrava', 'stop:Dubrava', 'stop:Dubrava']);
    expect(shared('trg')).toEqual([]);
  });

  it('lists the neighbourhood before stops of the same name, then the district', () => {
    expect(names('dubrava')).toEqual([
      'neighbourhood:Dubrava',
      'stop:Dubrava',
      'stop:Dubrava',
      'district:Gornja Dubrava',
    ]);
  });

  it('says which other name was matched', () => {
    expect(searchTripPoints(index, 'jelačić plac').matches[0]).toMatchObject({
      alias: 'Jelačić plac',
      point: { name: 'Kaptol' },
    });
    expect(searchTripPoints(index, 'centar').matches[0].point).toMatchObject({
      name: 'Donji grad',
    });
  });

  it('leaves out a place its own stop already stands for, and empty neighbourhoods', () => {
    expect(names('britanski trg')).toEqual(['stop:Britanski trg']);
    expect(names('prazno')).toEqual([]);
  });

  it('works with stops alone when the places file is missing', () => {
    const bare = buildTripPointIndex(stops, lines, routes, {
      districts: [],
      neighbourhoods: [],
      places: [],
    });
    expect(searchTripPoints(bare, 'rebro').matches).toHaveLength(1);
  });
});

describe('stops around the user', () => {
  it('takes the near ones, and gives up far from the city', () => {
    expect(locationArea({ lat: 45.8095, lon: 16 }, index)?.stopIds).toEqual(['2']);
    expect(locationArea({ lat: 43.5, lon: 16.4 }, index)).toBeNull();
  });
});
