import { describe, expect, it } from 'vitest';

import type { TripPlanFile } from './gtfs';

import { findRun, indexRuns, secondsAlongRun, shownMinutes } from './arrivalEstimate';

// Line 6 calls at a, b, c and d. Most runs take 2, 3 and 4 minutes between them
// and start at 300, 310 and 320; one slower run starts at 400.
const plan: TripPlanFile = {
  lines: [
    [
      '6',
      0,
      [0, 1, 2, 3],
      [
        [
          [2, 3, 4],
          [300, 10, 10],
        ],
        [[3, 5, 6], [400]],
      ],
    ],
    ['6', 1, [3, 2, 1, 0], [[[4, 3, 2], [305]]]],
    ['7', 0, [0, 2], [[[9], [300]]]],
  ],
  stops: ['a', 'b', 'c', 'd'],
};
const runs = indexRuns(plan);

describe('findRun', () => {
  it('finds the run of a line that is at a stop at a given minute', () => {
    expect(findRun(runs, '6', 'c', 315)).toEqual({
      at: 2,
      offsets: [0, 2, 5, 9],
      stopIds: ['a', 'b', 'c', 'd'],
    });
  });

  it('tells runs of different pace apart', () => {
    expect(findRun(runs, '6', 'c', 408)?.offsets).toEqual([0, 3, 8, 14]);
  });

  it('tells the two directions apart', () => {
    expect(findRun(runs, '6', 'c', 309)?.stopIds).toEqual(['d', 'c', 'b', 'a']);
  });

  it('finds nothing when no run of the line is there at that minute', () => {
    expect(findRun(runs, '6', 'c', 316)).toBeNull();
    expect(findRun(runs, '7', 'b', 302)).toBeNull();
    expect(findRun(runs, '8', 'a', 300)).toBeNull();
  });
});

describe('secondsAlongRun', () => {
  // The line goes 775 m east, turns back and returns along a street 110 m to the
  // north, so its last stop is close to its first one as the crow flies.
  const stops = [
    { lat: 45.8, lon: 16 },
    { lat: 45.8, lon: 16.01 },
    { lat: 45.801, lon: 16.01 },
    { lat: 45.801, lon: 16 },
  ];
  const offsets = [0, 3, 4, 7];

  it('rides the timetable past the next stop instead of cutting across', () => {
    // 155 m before the second stop, at 5 m/s: 31 s to it. The timetable gives 4 minutes
    // from there, and vehicles take about 0.85 of what it gives.
    const seconds = secondsAlongRun({ lat: 45.8, lon: 16.008, speed: 5 }, stops, offsets, 3);
    expect(seconds).toBeGreaterThan(31 + 204 - 2);
    expect(seconds).toBeLessThan(31 + 204 + 2);
  });

  it('uses the distance alone when our stop is the next one', () => {
    const seconds = secondsAlongRun({ lat: 45.801, lon: 16.002, speed: 5 }, stops, offsets, 3);
    expect(seconds).toBeGreaterThan(29);
    expect(seconds).toBeLessThan(33);
  });

  it('assumes 5 m/s when the speed is unknown and at least 1 m/s when it crawls', () => {
    const at = { lat: 45.8, lon: 16.008 };
    expect(secondsAlongRun(at, stops, offsets, 1)).toBeCloseTo(31, 0);
    expect(secondsAlongRun({ ...at, speed: 0.2 }, stops, offsets, 1)).toBeCloseTo(155, 0);
  });

  it('counts a vehicle standing at a stop as not past it', () => {
    expect(secondsAlongRun({ lat: 45.8, lon: 16.0102, speed: 0 }, stops, offsets, 1)).toBeLessThan(
      20
    );
  });

  it('says nothing once the vehicle is past our stop', () => {
    expect(secondsAlongRun({ lat: 45.8005, lon: 16.0101, speed: 5 }, stops, offsets, 0)).toBeNull();
  });

  it('does not expect a vehicle still at its first stop before the run starts', () => {
    // The run starts in 5 minutes and the timetable gives 7 minutes to the last stop.
    const seconds = secondsAlongRun({ lat: 45.8, lon: 16, speed: 0 }, stops, offsets, 3, 300);
    expect(seconds).toBeCloseTo(300 + 357, 0);
  });

  it('goes by the position once the vehicle has left its first stop, however early', () => {
    const seconds = secondsAlongRun({ lat: 45.8, lon: 16.008, speed: 5 }, stops, offsets, 3, 300);
    expect(seconds).toBeGreaterThan(31 + 204 - 2);
    expect(seconds).toBeLessThan(31 + 204 + 2);
  });

  it('does not wait for a start that has already passed', () => {
    const seconds = secondsAlongRun({ lat: 45.8, lon: 16, speed: 0 }, stops, offsets, 3, -120);
    expect(seconds).toBeCloseTo(357, 0);
  });

  it('says nothing for a vehicle that is not on the line of its run', () => {
    // 670 m north of the nearest street the run takes: a detour, or the wrong run.
    expect(secondsAlongRun({ lat: 45.807, lon: 16.005, speed: 5 }, stops, offsets, 3)).toBeNull();
  });

  it('keeps the timetable within speeds a vehicle can keep', () => {
    // 31 s to the second stop, then 886 m to the last one.
    const vehicle = { lat: 45.8, lon: 16.008, speed: 5 };
    // A timetable with no minutes at all: not faster than 20 m/s.
    expect(secondsAlongRun(vehicle, stops, [0, 0, 0, 0], 3)).toBeCloseTo(31 + 886 / 20, 0);
    // A timetable with an hour too many: not slower than 2 m/s.
    expect(secondsAlongRun(vehicle, stops, [0, 3, 4, 67], 3)).toBeCloseTo(31 + 886 / 2, -1);
  });
});

describe('shownMinutes', () => {
  it('rounds an estimate along the run to the nearest minute', () => {
    expect(shownMinutes(130, true)).toBe(2);
    expect(shownMinutes(150, true)).toBe(3);
    expect(shownMinutes(719, true)).toBe(12);
  });

  it('rounds the straight distance up, which makes vehicles look too close', () => {
    expect(shownMinutes(130, false)).toBe(3);
    expect(shownMinutes(121, false)).toBe(3);
    expect(shownMinutes(120, false)).toBe(2);
  });

  it('never shows less than a minute', () => {
    expect(shownMinutes(20, true)).toBe(1);
    expect(shownMinutes(0, true)).toBe(1);
    expect(shownMinutes(0, false)).toBe(1);
  });
});
