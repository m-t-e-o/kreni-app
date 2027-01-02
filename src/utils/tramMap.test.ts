import { describe, expect, it } from 'vitest';

import { fitsAcross, measurePath, pointOnPath, tramOnPath } from './tramMap';

// East for four steps, then north for three: seven steps long.
const path = measurePath([
  [0, 0],
  [4, 0],
  [4, 3],
]);

describe('a tram on the map diagram', () => {
  it('knows how long its line is and where a distance along it falls', () => {
    expect(path.total).toBe(7);
    expect(pointOnPath(path, 2)).toEqual([2, 0]);
    expect(pointOnPath(path, 5.5)).toEqual([4, 1.5]);
  });

  it('stays on the line past either end', () => {
    expect(pointOnPath(path, -1)).toEqual([0, 0]);
    expect(pointOnPath(path, 99)).toEqual([4, 3]);
  });

  it('runs to the end of the line, turns round and comes back', () => {
    // One step a second, starting at the first stop.
    const at = (seconds: number) => tramOnPath(path, seconds, 1, 0);
    expect(at(2)).toMatchObject({ x: 2, y: 0 });
    expect(at(7)).toMatchObject({ x: 4, y: 3 });
    expect(at(9)).toMatchObject({ x: 4, y: 1 });
    expect(at(14)).toMatchObject({ x: 0, y: 0 });
    expect(at(16)).toMatchObject({ x: 2, y: 0 });
  });

  it('points the way it is going, as an angle clockwise from north', () => {
    const heading = (seconds: number) => tramOnPath(path, seconds, 1, 0).heading;
    expect(heading(2)).toBeCloseTo(Math.PI / 2); // east
    expect(heading(6)).toBeCloseTo(0); // north
    expect(Math.abs(heading(8.5))).toBeCloseTo(Math.PI); // back south, from either side
    expect(heading(12)).toBeCloseTo(-Math.PI / 2); // back west
  });

  it('starts part of the way along when given a head start', () => {
    expect(tramOnPath(path, 0, 1, 0.25)).toMatchObject({ x: 3.5, y: 0 });
  });
});

describe('fitsAcross', () => {
  it('keeps a station name that lies wholly inside the picture', () => {
    expect(fitsAcross(100, 80, 'left', 384, 24)).toBe(true);
    expect(fitsAcross(200, 80, 'center', 384, 24)).toBe(true);
    expect(fitsAcross(300, 80, 'right', 384, 24)).toBe(true);
  });

  it('drops a name that would run into a faded edge', () => {
    // "Zapadni kol." to the left of a station near the left edge: only its tail would show.
    expect(fitsAcross(60, 80, 'right', 384, 24)).toBe(false);
    expect(fitsAcross(320, 80, 'left', 384, 24)).toBe(false);
    expect(fitsAcross(50, 80, 'center', 384, 24)).toBe(false);
  });
});
