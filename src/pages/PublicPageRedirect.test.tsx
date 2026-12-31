import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GlobalWelcomeWizard } from '../components/common/GlobalWelcomeWizard';
import { useUrlQueryParams } from '../hooks/useUrlQueryParams';
import { useNavigationStore } from '../stores/navigationStore';
import { useSettingsStore } from '../stores/settingsStore';
import { LinePageRedirect, StationPageRedirect } from './PublicPageRedirect';

const data = vi.hoisted(() => ({
  current: {} as { error: Error | null; loading: boolean; stops: object[] },
}));
vi.mock('../hooks/useInitialData', () => ({ useInitialData: () => data.current }));

const platform = {
  code: '1',
  id: '236_1',
  lat: 45.81,
  locationType: 0,
  lon: 15.99,
  name: 'Kvaternikov trg',
  parentStation: '1043',
};

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

function Address() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

/** The app's layout rewrites the address on every screen, which used to undo the redirects. */
function Layout() {
  useUrlQueryParams();
  return <Outlet />;
}

const address = () => container.querySelector('output')?.textContent;

const open = (path: string, extra?: React.ReactNode) =>
  act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Address />
        {extra ?? (
          <Routes>
            <Route element={<Layout />}>
              <Route element={null} path="/" />
              <Route element={<StationPageRedirect />} path="/stanica/:slug" />
              <Route element={<LinePageRedirect />} path="/linija/:line" />
              <Route element={<Navigate replace to="/" />} path="*" />
            </Route>
          </Routes>
        )}
      </MemoryRouter>
    );
  });

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  data.current = { error: null, loading: false, stops: [platform] };
  useNavigationStore.setState({ mapFlyToPending: null });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('station and line addresses in the app', () => {
  it('opens the station and moves the map to it', async () => {
    await open('/stanica/kvaternikov-trg');
    expect(address()).toBe('/?stop=236_1');
    expect(useNavigationStore.getState().mapFlyToPending).toMatchObject({ lat: 45.81, lng: 15.99 });
  });

  it('waits for the stops before deciding', async () => {
    data.current = { error: null, loading: true, stops: [] };
    await open('/stanica/kvaternikov-trg');
    expect(address()).toBe('/stanica/kvaternikov-trg');
  });

  it('falls back to the map for an unknown station or failed data', async () => {
    await open('/stanica/nema-je');
    expect(address()).toBe('/');
    expect(useNavigationStore.getState().mapFlyToPending).toBeNull();
  });

  it('opens the line', async () => {
    await open('/linija/11');
    expect(address()).toBe('/?route=11');
  });

  it('opens the map for an address it does not know', async () => {
    await open('/stanice');
    expect(address()).toBe('/');
  });
});

describe('finishing onboarding', () => {
  it('leaves Escape alone once it is over', async () => {
    useSettingsStore.setState({ globalOnboardingCompleted: true });
    await open('/settings', <GlobalWelcomeWizard />);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(address()).toBe('/settings');
  });

  const finishFrom = async (path: string) => {
    useSettingsStore.setState({ globalOnboardingCompleted: false });
    await open(path, <GlobalWelcomeWizard />);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(useSettingsStore.getState().globalOnboardingCompleted).toBe(true);
  };

  it.each(['/stanica/kvaternikov-trg', '/linija/11', '/?stop=236_1'])(
    'keeps what the visitor came for: %s',
    async (path) => {
      await finishFrom(path);
      expect(address()).toBe(path);
    }
  );

  it('still lands on the map from any other screen', async () => {
    await finishFrom('/cycling');
    expect(address()).toBe('/');
  });
});
