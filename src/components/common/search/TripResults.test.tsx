import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlannedTrip } from '../../../hooks/useTripPlan';
import type { Route, Stop } from '../../../utils/gtfs';
import type { TripEnd } from '../../../utils/tripPlan';

import { TripResults } from './TripResults';

const approach = vi.hoisted(() => ({ stopsAway: null as null | number }));
vi.mock('../../../hooks/useTripApproach', () => ({ useTripApproach: () => approach.stopsAway }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'hr' },
    t: (key: string, opts?: object) => [key, ...Object.values(opts ?? {})].join(' '),
  }),
}));

const names = { a: 'Dubrava', b: 'Kvatrić', c: 'Ljubljanica', d: 'Ljubljanica jug', e: 'Jarun' };
const stopsById = new Map(
  Object.entries(names).map(([id, name]) => [id, { id, lat: 45.8, lon: 16, name } as Stop])
);
const route = (id: string, type: number) => ({ id, longName: id, shortName: id, type }) as Route;
const leg = (line: Route, parentStopIds: string[]) => ({
  directionKey: '0',
  fromIndex: 0,
  parentStopIds,
  route: line,
  toIndex: parentStopIds.length - 1,
});
const start = new Date().setHours(12, 0, 0, 0);
const ride = (from: number, to: number) => ({
  arrivalMs: start + to * 60_000,
  departureMs: start + from * 60_000,
  tripId: `${from}`,
});
const changing: PlannedTrip = {
  option: {
    cost: 0,
    legs: [leg(route('12', 0), ['a', 'b', 'c']), leg(route('113', 3), ['d', 'e'])],
    transferWalk: 3,
    walkFrom: 0,
    walkTo: 0,
  },
  time: { ...ride(15, 66), legs: [ride(15, 55), ride(60, 66)] },
};
const direct: PlannedTrip = {
  option: {
    cost: 0,
    legs: [leg(route('5', 0), ['b', 'e'])],
    transferWalk: 0,
    walkFrom: 0,
    walkTo: 0,
  },
  time: { ...ride(30, 70), legs: [ride(30, 70)] },
};
const end = { at: { lat: 45.8, lon: 16 }, exact: false, isUser: false, stops: new Map() };
const ends = {
  from: end as TripEnd,
  to: { ...end, at: { lat: 45.7, lon: 15.9 } } as TripEnd,
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const render = () =>
  act(() =>
    root.render(
      <TripResults
        ends={ends}
        loading={false}
        onOpenTrip={vi.fn()}
        stopsById={stopsById}
        trips={[changing, direct]}
      />
    )
  );
const headers = () => [...host.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')];
const open = () => headers().map((h) => h.getAttribute('aria-expanded') === 'true');

describe('trip results', () => {
  beforeEach(() => {
    approach.stopsAway = null;
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('opens the best trip and keeps one open at a time', () => {
    render();
    expect(open()).toEqual([true, false]);
    act(() => headers()[1].click());
    expect(open()).toEqual([false, true]);
    act(() => headers()[1].click());
    expect(open()).toEqual([false, false]);
  });

  it('lists every step, with the walk between two stops of a change', () => {
    render();
    const text = host.textContent ?? '';
    const order = [
      'Dubrava',
      'trip.towards Ljubljanica',
      'trip.minutes 40, trip.stops 2',
      'nearbyStops.walk 3',
      'trip.changeTowards Jarun',
      'trip.minutes 6, trip.stops 1',
    ].map((part) => text.indexOf(part));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('says where your vehicle is only when that is known', () => {
    render();
    expect(host.textContent).not.toContain('trip.vehicle');
    approach.stopsAway = 3;
    render();
    expect(host.textContent).toContain('trip.vehicleAway 3 trip.yourTram');
    approach.stopsAway = 0;
    render();
    expect(host.textContent).toContain('trip.vehicleHere');
  });
});
