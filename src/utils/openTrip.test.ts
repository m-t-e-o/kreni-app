import { describe, expect, it } from 'vitest';

import type { Route, Stop } from './gtfs';
import type { OpenTrip, RideVehicle } from './openTrip';
import type { TripLeg } from './tripPlan';

import { legFromStop, legOnRoute, rideView, servesLeg } from './openTrip';

// Platforms "a1", "b1"… of the stations "a", "b"…
const stopsById = new Map(
  ['a', 'b', 'c', 'd'].map((id) => [`${id}1`, { id: `${id}1`, parentStation: id } as Stop])
);
const leg = (id: string, parentStopIds: string[], fromIndex: number, toIndex: number): TripLeg => ({
  directionKey: '0',
  fromIndex,
  parentStopIds,
  route: { id } as Route,
  toIndex,
});
const first = leg('136', ['a', 'b', 'c', 'd'], 1, 2);
const trip = {
  boardStopIds: ['b1', 'c2'],
  option: { legs: [first, leg('11', ['c', 'x'], 0, 1)] },
} as OpenTrip;

const run = (stops: string[]): RideVehicle['tripStops'] => stops.map((id, i) => [id, i, 600 + i]);
const there = run(['a1', 'b1', 'c1', 'd1']);
const view = (stopIndex: number, atStop = false, tripStops = there) =>
  rideView(first, { position: { atStop, stopIndex }, tripStops }, stopsById);

describe('open trip', () => {
  it('knows its legs by platform and by line', () => {
    expect([legFromStop(trip, 'b1'), legFromStop(trip, 'c2'), legFromStop(trip, 'b2')]).toEqual([
      0, 1, -1,
    ]);
    expect([legOnRoute(trip, '11'), legOnRoute(trip, '12')]).toEqual([1, -1]);
  });

  it('counts stops until getting on and off', () => {
    expect(view(0)).toMatchObject({ board: { stopsAway: 2 }, off: { stopsAway: 3 } });
    expect(view(1, true)).toMatchObject({ board: { stopsAway: 0 }, off: { stopsAway: 1 } });
    // Past the first stop only getting off is left.
    expect(view(2)).toMatchObject({ board: { stopsAway: null }, off: { stopsAway: 1 } });
    expect(view(2, true)).toMatchObject({ off: { stopsAway: 0 } });
  });

  it('gives only the timetable while the position is unknown', () => {
    expect(rideView(first, { position: null, tripStops: there }, stopsById)).toEqual({
      board: { minutes: 601 },
      kind: 'ride',
      off: { minutes: 602 },
    });
  });

  it('says when a vehicle is of no use for the leg', () => {
    expect(view(3)).toEqual({ kind: 'passed' });
    expect(view(0, false, run(['d1', 'c1', 'b1', 'a1']))).toEqual({ kind: 'elsewhere' });
    expect(view(0, false, run(['a1', 'b1']))).toEqual({ kind: 'elsewhere' });
  });

  it('tells a run that turns back early from one that gets there', () => {
    expect(servesLeg(first, there, stopsById)).toBe(true);
    expect(servesLeg(first, run(['a1', 'b1']), stopsById)).toBe(false);
  });
});
