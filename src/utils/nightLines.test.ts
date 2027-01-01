import { describe, expect, it } from 'vitest';

import { isNightRoute, NIGHT_LINE_SHORT_NAMES } from './nightLines';

describe('isNightRoute', () => {
  it('matches the four ZET night trams', () => {
    for (const shortName of ['31', '32', '33', '34']) {
      expect(isNightRoute({ shortName })).toBe(true);
    }
  });

  it('does not match day lines', () => {
    for (const shortName of ['3', '4', '13', '133', '311', '3A']) {
      expect(isNightRoute({ shortName })).toBe(false);
    }
  });

  it('tolerates a missing route', () => {
    expect(isNightRoute(null)).toBe(false);
    expect(isNightRoute(undefined)).toBe(false);
  });

  it('exposes exactly the four night lines', () => {
    expect([...NIGHT_LINE_SHORT_NAMES].sort()).toEqual(['31', '32', '33', '34']);
  });
});
