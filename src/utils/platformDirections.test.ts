import { describe, expect, it } from 'vitest';

import type { Route, Stop } from './gtfs';

import { platformChoices } from './platformDirections';

const route = (shortName: string, type = 0): Route => ({
  id: shortName,
  longName: shortName,
  shortName,
  type,
});
const platform = (id: string, name: string, routeType = 0): Stop => ({
  code: id.split('_')[1] ?? '',
  id,
  lat: 45.8,
  locationType: 0,
  lon: 16,
  name,
  parentStation: 'st',
  routeType,
});

// Kvaternikov trg in small: two tram platforms, a bus bay, and a bay where buses only arrive.
const east = platform('kv_1', 'Kvaternikov trg');
const west = platform('kv_2', 'Kvaternikov trg');
const bay = platform('kv_64', 'Kvaternikov trg', 3);
const arrivals = platform('kv_23', 'Kvaternikov trg', 3);
const others = [
  platform('dubec_1', 'Dubec'),
  platform('dubrava_1', 'Dubrava'),
  platform('crn_1', 'Črnomerec'),
  platform('lj_1', 'Ljubljanica'),
  platform('savski_1', 'Savski most'),
  platform('kaptol_1', 'Kaptol', 3),
  platform('sreb_1', 'Srebrnjak 10', 3),
  platform('mas_1', 'Mašićeva'),
];
const stopsById = new Map([east, west, bay, arrivals, ...others].map((s) => [s.id, s]));
const lines = [
  {
    orderedStops: { '0': ['crn_1', 'kv_1', 'mas_1', 'dubec_1'], '1': ['dubec_1', 'kv_2', 'crn_1'] },
    route: route('11'),
  },
  {
    orderedStops: { '0': ['savski_1', 'kv_1', 'dubec_1'], '1': ['dubec_1', 'kv_2', 'savski_1'] },
    route: route('4'),
  },
  {
    orderedStops: { '0': ['lj_1', 'kv_1', 'dubrava_1'], '1': ['dubrava_1', 'kv_2', 'lj_1'] },
    route: route('12'),
  },
  {
    orderedStops: { '0': ['kv_64', 'kaptol_1'], '1': ['kaptol_1', 'kv_23'] },
    route: route('201', 3),
  },
  { orderedStops: { '0': ['kv_64', 'sreb_1', 'kv_23'] }, route: route('207', 3) },
];
const choices = () => platformChoices([east, west, bay, arrivals], lines, stopsById);
const told = (choice: ReturnType<typeof choices>['departing'][number]) =>
  choice.directions.map(
    (d) =>
      `${d.routes.map((r) => r.shortName).join(' ')} → ${d.loopVia ? `loop via ${d.loopVia}` : d.place}`
  );

describe('which way each platform of a station goes', () => {
  it('puts every line beside the end of its run, lines and ends in number order', () => {
    const { departing } = choices();
    expect(told(departing.find((c) => c.stop.id === 'kv_1')!)).toEqual([
      '4 11 → Dubec',
      '12 → Dubrava',
    ]);
    expect(told(departing.find((c) => c.stop.id === 'kv_2')!)).toEqual([
      '4 → Savski most',
      '11 → Črnomerec',
      '12 → Ljubljanica',
    ]);
  });

  it('names a line that comes back to the same station by its next stop', () => {
    const { departing } = choices();
    expect(told(departing.find((c) => c.stop.id === 'kv_64')!)).toEqual([
      '201 → Kaptol',
      '207 → loop via Srebrnjak 10',
    ]);
  });

  it('sets apart the platforms where lines only end their run', () => {
    const { arriving, departing } = choices();
    expect(departing.map((c) => c.stop.id)).not.toContain('kv_23');
    expect(arriving.map((c) => [c.stop.id, c.routes.map((r) => r.shortName)])).toEqual([
      ['kv_23', ['201', '207']],
    ]);
  });

  it('lists trams before buses, the busier tram platform first', () => {
    const busier = platformChoices(
      [bay, west, east],
      [...lines, { orderedStops: { '0': ['kv_1', 'mas_1'] }, route: route('7') }],
      stopsById
    );
    expect(busier.departing.map((c) => c.stop.id)).toEqual(['kv_1', 'kv_2', 'kv_64']);
  });

  it('says which platforms no usual run of a line calls at, so they can be looked up', () => {
    const depot = platform('kv_9', 'Kvaternikov trg');
    const { arriving, departing, unlisted } = platformChoices([east, depot], lines, stopsById);
    expect(unlisted).toEqual([depot]);
    expect([...departing, ...arriving].map((c) => c.stop.id)).toEqual(['kv_1']);
  });
});
