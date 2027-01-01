import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop } from '../utils/gtfs';
import type { LineHabitsFile } from '../utils/lineHabits';

import { useStopDepartures } from './useStopDepartures';

const fixtures = vi.hoisted(() => ({
  fetchLineHabits: vi.fn(),
  fetchRouteActiveTrips: vi.fn(),
  fetchRouteStops: vi.fn(),
  fetchStopTimetable: vi.fn(),
  positions: new Map(),
}));
vi.mock('../utils/gtfs', async (original) => ({
  ...(await original<object>()),
  fetchLineHabits: fixtures.fetchLineHabits,
  fetchRouteActiveTrips: fixtures.fetchRouteActiveTrips,
  fetchRouteStops: fixtures.fetchRouteStops,
  fetchStopTimetable: fixtures.fetchStopTimetable,
}));
vi.mock('../stores/realtimeStore', () => ({
  useRealtimeStore: (select: (state: object) => unknown) =>
    select({ lastUpdate: null, tripUpdates: new Map(), vehiclePositions: fixtures.positions }),
}));
vi.mock('./useInitialData', () => ({
  useInitialData: () => ({ calendar: { '20261110': 'day' } }),
}));

// Tuesday 10 November 2026, 16:30. The bus is timetabled at our stop at 16:47.
const now = new Date(2026, 10, 10, 16, 30).getTime();
const routes = new Map<string, Route>([
  ['268', { id: '268', longName: 'Route 268', shortName: '268', type: 3 }],
]);
const habits: LineHabitsFile = {
  bands: [
    [4, 7],
    [7, 9],
    [9, 15],
    [15, 18],
    [18, 23],
    [23, 28],
  ],
  built: '2026-11-09',
  days: { sat: {}, sun: {}, work: { '268': [null, null, [0, 13], [10, 27], [0, 10], null] } },
};
const container = document.createElement('div');
let root: ReturnType<typeof createRoot>;
let result: ReturnType<typeof useStopDepartures>;
let testId = 0;

afterEach(async () => {
  if (root) await act(async () => root.unmount());
});

async function row(options: { vehicle?: boolean } = {}) {
  const target = `habits-${testId++}`;
  const dataDir = `habits-dir-${testId}`;
  const trip = `day_trip-${testId}`;
  const ids = ['a', 'b', target, 'end'];
  const stops = new Map<string, Stop>(
    ids.map((id, i) => [
      id,
      { code: id, id, lat: 45, locationType: 0, lon: 15 + i * 0.01, name: id, parentStation: null },
    ])
  );
  fixtures.positions = options.vehicle
    ? new Map([[trip, { latitude: 45, longitude: 15.002, routeId: '268', speed: 5 }]])
    : new Map();
  fixtures.fetchRouteActiveTrips.mockResolvedValue({
    trips: [{ direction: 0, headsign: 'End', id: trip, start: 16 * 60 + 20 }],
  });
  fixtures.fetchStopTimetable.mockResolvedValue({
    '268': { [trip]: { sequence: 3, time: 16 * 60 + 47 } },
  });
  fixtures.fetchRouteStops.mockResolvedValue({ orderedStops: { '0': ids }, stops: ids });
  function Probe() {
    result = useStopDepartures(target, routes, stops, now, { dataDir });
    return null;
  }
  root = createRoot(container);
  await act(async () => {
    root.render(<Probe />);
  });
  expect(result.departures).toHaveLength(1);
  return result.departures[0];
}

describe('a departure without a vehicle position', () => {
  it('carries the usual delay of its line at that time of day', async () => {
    fixtures.fetchLineHabits.mockResolvedValue(habits);
    expect((await row()).usualLateMinutes).toBe(10);
  });

  it('keeps its timetable time: the note does not move the row', async () => {
    fixtures.fetchLineHabits.mockResolvedValue(habits);
    const departure = await row();
    expect(departure.etaSeconds).toBe(17 * 60);
    expect(departure.adjustedMinutes).toBe(16 * 60 + 47);
  });

  it('says nothing when the line is usually under two minutes late', async () => {
    fixtures.fetchLineHabits.mockResolvedValue({
      ...habits,
      days: { ...habits.days, work: { '268': [null, null, null, [1, 12], null, null] } },
    });
    expect((await row()).usualLateMinutes).toBeNull();
  });

  it('says nothing when the delay file does not load', async () => {
    fixtures.fetchLineHabits.mockRejectedValue(new Error('offline'));
    expect((await row()).usualLateMinutes).toBeNull();
  });
});

describe('a departure with a vehicle position', () => {
  it('carries no usual delay: the vehicle itself says where it is', async () => {
    fixtures.fetchLineHabits.mockResolvedValue(habits);
    expect((await row({ vehicle: true })).usualLateMinutes).toBeNull();
  });
});
