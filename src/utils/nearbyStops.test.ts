import { describe, expect, it } from 'vitest';

import type { Route, Stop } from './gtfs';

import {
  badgesOnOneLine,
  groupNearbyStops,
  mergeRoutes,
  settlePosition,
  walkMinutes,
} from './nearbyStops';

const here = { lat: 45.8, lon: 15.98 };
/** ~111 m of latitude. */
const STEP = 0.001;

const platform = (id: string, steps: number, parentStation: null | string, name = id): Stop => ({
  code: id,
  id,
  lat: here.lat + steps * STEP,
  locationType: 0,
  lon: here.lon,
  name,
  parentStation,
});

const options = { limit: 10, radiusKm: 3 };

describe('groupNearbyStops', () => {
  it('orders stations by their closest platform and keeps every platform, closest first', () => {
    const groups = groupNearbyStops(
      [
        platform('b2', 5, 'B', 'Trg'),
        platform('a1', 2, 'A', 'Park'),
        platform('b1', 1, 'B', 'Trg'),
      ],
      here,
      options
    );
    expect(groups.map((g) => g.name)).toEqual(['Trg', 'Park']);
    expect(groups[0].platforms.map((p) => p.id)).toEqual(['b1', 'b2']);
    expect(groups[0].distanceMeters).toBeCloseTo(111, 0);
  });

  it('does not let a large terminal push other stops out of the limit', () => {
    const terminal = Array.from({ length: 20 }, (_, i) => platform(`t${i}`, 1 + i / 100, 'T'));
    const groups = groupNearbyStops([...terminal, platform('x', 4, 'X')], here, {
      limit: 2,
      radiusKm: 3,
    });
    expect(groups.map((g) => g.key)).toEqual(['parent:T', 'parent:X']);
    expect(groups[0].platforms).toHaveLength(20);
  });

  it('pairs same-named platforms that have no parent station', () => {
    const groups = groupNearbyStops(
      [platform('p1', 1, null, 'Vrbik'), platform('p2', 2, null, 'Vrbik')],
      here,
      options
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].platforms).toHaveLength(2);
  });

  it('is empty when every stop is outside the radius', () => {
    expect(groupNearbyStops([platform('far', 100, 'F')], here, options)).toEqual([]);
  });
});

describe('badgesOnOneLine', () => {
  const routes = (...names: string[]): Route[] =>
    names.map((id) => ({ id, longName: id, shortName: id, type: 0 }));

  it('shows every line when they fit', () => {
    expect(badgesOnOneLine([])).toBe(0);
    expect(badgesOnOneLine(routes('1', '6', '11', '12', '13', '14', '17'))).toBe(7);
  });

  it('leaves room for the count when they do not', () => {
    const buses = Array.from({ length: 20 }, (_, i) => String(109 + i));
    expect(badgesOnOneLine(routes('2', '6', '11', '31', ...buses))).toBe(7);
    expect(badgesOnOneLine(routes(...buses))).toBe(6);
  });
});

describe('mergeRoutes', () => {
  it('lists each line once in numeric order', () => {
    const route = (id: string): Route => ({ id, longName: id, shortName: id, type: 0 });
    const merged = mergeRoutes([
      [route('11'), route('6')],
      [route('6'), route('109')],
    ]);
    expect(merged.map((r) => r.shortName)).toEqual(['6', '11', '109']);
  });
});

describe('settlePosition', () => {
  it('ignores jitter and follows a real move', () => {
    const jitter = { lat: here.lat + STEP / 10, lon: here.lon };
    const moved = { lat: here.lat + STEP, lon: here.lon };
    expect(settlePosition(here, jitter)).toBe(here);
    expect(settlePosition(here, moved)).toBe(moved);
  });
});

describe('walkMinutes', () => {
  it('rounds up and never says zero', () => {
    expect(walkMinutes(0)).toBe(1);
    expect(walkMinutes(350)).toBe(6);
  });
});
