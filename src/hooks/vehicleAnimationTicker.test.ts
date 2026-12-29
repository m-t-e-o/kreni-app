import type { Map as LeafletMap, Marker as LeafletMarker } from 'leaflet';

import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getVehicleAnimationTicker } from './vehicleAnimationTicker';

/** A 400×800 px map where one degree is 1000 px and (0, 0) is the top-left corner. */
function fakeMap(zoom: number): LeafletMap {
  const toPoint = ([lat, lon]: [number, number]) => L.point(lon * 1000, -lat * 1000);
  return {
    getSize: () => L.point(400, 800),
    getZoom: () => zoom,
    latLngToContainerPoint: toPoint,
    project: toPoint,
  } as unknown as LeafletMap;
}

/** Moves a vehicle between two fixes; returns whether it eases there and the marker's calls. */
function move(zoom: number, from: [number, number], to: [number, number]) {
  const ticker = getVehicleAnimationTicker(fakeMap(zoom));
  const setLatLng = vi.fn();
  const marker = { getElement: () => undefined, setLatLng } as unknown as LeafletMarker;
  const id = ticker.register({ current: marker }, ...from);
  ticker.update(id, ...from);
  ticker.update(id, ...to);
  return { eases: ticker.easeTowards(...to, 0) !== null, setLatLng };
}

describe('vehicleAnimationTicker', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1)
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('eases an on-screen vehicle from zoom 15', () => {
    expect(move(15, [-0.1, 0.1], [-0.11, 0.1]).eases).toBe(true);
  });

  it('snaps when zoomed out further', () => {
    const { eases, setLatLng } = move(14, [-0.1, 0.1], [-0.11, 0.1]);
    expect(eases).toBe(false);
    expect(setLatLng).toHaveBeenLastCalledWith([-0.11, 0.1]);
  });

  it('snaps a move that is entirely off screen, without starting a frame loop', () => {
    const { eases, setLatLng } = move(15, [-0.1, 0.6], [-0.11, 0.6]);
    expect(eases).toBe(false);
    expect(setLatLng).toHaveBeenLastCalledWith([-0.11, 0.6]);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it('eases a vehicle entering or leaving the screen', () => {
    expect(move(15, [-0.1, 0.45], [-0.1, 0.39]).eases).toBe(true);
    expect(move(15, [-0.1, 0.39], [-0.1, 0.45]).eases).toBe(true);
  });
});
