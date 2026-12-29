import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNavigationStore } from '../stores/navigationStore';
import { useLocateWhileTracking } from './useLocateWhileTracking';

const openNearby = vi.fn();
let root: ReturnType<typeof createRoot>;

function Probe(props: { hasLocation: boolean; lineOpen: boolean; nearbyVisible: boolean }) {
  useLocateWhileTracking({ ...props, openNearby });
  return null;
}

/** Taps locate; false when nothing is registered, i.e. the tap stops tracking. */
function tap(lineOpen: boolean, nearbyVisible: boolean, hasLocation = true): boolean {
  act(() =>
    root.render(
      <Probe hasLocation={hasLocation} lineOpen={lineOpen} nearbyVisible={nearbyVisible} />
    )
  );
  const action = useNavigationStore.getState().onLocateWhileTracking;
  act(() => action?.());
  return action !== null;
}

beforeEach(() => {
  openNearby.mockClear();
  useNavigationStore.setState({ locateTrigger: 0, onLocateWhileTracking: null });
  root = createRoot(document.createElement('div'));
});
afterEach(() => act(() => root.unmount()));

const flights = () => useNavigationStore.getState().locateTrigger;

describe('useLocateWhileTracking', () => {
  it('only moves the map to the user while a line is open', () => {
    expect(tap(true, false)).toBe(true);
    expect(flights()).toBe(1);
    expect(openNearby).not.toHaveBeenCalled();
  });

  it('reopens the closed nearby card and moves the map', () => {
    expect(tap(false, false)).toBe(true);
    expect(flights()).toBe(1);
    expect(openNearby).toHaveBeenCalledOnce();
  });

  it('leaves the tap to stop tracking while the card is open or there is no location', () => {
    expect(tap(false, true)).toBe(false);
    expect(tap(true, false, false)).toBe(false);
    expect(flights()).toBe(0);
  });
});
