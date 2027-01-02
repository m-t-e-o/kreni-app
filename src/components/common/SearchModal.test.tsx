import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlacesIndex, Route, RouteParentStopsIndex, Stop } from '../../utils/gtfs';

import { useSettingsStore } from '../../stores/settingsStore';
import { SearchModal } from './SearchModal';

const lines: RouteParentStopsIndex = { '11': { '0': ['kv', 'ma'] }, '205': { '0': ['kv'] } };
const places: PlacesIndex = {
  districts: [{ aliases: [], name: 'Maksimir' }],
  neighbourhoods: [],
  places: [{ aliases: ['Kvatrić'], lat: 45.8, lon: 16, name: 'Tržnica', stops: ['kv'] }],
};

vi.mock('../../contexts/GTFSModeContext', () => ({ useGTFSMode: () => ({ dataDir: 'data' }) }));
vi.mock('../../hooks/useStopRoutes', () => ({
  useStopRoutes: () => ({ loading: false, routes: [] }),
}));
vi.mock('../../hooks/useStopTermini', () => ({
  useStopTermini: (stopId: string) => ({ loading: false, termini: [`kraj ${stopId}`] }),
}));
vi.mock('../../hooks/useBikeStations', () => ({ useBikesEnabled: () => false }));
vi.mock('../../utils/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('../../utils/gtfs', async (original) => ({
  ...(await original<typeof import('../../utils/gtfs')>()),
  fetchPlaces: () => Promise.resolve(places),
  fetchRouteParentStops: () => Promise.resolve(lines),
  // Line 11 runs Kvaternikov trg → Mašićeva one way and on to Črnomerec the other.
  fetchRouteStops: (routeId: string) =>
    Promise.resolve(
      routeId === '11'
        ? { orderedStops: { '0': ['kv_1', 'ma_1'], '1': ['ma_1', 'kv_2', 'cr_1'] }, stops: [] }
        : { orderedStops: { '0': ['kv_1', 'ma_1'] }, stops: [] }
    ),
  fetchStopTimetable: () => Promise.resolve({}),
}));
// The picture is a canvas, which the test browser does not draw.
vi.mock('./search/TramMap', () => ({ TramMap: () => <div data-testid="tram-map" /> }));
// The test browser has no ResizeObserver; the start screen measures its shortcuts with one.
vi.stubGlobal(
  'ResizeObserver',
  class {
    disconnect() {}
    observe() {}
  }
);
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values ? `${key} ${Object.values(values).join(' ')}` : key,
  }),
}));

const routes: Route[] = [
  { id: '11', longName: 'Črnomerec - Dubec', shortName: '11', type: 0 },
  { id: '205', longName: 'Kvaternikov trg - Markuševec', shortName: '205', type: 3 },
];
const stop = (id: string, name: string, parentStation: null | string, code = ''): Stop => ({
  code,
  id,
  lat: 45.8,
  locationType: parentStation ? 0 : 1,
  lon: 16,
  name,
  parentStation,
});
const stops = [
  stop('kv', 'Kvaternikov trg', null),
  stop('kv_1', 'Kvaternikov trg', 'kv', '1'),
  stop('kv_2', 'Kvaternikov trg', 'kv', '2'),
  stop('ma', 'Mašićeva', null),
  stop('ma_1', 'Mašićeva', 'ma', '1'),
  stop('cr_1', 'Črnomerec', 'cr', '1'),
];
const stopsById = new Map(stops.map((s) => [s.id, s]));

const onClose = vi.fn();
const onSelectRoute = vi.fn();
const onSelectStop = vi.fn();
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const open = async () => {
  await act(async () => {
    root.render(
      <SearchModal
        isOpen
        onClose={onClose}
        onSelectBikeStation={() => {}}
        onSelectRoute={onSelectRoute}
        onSelectStop={onSelectStop}
        routes={routes}
        stops={stops}
        stopsById={stopsById}
      />
    );
  });
};
const type = async (text: string) => {
  const input = container.querySelector('input')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setValue.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const rows = () => [...container.querySelectorAll('li')].map((li) => li.textContent);
const click = async (text: string) => {
  const target = [...container.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(text)
  );
  await act(async () => target!.click());
};

describe('SearchModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.setState({
      favouriteRouteIds: [],
      favouriteStopIds: [],
      recentRoutes: [],
      recentStops: [],
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens on the tram map with what was saved or opened last', async () => {
    useSettingsStore.setState({
      favouriteRouteIds: ['11'],
      recentStops: [{ id: 'ma_1', timestamp: 1 }],
    });
    await open();

    expect(container.querySelector('[data-testid="tram-map"]')).not.toBeNull();
    const shortcuts = container.querySelector('[role="group"]')!;
    expect([...shortcuts.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      '11',
      'Mašićeva',
    ]);

    await click('Mašićeva');
    expect(onSelectStop).toHaveBeenCalledWith('ma_1');
    expect(onClose).toHaveBeenCalled();
  });

  it('lists lines and stations together as soon as something is typed', async () => {
    await open();
    await type('kvat');

    expect(container.querySelector('[data-testid="tram-map"]')).toBeNull();
    expect(rows()).toEqual(['Kvaternikov trg11205', '205Kvaternikov trg - Markuševec']);

    await click('Markuševec');
    expect(onSelectRoute).toHaveBeenCalledWith('205', 3, 'A');
  });

  it('finds a station by the name of a place beside it and says which name matched', async () => {
    await open();
    await type('trznica');
    expect(rows()).toEqual(['Kvaternikov trgTržnica11205']);
  });

  it('asks which way at a station with several platforms, and opens the one picked', async () => {
    await open();
    await type('kvaternikov');
    await click('Kvaternikov trg');

    expect(onSelectStop).not.toHaveBeenCalled();
    const choice = container.querySelector('[role="group"]')!;
    expect(choice.getAttribute('aria-label')).toBe('search.pickDirection');
    // Each platform says which lines leave from it and where their run ends.
    expect([...choice.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      '11205Mašićeva',
      '11Črnomerec',
    ]);

    await click('Črnomerec');
    expect(onSelectStop).toHaveBeenCalledWith('kv_2');
  });

  it('opens a station with a single platform straight away', async () => {
    await open();
    await type('masic');
    await click('Mašićeva');
    expect(onSelectStop).toHaveBeenCalledWith('ma_1');
  });

  it('brings in only the rows that were not in sight before the last keystroke', async () => {
    // Twelve stations on one line each, listed by name: eight of them are in sight.
    const ids = Array.from({ length: 12 }, (_, k) => String(k + 1).padStart(2, '0'));
    const many = ids.flatMap((n) => [
      stop(`s${n}`, `Stan ${n}`, null),
      stop(`s${n}_1`, `Stan ${n}`, `s${n}`),
    ]);
    lines['11'] = { '0': ids.map((n) => `s${n}`) };
    await act(async () => {
      root.render(
        <SearchModal
          isOpen
          onClose={onClose}
          onSelectBikeStation={() => {}}
          onSelectRoute={onSelectRoute}
          onSelectStop={onSelectStop}
          routes={routes}
          stops={many}
          stopsById={new Map(many.map((s) => [s.id, s]))}
        />
      );
    });
    const row = (name: string) =>
      [...container.querySelectorAll('li')].find((li) => li.textContent?.startsWith(name));

    await type('stan');
    const tenth = row('Stan 10');
    expect(tenth?.className).toBe('search-row-in');

    // Was below the eighth row and has come up into sight: it comes in anew.
    await type('stan 1');
    expect(row('Stan 10')).not.toBe(tenth);
    expect(row('Stan 10')?.className).toBe('search-row-in');

    // Still in the list and was in sight: the very same row, so nothing plays again.
    await type('stan');
    const first = row('Stan 01');
    await type('stan 0');
    expect(row('Stan 01')).toBe(first);
    lines['11'] = { '0': ['kv', 'ma'] };
  });

  it('says so when nothing matches', async () => {
    await open();
    await type('xyz');
    expect(container.textContent).toContain('search.listNoResultsForQuery xyz');
  });
});
