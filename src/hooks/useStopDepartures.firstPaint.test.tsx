/** The first board shown has to be the settled one: no row that the next render takes away. */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop } from '../utils/gtfs';

import { useInitialData } from './useInitialData';
import { useStopDepartures } from './useStopDepartures';

const fixtures = vi.hoisted(() => ({
  checkCacheVersion: vi.fn(),
  fetchInitialData: vi.fn(),
  fetchRouteActiveTrips: vi.fn(),
  fetchRouteStops: vi.fn(),
  fetchStopTimetable: vi.fn(),
  positions: new Map<string, object>(),
}));
vi.mock('../stores/dataCache', async (original) => ({
  ...(await original<object>()),
  checkCacheVersion: fixtures.checkCacheVersion,
}));
vi.mock('../utils/gtfs', async (original) => ({
  ...(await original<object>()),
  fetchInitialData: fixtures.fetchInitialData,
  fetchRouteActiveTrips: fixtures.fetchRouteActiveTrips,
  fetchRouteStops: fixtures.fetchRouteStops,
  fetchStopTimetable: fixtures.fetchStopTimetable,
}));
vi.mock('../stores/realtimeStore', () => ({
  useRealtimeStore: (select: (state: object) => unknown) =>
    select({ lastUpdate: null, tripUpdates: new Map(), vehiclePositions: fixtures.positions }),
}));

const now = new Date(2026, 10, 10, 12, 0).getTime();
const routes = new Map<string, Route>(
  ['5', '7'].map((id) => [id, { id, longName: id, shortName: id, type: 0 }])
);
const stops = new Map<string, Stop>(
  ['a', 'b', 'c'].map((id, i) => [
    id,
    {
      code: id,
      id,
      lat: 45,
      locationType: 0,
      lon: 15 + i * 0.01,
      name: id,
      parentStation: null,
    },
  ])
);
const initialData = { calendar: { '20261110': 'today' }, routes: [], stops: [] };

/** Every board that was on screen, in order: null for the placeholder, else its trips. */
let painted: (null | string[])[];
let root: ReturnType<typeof createRoot>;
let dataDir: string;
let testId = 0;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function Probe() {
  const { departures, loading } = useStopDepartures('b', routes, stops, now, { dataDir });
  painted.push(loading ? null : departures.map((d) => d.tripId));
  return null;
}

const render = () => act(async () => root.render(<Probe />));
const boards = () => painted.filter((board) => board !== null);
const gps = (routeId: string) => ({ latitude: 45, longitude: 15.005, routeId, speed: 5 });

beforeEach(() => {
  // The calendar is remembered per data directory, so each test gets its own.
  dataDir = `data-${testId++}`;
  painted = [];
  fixtures.positions = new Map();
  fixtures.checkCacheVersion.mockResolvedValue(undefined);
  fixtures.fetchInitialData.mockResolvedValue(initialData);
  fixtures.fetchRouteStops.mockResolvedValue({ orderedStops: { '0': ['a', 'b', 'c'] } });
  fixtures.fetchStopTimetable.mockResolvedValue({
    '5': { other_1: { time: 725 }, today_1: { time: 730 } },
    '7': { today_2: { time: 740 } },
  });
  fixtures.fetchRouteActiveTrips.mockResolvedValue({ trips: [] });
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe('first paint of a stop board', () => {
  it('never shows trips of another service day while the calendar loads', async () => {
    const manifest = deferred<void>();
    fixtures.checkCacheVersion.mockReturnValue(manifest.promise);
    await render();
    expect(boards()).toEqual([]);

    await act(async () => manifest.resolve());
    expect(boards().length).toBeGreaterThan(0);
    for (const board of boards()) expect(board).toEqual(['today_1', 'today_2']);
  });

  it('does not wait for the network again once a calendar was loaded', async () => {
    function Page() {
      useInitialData({ dataDir });
      return null;
    }
    await act(async () => root.render(<Page />));
    fixtures.checkCacheVersion.mockReturnValue(new Promise(() => {}));
    await render();
    expect(boards().at(-1)).toEqual(['today_1', 'today_2']);
  });

  it('waits for the trip details of its live vehicles', async () => {
    const trips = deferred<object>();
    fixtures.positions = new Map([['today_1', gps('5')]]);
    fixtures.fetchRouteActiveTrips.mockReturnValue(trips.promise);
    await render();
    expect(boards()).toEqual([]);

    await act(async () => trips.resolve({ trips: [] }));
    expect(boards().at(-1)).toEqual(['today_1', 'today_2']);
  });

  it('shows the board anyway when the trip details do not come', async () => {
    vi.useFakeTimers({ toFake: ['clearTimeout', 'setTimeout'] });
    fixtures.positions = new Map([['today_1', gps('5')]]);
    fixtures.fetchRouteActiveTrips.mockReturnValue(new Promise(() => {}));
    await render();
    expect(boards()).toEqual([]);
    await act(async () => vi.advanceTimersByTime(2000));
    expect(boards().at(-1)).toEqual(['today_1', 'today_2']);
  });

  it('does not go back to the placeholder when another line gets a live vehicle', async () => {
    fixtures.positions = new Map([['today_1', gps('5')]]);
    await render();
    painted = [];
    fixtures.positions = new Map([
      ['today_1', gps('5')],
      ['today_2', gps('7')],
    ]);
    fixtures.fetchRouteActiveTrips.mockReturnValue(new Promise(() => {}));
    await render();
    expect(painted.length).toBeGreaterThan(0);
    expect(painted).not.toContain(null);
  });
});
