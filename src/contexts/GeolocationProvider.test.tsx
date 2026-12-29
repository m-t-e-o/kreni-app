import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNavigationStore } from '../stores/navigationStore';
import { GeolocationProvider, useGeolocation } from './GeolocationProvider';

const geo = vi.hoisted(() => ({
  clearWatch: vi.fn(),
  fail: (() => {}) as (error: unknown) => void,
  fix: (() => {}) as (position: object) => void,
  watchPosition: vi.fn(),
}));
vi.mock('../utils/geolocation', async (original) => ({
  ...(await original<object>()),
  clearWatch: geo.clearWatch,
  isGeolocationAvailable: () => true,
  watchPosition: geo.watchPosition,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let state: ReturnType<typeof useGeolocation>;

function Probe() {
  const value = useGeolocation();
  useEffect(() => {
    state = value;
  });
  return null;
}

const tapLocate = () => act(async () => useNavigationStore.getState().onLocateClick?.());
const fix = () => act(async () => geo.fix({ coords: { latitude: 45.8, longitude: 15.98 } }));
const fail = (code: number) => act(async () => geo.fail({ code }));

beforeEach(async () => {
  vi.clearAllMocks();
  geo.watchPosition.mockImplementation(async (onPosition, onError) => {
    geo.fix = onPosition;
    geo.fail = onError;
    return 7;
  });
  container = document.createElement('div');
  root = createRoot(container);
  await act(async () =>
    root.render(
      <GeolocationProvider>
        <Probe />
      </GeolocationProvider>
    )
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  useNavigationStore.getState().setLocateWhileTracking(null);
});

describe('GeolocationProvider', () => {
  it('keeps the last position when the signal drops after a fix', async () => {
    await tapLocate();
    await fix();
    await fail(3);
    expect(state).toEqual({ locateError: null, userLocation: { lat: 45.8, lon: 15.98 } });
    expect(useNavigationStore.getState().isTracking).toBe(true);
    expect(geo.clearWatch).not.toHaveBeenCalled();
  });

  it('stops the watch when no fix ever came, so a retry does not add a second one', async () => {
    await tapLocate();
    await fail(3);
    expect(state.locateError).toBe('geolocation.unavailable');
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(useNavigationStore.getState().locating).toBe(false);
  });

  it('tells a blocked permission apart from a missing signal', async () => {
    await tapLocate();
    await fail(1);
    expect(state.locateError).toBe('geolocation.denied');
  });

  it('keeps tracking while the tap has something else to do', async () => {
    await tapLocate();
    await fix();
    const action = vi.fn();
    useNavigationStore.getState().setLocateWhileTracking(action);
    await tapLocate();
    expect(action).toHaveBeenCalledOnce();
    expect(useNavigationStore.getState().isTracking).toBe(true);

    useNavigationStore.getState().setLocateWhileTracking(null);
    await tapLocate();
    expect(useNavigationStore.getState().isTracking).toBe(false);
    expect(state.userLocation).toBeNull();
  });
});
