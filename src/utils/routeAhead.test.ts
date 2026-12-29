import { describe, expect, it } from 'vitest';

import { buildTripPath, locateOnPath, sliceAhead, stretchTo, type TripPath } from './routeAhead';

/** Metres east and north of a corner of Zagreb, so the geometry below reads in metres. */
const LAT0 = 45.8;
const LON0 = 15.95;
const DEGREE = (Math.PI / 180) * 6_371_000;
const at = (east: number, north: number): [number, number] => [
  LAT0 + north / DEGREE,
  LON0 + east / (DEGREE * Math.cos((LAT0 * Math.PI) / 180)),
];
const pos = (east: number, north: number) => {
  const [lat, lon] = at(east, north);
  return { lat, lon };
};

function aheadOf(path: TripPath, vehicle: { lat: number; lon: number }, nextStop: number) {
  const { distance } = locateOnPath(path, vehicle, stretchTo(path, nextStop));
  return { ahead: sliceAhead(path, distance), distance };
}

/** Compares to the metre; the points have been through a projection. */
function expectPoints(actual: [number, number][], expected: [number, number][]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach(([lat, lon], i) => {
    expect(lat).toBeCloseTo(expected[i][0], 5);
    expect(lon).toBeCloseTo(expected[i][1], 5);
  });
}

describe('route ahead of a vehicle', () => {
  // 1 km east, then 1 km north; a stop at each end and one at the corner.
  const shape = [at(0, 0), at(500, 0), at(1000, 0), at(1000, 1000)];
  const stops = [pos(0, 0), pos(1000, 0), pos(1000, 1000)];
  const bend = buildTripPath(shape, stops) as TripPath;

  it('is the whole route for a vehicle before the first point', () => {
    expectPoints(aheadOf(bend, pos(-60, 10), 0).ahead, shape);
  });

  it('starts beside the vehicle in the middle of a segment', () => {
    const { ahead, distance } = aheadOf(bend, pos(700, 12), 1);
    expect(distance).toBeCloseTo(700, 0);
    expectPoints(ahead, [at(700, 0), at(1000, 0), at(1000, 1000)]);
  });

  it('is empty for a vehicle past the last stop', () => {
    expect(aheadOf(bend, pos(1000, 1080), 2).ahead).toEqual([]);
  });

  it('ends at the trip’s last stop when the shape runs on', () => {
    const short = buildTripPath(shape, stops.slice(0, 2)) as TripPath;
    expectPoints(aheadOf(short, pos(700, 0), 1).ahead, [at(700, 0), at(1000, 0)]);
  });

  it('copes with repeated points', () => {
    const repeated = [
      shape[0],
      shape[0],
      shape[1],
      shape[1],
      shape[1],
      shape[2],
      shape[3],
      shape[3],
    ];
    const path = buildTripPath(repeated, stops) as TripPath;
    expectPoints(aheadOf(path, pos(500, 0), 1).ahead, [at(500, 0), at(1000, 0), at(1000, 1000)]);
    expectPoints(aheadOf(path, pos(700, 0), 1).ahead, [at(700, 0), at(1000, 0), at(1000, 1000)]);
  });

  it('still finds a vehicle that is a little past its next stop', () => {
    expect(aheadOf(bend, pos(1000, 80), 1).distance).toBeCloseTo(1080, 0);
  });

  it('joins the stops when there is no shape, or not one that serves them', () => {
    const elsewhere = [at(0, 3000), at(1000, 3000)];
    for (const missing of [undefined, [], elsewhere]) {
      const path = buildTripPath(missing, stops) as TripPath;
      expectPoints(aheadOf(path, pos(400, 5), 1).ahead, [at(400, 0), at(1000, 0), at(1000, 1000)]);
    }
  });

  it('has no path for fewer than two stops', () => {
    expect(buildTripPath(shape, stops.slice(0, 1))).toBeNull();
  });
});

describe('a line that passes the same place twice', () => {
  // Out along a street, round a block at the far end, back down the same street.
  const street = [at(0, 0), at(1000, 0), at(1000, 300), at(1300, 300), at(1300, 0), at(1000, 0)];
  const loop = buildTripPath(
    [...street, at(0, 0)],
    [pos(0, 0), pos(500, 0), pos(1300, 300), pos(500, 0), pos(0, 0)]
  ) as TripPath;

  it('places its stops in trip order, not each at the first match', () => {
    expect(loop.stopDistances.map(Math.round)).toEqual([0, 500, 1600, 2700, 3200]);
  });

  it('tells the way out from the way back by the next stop', () => {
    const vehicle = pos(300, 0);
    expect(aheadOf(loop, vehicle, 1).distance).toBeCloseTo(300, 0);
    expect(aheadOf(loop, vehicle, 4).distance).toBeCloseTo(2900, 0);
    expectPoints(aheadOf(loop, vehicle, 4).ahead, [at(300, 0), at(0, 0)]);
  });

  it('does so at the terminus it starts and ends at', () => {
    expect(aheadOf(loop, pos(0, 0), 0).distance).toBeCloseTo(0, 0);
    expect(aheadOf(loop, pos(0, 0), 4).ahead).toEqual([]);
  });
});
