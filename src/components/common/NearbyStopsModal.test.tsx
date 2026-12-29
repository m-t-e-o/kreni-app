import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop } from '../../utils/gtfs';

import { useNearbyList } from '../../hooks/useNearbyList';
import { NearbyStopsModal } from './NearbyStopsModal';

const line = (id: string): Route => ({ id, longName: id, shortName: id, type: 0 });
const route = line('6');
/** Lines per platform where it matters; everywhere else line 6 stops. */
const linesAt = vi.hoisted(() => new Map<string, string[]>());

vi.mock('../../hooks/useSiblingPlatformRoutes', () => ({
  useSiblingPlatformRoutes: (ids: string[]) => ({
    loading: false,
    routeMap: new Map(ids.map((id) => [id, linesAt.get(id)?.map(line) ?? [route]])),
    terminusSet: new Set(['trg-arrivals']),
  }),
}));
vi.mock('../../hooks/useStopDepartures', () => ({
  useStopDepartures: () => ({ departures: [], error: null, loading: false }),
}));
vi.mock('../../hooks/useStopTermini', () => ({
  useStopTermini: (id: null | string) => ({ loading: false, termini: id ? [`to-${id}`] : [] }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { place?: string }) => (opts?.place ? `${key}:${opts.place}` : key),
  }),
}));

const here = { lat: 45.8, lon: 15.98 };
const platform = (id: string, steps: number, parent: string): Stop => ({
  code: id,
  id,
  lat: here.lat + steps * 0.0005,
  locationType: 0,
  lon: here.lon,
  name: parent,
  parentStation: parent,
});
const stops = [
  platform('trg-arrivals', 1, 'Trg'),
  platform('trg-east', 2, 'Trg'),
  platform('trg-west', 3, 'Trg'),
  platform('park-1', 6, 'Park'),
];

const onListExpandedChange = vi.fn();
const onSelectStop = vi.fn();
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      disconnect() {}
      observe() {}
    }
  );
  vi.clearAllMocks();
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  linesAt.clear();
  vi.unstubAllGlobals();
});

interface PageProps {
  listExpanded: boolean;
  location?: typeof here;
  platformStops?: Stop[];
  /** A stop is open over the card, which is unmounted meanwhile. */
  stopOpen?: boolean;
}

/** The card as the page holds it. */
function Page({
  listExpanded,
  location = here,
  platformStops = stops,
  stopOpen = false,
}: PageProps) {
  const list = useNearbyList(location, !stopOpen);
  if (stopOpen) return null;
  return (
    <NearbyStopsModal
      list={list}
      listExpanded={listExpanded}
      onClose={list.reset}
      onListExpandedChange={onListExpandedChange}
      onSelectStop={onSelectStop}
      routesById={new Map([[route.id, route]])}
      stops={platformStops}
      stopsById={new Map(platformStops.map((s) => [s.id, s]))}
    />
  );
}

const renderPage = (props: PageProps) => act(() => root.render(<Page {...props} />));

function render(listExpanded: boolean, platformStops = stops) {
  renderPage({ listExpanded, platformStops });
}

function tap(text: string) {
  const button = [...container.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(text)
  );
  if (!button) throw new Error(`No button containing ${text}`);
  act(() => button.click());
}

describe('NearbyStopsModal', () => {
  it('previews only the closest stop until expanded', () => {
    render(false);
    expect(container.textContent).toContain('Trg');
    expect(container.textContent).not.toContain('Park');
    tap('nearbyStops.moreStops');
    expect(onListExpandedChange).toHaveBeenCalledWith(true);

    render(true);
    expect(container.textContent).toContain('Park');
  });

  it('lists each direction and opens the one tapped', () => {
    render(false);
    tap('to-trg-west');
    expect(onSelectStop).toHaveBeenCalledWith('trg-west');
  });

  it('leaves out platforms where nobody can board', () => {
    render(false);
    expect(container.textContent).not.toContain('to-trg-arrivals');
    tap('Trg');
    expect(onSelectStop).toHaveBeenCalledWith('trg-east');
  });

  it('says so when nothing is in range', () => {
    render(false, []);
    expect(container.textContent).toContain('nearbyStops.empty');
  });
});

describe('a terminal with many platforms', () => {
  it('names every departing line in the header, also of the platforms not shown', () => {
    const terminal = Array.from({ length: 6 }, (_, i) => platform(`t${i}`, 1 + i, 'Terminal'));
    ['2', '146', '11', '6', '11', '109'].forEach((id, i) => linesAt.set(`t${i}`, [id]));
    render(true, terminal);

    const [header, ...rows] = container.querySelectorAll('li > button');
    const badges = [...header.querySelectorAll('.badge')].map((b) => b.textContent);
    expect(badges).toEqual(['2', '6', '11', '109', '146']);
    expect(rows.map((r) => r.textContent).join()).not.toContain('to-t2');
  });
});

describe('returning from a stop', () => {
  const many = Array.from({ length: 12 }, (_, i) => [
    platform(`s${i}-a`, 1 + i, `Stop ${i}`),
    platform(`s${i}-b`, 1.2 + i, `Stop ${i}`),
    platform(`s${i}-c`, 1.4 + i, `Stop ${i}`),
  ]).flat();
  const page = (props: Partial<PageProps> = {}) =>
    renderPage({ listExpanded: true, platformStops: many, ...props });
  const stations = () => container.querySelectorAll('li').length;
  const scroller = () => {
    const element = container.querySelector('ul')?.parentElement;
    if (!element) throw new Error('No list');
    return element;
  };

  function unfold() {
    page();
    expect(stations()).toBe(4);
    tap('nearbyStops.moreStops');
    tap('nearbyStops.morePlatforms');
    expect(stations()).toBe(12);
    act(() => {
      scroller().scrollTop = 240;
      scroller().dispatchEvent(new Event('scroll', { bubbles: true }));
    });
  }

  it('finds the list as it was left', () => {
    unfold();
    page({ stopOpen: true });
    page();
    expect(stations()).toBe(12);
    expect(container.textContent).toContain('to-s0-c');
    expect(scroller().scrollTop).toBe(240);
  });

  it('starts folded when the user has walked on meanwhile', () => {
    const location = { lat: here.lat + 0.001, lon: here.lon };
    unfold();
    page({ location, stopOpen: true });
    page({ location });
    expect(stations()).toBe(4);
    expect(scroller().scrollTop).toBe(0);
  });

  it('starts folded after the card was closed', () => {
    unfold();
    const close = container.querySelector<HTMLButtonElement>('[aria-label="common.close"]');
    act(() => close?.click());
    page({ stopOpen: true });
    page();
    expect(stations()).toBe(4);
    expect(scroller().scrollTop).toBe(0);
  });
});
