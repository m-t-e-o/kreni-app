import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Route, Stop } from '../../utils/gtfs';

import { useSettingsStore } from '../../stores/settingsStore';
import { resolveFavourites } from '../../utils/favourites';
import { FavouritesModal } from './FavouritesModal';

vi.mock('../../contexts/GTFSModeContext', () => ({ useGTFSMode: () => ({ dataDir: 'data' }) }));
vi.mock('../../hooks/useStopRoutes', () => ({
  useStopRoutes: () => ({ loading: false, routes: [] }),
}));
vi.mock('../../hooks/useStopTermini', () => ({
  useStopTermini: () => ({ loading: false, termini: ['Dubec'] }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const routesById = new Map<string, Route>([
  ['11', { id: '11', longName: 'Črnomerec - Dubec', shortName: '11', type: 0 }],
]);
const stopsById = new Map<string, Stop>([
  [
    's1',
    {
      code: '1',
      id: 's1',
      lat: 45.8,
      locationType: 0,
      lon: 15.9,
      name: 'Kvaternikov trg',
      parentStation: null,
    },
  ],
]);

const onClose = vi.fn();
const onSelectRoute = vi.fn();
const onSelectStop = vi.fn();
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

function Harness() {
  const routeIds = useSettingsStore((s) => s.favouriteRouteIds);
  const stopIds = useSettingsStore((s) => s.favouriteStopIds);
  return (
    <FavouritesModal
      favourites={resolveFavourites(routeIds, stopIds, routesById, stopsById)}
      onClose={onClose}
      onSelectBikeStation={() => {}}
      onSelectRoute={onSelectRoute}
      onSelectStop={onSelectStop}
      routesById={routesById}
      stopsById={stopsById}
    />
  );
}

const button = (match: (b: HTMLButtonElement) => boolean) => {
  const found = [...container.querySelectorAll('button')].find(match);
  if (!found) throw new Error('button not found');
  return found;
};
const click = (match: (b: HTMLButtonElement) => boolean) => act(async () => button(match).click());

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useSettingsStore.setState({ favouriteRouteIds: ['11'], favouriteStopIds: ['s1'] });
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('FavouritesModal', () => {
  it('opens the tapped stop or line and closes', async () => {
    await click((b) => !!b.textContent?.includes('Kvaternikov trg'));
    expect(onSelectStop).toHaveBeenCalledWith('s1');
    await click((b) => !!b.textContent?.includes('Črnomerec - Dubec'));
    expect(onSelectRoute).toHaveBeenCalledWith('11', 0);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('drops a group with its last entry, and closes with the last favourite', async () => {
    const isStar = (b: HTMLButtonElement) => b.title === 'search.favouriteRemove';
    await click(isStar);
    expect(useSettingsStore.getState().favouriteStopIds).toEqual([]);
    expect(container.textContent).not.toContain('favouritesModal.stops');
    expect(onClose).not.toHaveBeenCalled();

    await click(isStar);
    expect(useSettingsStore.getState().favouriteRouteIds).toEqual([]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
