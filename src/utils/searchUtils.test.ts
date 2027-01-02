import { describe, expect, it } from 'vitest';

import type { Route, Stop } from './gtfs';

import { savedAndRecent } from './searchUtils';

const routesById = new Map(
  ['6', '11', '268'].map((id) => [id, { id, longName: id, shortName: id, type: 0 } as Route])
);
const platform = (id: string, name: string, parentStation: string) =>
  ({ id, locationType: 0, name, parentStation }) as Stop;
const stopsById = new Map(
  [
    platform('10_1', 'Jarun', '10'),
    platform('10_2', 'Jarun', '10'),
    platform('20_1', 'Glavni kolodvor', '20'),
    { id: '30', locationType: 1, name: 'Sopot', parentStation: null } as Stop,
  ].map((s) => [s.id, s])
);
const shortcuts = (saved: { routes?: string[]; stops?: string[] }, recent: typeof NOTHING) =>
  savedAndRecent(
    { routeIds: saved.routes ?? [], stopIds: saved.stops ?? [] },
    recent,
    routesById,
    stopsById
  ).map((item) => (item.type === 'route' ? `line ${item.data.shortName}` : item.data.name));
const at = (id: string, timestamp: number) => ({ id, timestamp });
const NOTHING = { routes: [] as ReturnType<typeof at>[], stops: [] as ReturnType<typeof at>[] };

describe('shortcuts on the empty search screen', () => {
  it('shows saved lines and stations first, then what was opened last', () => {
    expect(
      shortcuts(
        { routes: ['6'], stops: ['10_1'] },
        { routes: [at('268', 50)], stops: [at('20_1', 90), at('30', 10)] }
      )
    ).toEqual(['line 6', 'Jarun', 'Glavni kolodvor', 'line 268', 'Sopot']);
  });

  it('shows a line or a station once, whichever platform of it was opened', () => {
    expect(
      shortcuts(
        { routes: ['6'], stops: ['10_1'] },
        { routes: [at('6', 50)], stops: [at('10_2', 90), at('10', 80)] }
      )
    ).toEqual(['line 6', 'Jarun']);
  });

  it('skips what the timetable no longer has and stops at six', () => {
    expect(shortcuts({ routes: ['999'], stops: ['gone'] }, NOTHING)).toEqual([]);
    const many = ['6', '11', '268'].map((id, k) => at(id, k));
    const stops = ['10_1', '20_1', '30'].map((id, k) => at(id, 10 + k));
    expect(shortcuts({ routes: ['6'] }, { routes: many, stops })).toHaveLength(6);
    expect(
      savedAndRecent(
        { routeIds: [], stopIds: [] },
        { routes: many, stops },
        routesById,
        stopsById,
        2
      )
    ).toHaveLength(2);
  });
});
