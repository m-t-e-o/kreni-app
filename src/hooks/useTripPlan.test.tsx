import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop } from '../utils/gtfs';

import { tripEnd } from '../utils/tripPlan';
import { useTripPlan } from './useTripPlan';

const data = vi.hoisted(() => ({
  calendar: { '20260601': 'mon', '20260602': 'tue' } as Record<string, string>,
  fetchTripPlan: vi.fn(),
}));
vi.mock('../utils/gtfs', async (original) => ({
  ...(await original<typeof import('../utils/gtfs')>()),
  fetchTripPlan: data.fetchTripPlan,
}));
vi.mock('./useInitialData', () => ({
  useInitialData: () => ({ calendar: data.calendar, loading: false }),
}));

const stops = ['a', 'b'].map((id) => ({ id, lat: 45.8, lon: 16, name: id }) as Stop);
const stopsById = new Map(stops.map((s) => [s.id, s]));
const routesById = new Map([['6', { id: '6', shortName: '6', type: 0 } as Route]]);
const [from, to] = stops.map((stop) =>
  tripEnd({ kind: 'stop', routes: [], stop }, stopsById, null)
);
/** Line 6 from a to b once a day, at this minute. */
const plan = (start: number) => ({
  lines: [['6', 0, [0, 1], [[[10], [start]]]]],
  stops: ['a', 'b'],
});

let root: ReturnType<typeof createRoot>;
let shown: Plan;
type Plan = ReturnType<typeof useTripPlan>;
interface ProbeProps {
  active: boolean;
  onPlan: (plan: Plan) => void;
  picked: boolean;
}
function Probe({ active, onPlan, picked }: ProbeProps) {
  const ends = picked ? [from, to] : [null, null];
  const plan = useTripPlan(active, ends[0], ends[1], routesById, stopsById, 'data');
  useEffect(() => {
    onPlan(plan);
  });
  return null;
}
const render = (active = true, picked = true) =>
  act(async () =>
    root.render(<Probe active={active} onPlan={(plan) => (shown = plan)} picked={picked} />)
  );
const loaded = () => data.fetchTripPlan.mock.calls.map(([service]) => service);

describe('the trip plan', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 5, 1, 12));
    data.fetchTripPlan
      .mockReset()
      .mockImplementation(async (service: string) => plan(service === 'mon' ? 750 : 400));
    root = createRoot(document.createElement('div'));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it('loads today and tomorrow as soon as the planner opens', async () => {
    await render(false, false);
    expect(loaded()).toEqual([]);
    await render(true, false);
    expect(loaded()).toEqual(['mon', 'tue']);
    await render();
    expect(shown.trips[0].time.departureMs).toBe(new Date(2026, 5, 1, 12, 30).getTime());
    expect(loaded()).toEqual(['mon', 'tue']);
  });

  it('moves on to the next departure as time passes', async () => {
    await render();
    await act(async () => vi.advanceTimersByTime(31 * 60_000));
    expect(shown.trips[0].time.departureMs).toBe(new Date(2026, 5, 2, 6, 40).getTime());
  });

  it('still knows the trips of the evening before after midnight', async () => {
    vi.setSystemTime(new Date(2026, 5, 2, 0, 20));
    data.fetchTripPlan.mockImplementation(async (service: string) =>
      plan(service === 'mon' ? 1470 : 400)
    );
    await render();
    expect(shown.trips[0].time.departureMs).toBe(new Date(2026, 5, 2, 0, 30).getTime());
  });

  it('says when the timetable did not load, and tries again when reopened', async () => {
    data.fetchTripPlan.mockRejectedValue(new Error('offline'));
    await render();
    expect(shown).toMatchObject({ failed: true, loading: false, trips: [] });
    data.fetchTripPlan.mockResolvedValue(plan(750));
    await render(false, false);
    await render();
    expect(shown.failed).toBe(false);
    expect(shown.trips).toHaveLength(1);
  });
});
