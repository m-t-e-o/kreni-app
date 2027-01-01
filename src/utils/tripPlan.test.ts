import { describe, expect, it } from 'vitest';

import type { Stop } from './gtfs';

import { tripEnd } from './tripPlan';

// A street running east; 0.01° of longitude is about 775 m.
const stop = (id: string, east: number) =>
  ({ id, lat: 45.8, locationType: 1, lon: 16 + east / 100, name: id }) as Stop;
const stops = [stop('kvartRub', 0), stop('kvart', 1)];
const stopsById = new Map(stops.map((s) => [s.id, s]));
const area = {
  district: 'D',
  homeCount: 2,
  kind: 'neighbourhood' as const,
  name: 'kvart',
  stopIds: ['kvartRub', 'kvart'],
};
const walks = (end: ReturnType<typeof tripEnd>) => Object.fromEntries(end.stops);

describe('the ends of a trip', () => {
  it('measures a neighbourhood from the stop named like it', () => {
    const end = tripEnd(area, stopsById, null);
    expect(walks(end)).toEqual({ kvart: 1, kvartRub: 13 });
    expect(end).toMatchObject({ exact: false, isUser: false });
  });

  it('starts from the user when they are in that neighbourhood', () => {
    const here = tripEnd(area, stopsById, { lat: 45.8, lon: 16 });
    expect(walks(here)).toEqual({ kvart: 13, kvartRub: 1 });
    expect(here).toMatchObject({ exact: true, isUser: true });
    expect(tripEnd(area, stopsById, { lat: 45.7, lon: 16 }).isUser).toBe(false);
  });

  it('keeps a stop the user named', () => {
    const exact = tripEnd({ kind: 'stop', routes: [], stop: stops[0] }, stopsById, null);
    expect(walks(exact)).toEqual({ kvartRub: 0 });
  });
});
