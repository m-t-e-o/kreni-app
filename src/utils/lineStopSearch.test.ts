import { describe, expect, it } from 'vitest';

import type { PlacesIndex, Route, RouteParentStopsIndex, Stop } from './gtfs';

import { buildLineStopIndex, searchLinesAndStops } from './lineStopSearch';
import { buildTripPointIndex } from './tripPoints';

const stop = (id: string, name: string) =>
  ({ id, lat: 45.8, locationType: 1, lon: 16, name }) as Stop;
const stops = [
  stop('1', 'Trg bana J. Jelačića'),
  stop('2', 'Britanski trg'),
  stop('3', 'Bolnica Rebro'),
  stop('4', 'Dubrava'),
  stop('5', 'Kosnica 66'),
  stop('6', 'Trg bez linija'),
  stop('7', 'Grižanska'),
];
const route = (id: string, longName: string, type = 0) =>
  ({ id, longName, shortName: id, type }) as Route;
const routes = [
  route('6', 'Črnomerec - Sopot'),
  route('11', 'Črnomerec - Dubec'),
  route('12', 'Ljubljanica - Dubrava'),
  route('205', 'Dubrava - Markuševec', 3),
  route('116', 'Ljubljanica - Podsused', 3),
];
const lines: RouteParentStopsIndex = {
  '6': { '0': ['2', '1'] },
  '11': { '0': ['2', '1', '4', '7'] },
  '12': { '0': ['1', '4'] },
  '116': { '0': ['5'] },
  '205': { '0': ['4', '3', '7'] },
};
const places: PlacesIndex = {
  districts: [{ aliases: [], name: 'Gornja Dubrava' }],
  neighbourhoods: [
    { aliases: ['Gornja Dubrava'], district: 0, edge: ['3'], home: ['4', '7'], name: 'Dubrava' },
    { aliases: [], district: 0, edge: [], home: ['1'], name: 'Kaptol' },
  ],
  places: [
    { aliases: ['Rebro'], lat: 45.82, lon: 16, name: 'KBC Zagreb', stops: ['3'] },
    { aliases: ['Britanac'], lat: 45.81, lon: 16, name: 'Britanski trg', stops: ['2'] },
  ],
};
const routesById = new Map(routes.map((r) => [r.id, r]));
const index = buildLineStopIndex(
  routes,
  buildTripPointIndex(stops, lines, routesById, places),
  places
);
const found = (query: string, limit?: number) =>
  searchLinesAndStops(index, query, limit).rows.map((row) =>
    row.kind === 'route'
      ? `line ${row.route.shortName}`
      : `${row.stop.stop.name}${row.alias ? ` (${row.alias})` : ''}`
  );

describe('search over lines and stations', () => {
  it('finds a line by its number: the exact one, then those that start with it', () => {
    expect(found('1')).toEqual(['line 11', 'line 12', 'line 116']);
    expect(found('11')).toEqual(['line 11', 'line 116']);
  });

  it('does not take a house number in a station name for a line number', () => {
    expect(found('6')).toEqual(['line 6']);
    expect(found('66')).toEqual([]);
  });

  it('puts the busier station first and reads past letters with marks', () => {
    expect(found('trg')).toEqual(['Trg bana J. Jelačića', 'Britanski trg']);
    expect(found('jelacica')).toEqual(['Trg bana J. Jelačića']);
  });

  it('lists a station before the lines that only run to it', () => {
    expect(found('dubrava')).toEqual(['Dubrava', 'Grižanska (Dubrava)', 'line 12', 'line 205']);
  });

  it('leads from a known place or its nickname to the station beside it', () => {
    expect(found('kbc')).toEqual(['Bolnica Rebro (KBC Zagreb)']);
    expect(found('britanac')).toEqual(['Britanski trg (Britanac)']);
    // The station's own name explains the match, so nothing is added to it.
    expect(found('rebro')).toEqual(['Bolnica Rebro']);
  });

  it('leads from a neighbourhood to its own stations, not the ones over the border', () => {
    expect(found('kaptol')).toEqual(['Trg bana J. Jelačića (Kaptol)']);
    expect(found('gornja dub')).toEqual(['Dubrava (Gornja Dubrava)', 'Grižanska (Gornja Dubrava)']);
  });

  it('leaves out stations no line stops at', () => {
    expect(found('bez linija')).toEqual([]);
  });

  it('says when there is more than it returns', () => {
    const { hasMore, rows } = searchLinesAndStops(index, 'd', 2);
    expect(rows).toHaveLength(2);
    expect(hasMore).toBe(true);
    expect(searchLinesAndStops(index, '  ').rows).toEqual([]);
  });
});
