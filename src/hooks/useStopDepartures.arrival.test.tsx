import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop, TripPlanFile } from '../utils/gtfs';

import { useStopDepartures } from './useStopDepartures';

const fixtures = vi.hoisted(() => ({
  fetchRouteActiveTrips: vi.fn(),
  fetchRouteStops: vi.fn(),
  fetchStopTimetable: vi.fn(),
  fetchTripPlan: vi.fn(),
  positions: new Map(),
}));
vi.mock('../utils/gtfs', async (original) => ({
  ...(await original<object>()),
  fetchRouteActiveTrips: fixtures.fetchRouteActiveTrips,
  fetchRouteStops: fixtures.fetchRouteStops,
  fetchStopTimetable: fixtures.fetchStopTimetable,
  fetchTripPlan: fixtures.fetchTripPlan,
}));
vi.mock('../stores/realtimeStore', () => ({
  useRealtimeStore: (select: (state: object) => unknown) =>
    select({ lastUpdate: null, tripUpdates: new Map(), vehiclePositions: fixtures.positions }),
}));
vi.mock('./useInitialData', () => ({
  useInitialData: () => ({ calendar: { '20261110': 'day' } }),
}));

const now = new Date(2026, 10, 10, 0, 36).getTime();
const routes = new Map<string, Route>([
  ['5', { id: '5', longName: 'Route 5', shortName: '5', type: 0 }],
]);
const container = document.createElement('div');
let root: ReturnType<typeof createRoot>;
let result: ReturnType<typeof useStopDepartures>;
let testId = 0;

afterEach(async () => {
  if (root) await act(async () => root.unmount());
});

/**
 * A tram 630 m before stop `b`, at 5 m/s. Our stop is the one after `b`, 1,418 m
 * away in a straight line, and the timetable gives 6 minutes from `b` to it.
 */
async function etaSeconds(
  plan: (target: string) => Promise<TripPlanFile>,
  dataDir: string,
  vehicle = { latitude: 45, longitude: 15.002, speed: 5 }
) {
  return (await row(plan, dataDir, vehicle)).etaSeconds;
}

async function row(
  plan: (target: string) => Promise<TripPlanFile>,
  dataDir: string,
  vehicle = { latitude: 45, longitude: 15.002, speed: 5 },
  type = 0
) {
  const target = `arrival-${testId++}`;
  const trip = `day_trip-${testId}`;
  const ids = ['a', 'b', target, 'end'];
  const stops = new Map<string, Stop>(
    ids.map((id, i) => [
      id,
      { code: id, id, lat: 45, locationType: 0, lon: 15 + i * 0.01, name: id, parentStation: null },
    ])
  );
  fixtures.positions = new Map([[trip, { ...vehicle, routeId: '5' }]]);
  fixtures.fetchRouteActiveTrips.mockResolvedValue({
    trips: [{ direction: 0, headsign: 'End', id: trip, start: 20 }],
  });
  fixtures.fetchStopTimetable.mockResolvedValue({ '5': { [trip]: { sequence: 3, time: 51 } } });
  fixtures.fetchRouteStops.mockResolvedValue({ orderedStops: { '0': ids }, stops: ids });
  fixtures.fetchTripPlan.mockImplementation(() => plan(target));
  function Probe() {
    const shown = type === 0 ? routes : new Map([['5', { ...routes.get('5')!, type }]]);
    result = useStopDepartures(target, shown, stops, now, { dataDir });
    return null;
  }
  root = createRoot(container);
  await act(async () => {
    root.render(<Probe />);
  });
  expect(result.departures).toHaveLength(1);
  return result.departures[0];
}

describe('arrival minutes of a vehicle several stops away', () => {
  it('ride the timetable from its next stop on', async () => {
    const seconds = await etaSeconds(
      async (target) => ({
        lines: [['5', 0, [0, 1, 2, 3], [[[4, 6, 2], [41]]]]],
        stops: ['a', 'b', target, 'end'],
      }),
      'with-plan'
    );
    // 630 m at 5 m/s, then 0.85 of the timetable's 6 minutes.
    expect(seconds).toBeGreaterThan(126 + 306 - 4);
    expect(seconds).toBeLessThan(126 + 306 + 4);
    expect(fixtures.fetchTripPlan).toHaveBeenCalledWith('day', 'with-plan');
  });

  it('wait for the timetabled start while the vehicle stands at its first stop', async () => {
    const seconds = await etaSeconds(
      async (target) => ({
        lines: [['5', 0, [0, 1, 2, 3], [[[4, 6, 2], [41]]]]],
        stops: ['a', 'b', target, 'end'],
      }),
      'waiting-plan',
      { latitude: 45, longitude: 15, speed: 0 }
    );
    // It is 00:36 and the run starts at 00:41: 5 minutes, then 0.85 of the timetable's 10.
    expect(seconds).toBeGreaterThan(300 + 510 - 4);
    expect(seconds).toBeLessThan(300 + 510 + 4);
  });

  it('say when they come from the timetable, so that they are rounded to the nearest', async () => {
    const plan = async (target: string): Promise<TripPlanFile> => ({
      lines: [['5', 0, [0, 1, 2, 3], [[[4, 6, 2], [41]]]]],
      stops: ['a', 'b', target, 'end'],
    });
    expect((await row(plan, 'flag-plan')).etaAlongRun).toBe(true);
    await act(async () => root.unmount());
    expect((await row(() => Promise.reject(new Error('offline')), 'flag-none')).etaAlongRun).toBe(
      false
    );
  });

  it('stay on the straight distance for a bus, whose pace on working days is not measured', async () => {
    const bus = await row(
      async (target) => ({
        lines: [['5', 0, [0, 1, 2, 3], [[[4, 6, 2], [41]]]]],
        stops: ['a', 'b', target, 'end'],
      }),
      'bus-plan',
      undefined,
      3
    );
    expect(bus.etaSeconds).toBeGreaterThan(280);
    expect(bus.etaSeconds).toBeLessThan(288);
    expect(bus.etaAlongRun).toBe(false);
    // A board without a tram has no use for the day's timetable file.
    expect(fixtures.fetchTripPlan).not.toHaveBeenCalledWith('day', 'bus-plan');
  });

  it('fall back to the straight distance when the day has no timetable file', async () => {
    const seconds = await etaSeconds(() => Promise.reject(new Error('offline')), 'no-plan');
    expect(seconds).toBeGreaterThan(280);
    expect(seconds).toBeLessThan(288);
  });

  it('fall back to the straight distance when the file does not know the run', async () => {
    const seconds = await etaSeconds(
      async (target) => ({
        lines: [['5', 0, [0, 1, 2, 3], [[[4, 6, 2], [99]]]]],
        stops: ['a', 'b', target, 'end'],
      }),
      'other-plan'
    );
    expect(seconds).toBeGreaterThan(280);
    expect(seconds).toBeLessThan(288);
  });
});
