import { describe, expect, it } from 'vitest';

import type { Route, RouteTimetable, Stop } from './gtfs';

import {
  directOptions,
  nextTripTime,
  transferOptions,
  tripEnd,
  tripRank,
  tripWays,
} from './tripPlan';

// A street running east; 0.01° of longitude is about 775 m.
const stop = (id: string, east: number, lat = 45.8) =>
  ({ id, lat, locationType: 1, lon: 16 + east / 100, name: id }) as Stop;
const stops = [
  stop('kvartRub', 0),
  stop('kvart', 1),
  stop('hub', 5),
  stop('hubPreko', 5.1),
  stop('skolaZapad', 8.2),
  stop('skola', 9),
  stop('jug', 5, 45.77),
];
const stopsById = new Map(stops.map((s) => [s.id, s]));
const routesById = new Map(
  ['1', '2', '3'].map((id) => [id, { id, longName: id, shortName: id, type: 0 } as Route])
);
const ways = tripWays(
  {
    '1': {
      '0': ['kvartRub', 'kvart', 'hub', 'skolaZapad', 'skola'],
      '1': ['skola', 'skolaZapad', 'hub', 'kvart', 'kvartRub'],
    },
    '2': { '0': ['kvartRub', 'kvart', 'hub'] },
    '3': { '0': ['hubPreko', 'jug'] },
  },
  routesById
);
const area = {
  district: 'D',
  homeCount: 2,
  kind: 'neighbourhood' as const,
  name: 'kvart',
  stopIds: ['kvartRub', 'kvart'],
};
const place = {
  kind: 'place' as const,
  name: 'Škola',
  near: { lat: 45.8, lon: 16.09 },
  stopIds: ['skola', 'skolaZapad'],
};
const from = tripEnd(area, stopsById, null);
const names = (o: ReturnType<typeof directOptions>[number]) =>
  o.legs.map((l) => [l.route.id, l.parentStopIds[l.fromIndex], l.parentStopIds[l.toIndex]]);

describe('the planner picks the stops', () => {
  it('boards in the middle of the neighbourhood and gets off next to the place', () => {
    const options = directOptions(ways, from, tripEnd(place, stopsById, null), stopsById);
    expect(options.map(names)).toEqual([[['1', 'kvart', 'skola']]]);
  });

  it('starts from the user when they are in that neighbourhood', () => {
    const user = { lat: 45.8, lon: 16 };
    const here = tripEnd(area, stopsById, user);
    expect(here.isUser).toBe(true);
    const [best] = directOptions(ways, here, tripEnd(place, stopsById, null), stopsById);
    expect(names(best)[0][1]).toBe('kvartRub');
    expect(tripEnd(area, stopsById, { lat: 45.7, lon: 16 }).isUser).toBe(false);
  });

  it('keeps a stop the user named', () => {
    const exact = tripEnd({ kind: 'stop', routes: [], stop: stops[0] }, stopsById, null);
    const [best] = directOptions(ways, exact, tripEnd(place, stopsById, null), stopsById);
    expect(names(best)[0][1]).toBe('kvartRub');
  });

  it('changes lines across the street when nothing runs directly', () => {
    const to = tripEnd({ kind: 'stop', routes: [], stop: stops[6] }, stopsById, null);
    expect(directOptions(ways, from, to, stopsById)).toEqual([]);
    const options = transferOptions(ways, from, to, stopsById);
    expect(options.map(names)).toContainEqual([
      ['2', 'kvart', 'hub'],
      ['3', 'hubPreko', 'jug'],
    ]);
    expect(options[0].transferWalk).toBeGreaterThan(0);
  });

  it('waits for the second line after the first arrives', () => {
    const to = tripEnd({ kind: 'stop', routes: [], stop: stops[6] }, stopsById, null);
    const option = transferOptions(ways, from, to, stopsById).find(
      (o) => o.legs[0].route.id === '2'
    );
    if (!option) throw new Error('expected a trip with line 2');
    const row = (id: string, minute: number) => [id, 0, minute] as RouteTimetable[string][number];
    const tables = new Map<string, RouteTimetable>([
      ['2', { W_a: [row('kvart', 610), row('hub', 620)] }],
      // The first one leaves before the change is made.
      [
        '3',
        {
          W_b: [row('hubPreko', 621), row('jug', 630)],
          W_c: [row('hubPreko', 640), row('jug', 650)],
        },
      ],
    ]);
    const w = tables.get('2');
    // A later first ride that still makes the same change is the better one.
    if (w) w.W_d = [row('kvart', 625), row('hub', 635)];
    const now = new Date(2026, 5, 1, 10).getTime();
    const time = nextTripTime(option, tables, from, stopsById, { '20260601': 'W' }, now);
    expect(time?.legs.map((l) => l.tripId)).toEqual(['W_d', 'W_c']);
    expect(tripRank(option, time)).toBeLessThan(tripRank(option, null));
  });
});
