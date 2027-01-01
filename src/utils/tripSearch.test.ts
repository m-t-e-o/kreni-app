import { describe, expect, it } from 'vitest';

import type { Route, Stop, TripPlanFile } from './gtfs';

import { tripEnd } from './tripPlan';
import { buildTripNetwork, findTrips, tripIdOf } from './tripSearch';

// A street running east; 0.01° of longitude is about 775 m. Every station has
// one platform, "x1" for the station "x".
const station = (id: string, east: number, lat = 45.8): Stop[] => [
  { id, lat, locationType: 1, lon: 16 + east / 100, name: id } as Stop,
  { id: `${id}1`, lat, locationType: 0, lon: 16 + east / 100, name: id, parentStation: id } as Stop,
];
const stops = [
  station('rub', 0),
  station('kvart', 1),
  station('hub', 5),
  station('hubPreko', 5.1),
  station('skola', 9),
  station('jug', 5, 45.77),
  station('selo', 5, 45.7),
].flat();
const stopsById = new Map(stops.map((s) => [s.id, s]));
const routesById = new Map(
  ['1', '2', '3', '4'].map((id) => [id, { id, longName: id, shortName: id, type: 0 } as Route])
);

type Line = [route: string, stops: string[], gaps: number[], starts: number[]];
/** Packs lines the way the build does: starts as steps, stops as positions in one list. */
const plan = (...lines: Line[]): TripPlanFile => {
  const ids = [...new Set(lines.flatMap(([, calls]) => calls))].sort();
  return {
    lines: lines.map(([route, calls, gaps, starts]) => [
      route,
      0,
      calls.map((id) => ids.indexOf(id)),
      [[gaps, starts.map((s, i) => s - (starts[i - 1] ?? 0))]],
    ]),
    stops: ids.map((id) => `${id}1`),
  };
};
const midnight = new Date(2026, 5, 1).getTime();
const at = (minute: number) => midnight + minute * 60_000;
const stopEnd = (id: string) => {
  const stop = stopsById.get(id);
  if (!stop) throw new Error(`no stop ${id}`);
  return tripEnd({ kind: 'stop', routes: [], stop }, stopsById, null);
};
const search = (
  file: TripPlanFile,
  from: ReturnType<typeof tripEnd>,
  to: ReturnType<typeof tripEnd>,
  minute = 600
) =>
  findTrips(
    buildTripNetwork([{ midnightMs: midnight, plan: file, serviceId: 'W' }], routesById, stopsById),
    from,
    to,
    at(minute)
  );
/** "line from>to minute-minute" for every ride, with the walk before it. */
const rides = (trip: ReturnType<typeof search>[number]) =>
  trip.option.legs.map((leg, i) => {
    const { arrivalMs, departureMs } = trip.time.legs[i];
    const [on, off] = [departureMs, arrivalMs].map((ms) => (ms - midnight) / 60_000);
    const walk = leg.walkBefore ? `walk ${leg.walkBefore}, ` : '';
    return `${walk}${leg.route.id} ${leg.parentStopIds[leg.fromIndex]}>${leg.parentStopIds[leg.toIndex]} ${on}-${off}`;
  });

describe('trip search', () => {
  it('takes the next direct ride, and offers the line after it too', () => {
    const file = plan(
      ['1', ['rub', 'kvart', 'skola'], [2, 18], [590, 610, 630]],
      ['2', ['kvart', 'skola'], [20], [625]]
    );
    expect(search(file, stopEnd('kvart'), stopEnd('skola')).map(rides)).toEqual([
      ['1 kvart>skola 612-630'],
      ['2 kvart>skola 625-645'],
    ]);
  });

  it('changes across the street, with time to walk there', () => {
    const file = plan(
      ['2', ['kvart', 'hub'], [10], [610]],
      // The first one leaves before the change is made.
      ['3', ['hubPreko', 'jug'], [10], [622, 640]]
    );
    const [trip] = search(file, stopEnd('kvart'), stopEnd('jug'));
    expect(rides(trip)).toEqual(['2 kvart>hub 610-620', 'walk 2, 3 hubPreko>jug 640-650']);
  });

  it('leaves as late as the change allows instead of waiting there', () => {
    const file = plan(
      ['2', ['kvart', 'hub'], [10], [610, 625]],
      ['3', ['hub', 'jug'], [10], [640]]
    );
    const trips = search(file, stopEnd('kvart'), stopEnd('jug'));
    expect(trips.map(rides)).toEqual([['2 kvart>hub 625-635', '3 hub>jug 640-650']]);
  });

  it('looks at slower runs of the line too before it makes anyone wait', () => {
    // Ten runs, each at a pace of its own, all in time for the same tram.
    const runs = Array.from({ length: 10 }, (_, i): Line => {
      return ['2', ['kvart', 'hub'], [10 + i], [610 + i * 10]];
    });
    const file = plan(...runs, ['3', ['hub', 'jug'], [10], [800]]);
    const trips = search(file, stopEnd('kvart'), stopEnd('jug'));
    expect(trips.map(rides)).toEqual([['2 kvart>hub 700-719', '3 hub>jug 800-810']]);
  });

  it('finds a trip with two changes', () => {
    const file = plan(
      ['2', ['kvart', 'hub'], [10], [610]],
      ['3', ['hub', 'jug'], [10], [625]],
      ['4', ['jug', 'selo'], [10], [640]]
    );
    const [trip] = search(file, stopEnd('kvart'), stopEnd('selo'));
    expect(trip.option.legs.map((l) => l.route.id)).toEqual(['2', '3', '4']);
    expect(trip.time.arrivalMs).toBe(at(650));
  });

  it('keeps a slower ride without a change next to a faster one with it', () => {
    const file = plan(
      ['1', ['kvart', 'jug'], [60], [605]],
      ['2', ['kvart', 'hub'], [10], [605]],
      ['3', ['hub', 'jug'], [10], [620]]
    );
    const lines = search(file, stopEnd('kvart'), stopEnd('jug')).map((t) =>
      t.option.legs.map((l) => l.route.id).join('-')
    );
    expect(lines).toEqual(['2-3', '1']);
  });

  it('does not send anyone far on foot to save a minute', () => {
    const area = tripEnd(
      {
        district: 'D',
        homeCount: 1,
        kind: 'neighbourhood',
        name: 'kvart',
        stopIds: ['kvart', 'rub'],
      },
      stopsById,
      null
    );
    const file = plan(['1', ['rub', 'skola'], [20], [605]], ['2', ['kvart', 'skola'], [20], [607]]);
    const [trip] = search(file, area, stopEnd('skola'));
    expect(rides(trip)).toEqual(['2 kvart>skola 607-627']);
  });

  it('gives the user time to walk to the first stop', () => {
    const here = tripEnd(
      { kind: 'location', near: { lat: 45.8, lon: 16 }, stopIds: ['kvart'] },
      stopsById,
      null
    );
    const file = plan(['1', ['kvart', 'skola'], [20], [605, 630]]);
    const [trip] = search(file, here, stopEnd('skola'));
    expect(trip.option.walkFrom).toBeGreaterThan(5);
    expect(rides(trip)).toEqual(['1 kvart>skola 630-650']);
  });

  it('rides on after midnight and into the next day', () => {
    const night = plan(['1', ['kvart', 'skola'], [20], [1450]]);
    const morning = plan(['2', ['kvart', 'skola'], [20], [300]]);
    const network = buildTripNetwork(
      [
        { midnightMs: midnight, plan: night, serviceId: 'W' },
        { midnightMs: at(1440), plan: morning, serviceId: 'S' },
      ],
      routesById,
      stopsById
    );
    const from = stopEnd('kvart');
    const to = stopEnd('skola');
    expect(rides(findTrips(network, from, to, at(1445))[0])).toEqual(['1 kvart>skola 1450-1470']);
    const [next] = findTrips(network, from, to, at(1455));
    expect(rides(next)).toEqual(['2 kvart>skola 1740-1760']);
    expect(next.time.legs[0]).toMatchObject({ off: 320, on: 300, serviceId: 'S' });
  });

  it('finds nothing where no line goes', () => {
    const file = plan(['1', ['kvart', 'skola'], [20], [610]]);
    expect(search(file, stopEnd('skola'), stopEnd('kvart'))).toEqual([]);
  });

  it('knows which trip of the timetable a ride is, to find its vehicle', () => {
    const file = plan(['1', ['rub', 'kvart', 'skola'], [2, 18], [610]]);
    const [trip] = search(file, stopEnd('kvart'), stopEnd('skola'));
    const calls = (start: number, platform = 'kvart1'): [string, number, number][] => [
      ['rub1', 1, start],
      [platform, 2, start + 2],
      ['skola1', 3, start + 20],
    ];
    const timetable = {
      S_1: calls(610),
      W_1: calls(600),
      W_2: calls(610, 'kvart2'),
      W_3: calls(610),
    };
    expect(tripIdOf(timetable, trip.option.legs[0], trip.time.legs[0])).toBe('W_3');
    expect(tripIdOf({}, trip.option.legs[0], trip.time.legs[0])).toBeNull();
  });
});
