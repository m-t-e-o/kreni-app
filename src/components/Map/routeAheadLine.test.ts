import type { Marker } from 'leaflet';

import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getVehicleAnimationTicker, VEHICLE_EASE_MS } from '../../hooks/vehicleAnimationTicker';
import { buildTripPath } from '../../utils/routeAhead';
import { createRouteAheadLine } from './routeAheadLine';

const LAT = 45.8;
const path = buildTripPath(undefined, [
  { lat: LAT, lon: 15.95 },
  { lat: LAT, lon: 15.96 },
  { lat: LAT, lon: 15.97 },
]);
const state = { color: '#2563eb', nextStopIndex: 1, path, underWay: true };

let now = 0;
let frame: FrameRequestCallback | null = null;
let map: L.Map;
let marker: Marker;
let markerId: number;
let line: ReturnType<typeof createRouteAheadLine>;

const element = () => document.querySelector<SVGPathElement>('path.route-ahead')!;
const isShown = () => element().classList.contains('route-ahead-shown');
/** Screen distance between where the line starts and where the marker is drawn. */
const gapToMarker = (lon: number) => {
  const [, x, y] = /^M(-?[\d.]+)[ ,](-?[\d.]+)/.exec(element().getAttribute('d')!)!;
  return map.latLngToLayerPoint([LAT, lon]).distanceTo([Number(x), Number(y)]);
};
const runFrame = (at: number) => {
  now = at;
  const callback = frame;
  frame = null;
  callback?.(now);
};

beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());

  const container = document.body.appendChild(document.createElement('div'));
  Object.defineProperties(container, {
    clientHeight: { value: 800 },
    clientWidth: { value: 400 },
  });
  map = L.map(container, { preferCanvas: true, zoomAnimation: false }).setView([LAT, 15.952], 16);
  marker = L.marker([LAT, 15.952]).addTo(map);
  const ticker = getVehicleAnimationTicker(map);
  markerId = ticker.register({ current: marker }, LAT, 15.952, 'trip');
  ticker.update(markerId, LAT, 15.952);
  line = createRouteAheadLine(map, 'trip');
  line.update(state);
});

afterEach(() => {
  line.remove();
  map.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('route ahead line', () => {
  it('draws on SVG in its own pane although the map prefers canvas', () => {
    expect(isShown()).toBe(true);
    expect(element().closest('.leaflet-pane')).toBe(map.getPane('routeAheadPane'));
    expect(map.getPane('routeAheadPane')!.querySelector('canvas')).toBeNull();
  });

  it('stays with the marker through its ease, on the same element', () => {
    const before = element();
    getVehicleAnimationTicker(map).update(markerId, LAT, 15.954);
    line.update(state);
    expect(gapToMarker(15.952)).toBeLessThanOrEqual(1);
    for (const t of [0.25, 0.5, 0.9, 1]) {
      runFrame(1000 + VEHICLE_EASE_MS * t);
      expect(gapToMarker(15.952 + 0.002 * t)).toBeLessThanOrEqual(1);
    }
    expect(element()).toBe(before);
  });

  it('rests when the vehicle is not under way, is off its route, or has arrived', () => {
    line.update({ ...state, underWay: false });
    expect(isShown()).toBe(false);
    line.update(state);
    expect(isShown()).toBe(true);

    const ticker = getVehicleAnimationTicker(map);
    now += 60_000;
    ticker.update(markerId, LAT + 0.003, 15.952);
    expect(isShown()).toBe(false);
    now += 60_000;
    ticker.update(markerId, LAT, 15.96999);
    line.update({ ...state, nextStopIndex: 2 });
    expect(isShown()).toBe(false);
  });

  it('steps aside while the map zooms and stays hidden far out', () => {
    map.fire('zoomstart');
    expect(isShown()).toBe(false);
    line.update(state);
    expect(isShown()).toBe(false);
    map.setZoom(17);
    expect(isShown()).toBe(true);
    expect(gapToMarker(15.952)).toBeLessThanOrEqual(1);
    map.setZoom(13);
    expect(isShown()).toBe(false);
  });

  it('leaves nothing behind', () => {
    line.remove();
    expect(document.querySelector('.route-ahead')).toBeNull();
    expect(map.getPane('routeAheadPane')!.childElementCount).toBe(0);
    expect(() => getVehicleAnimationTicker(map).update(markerId, LAT, 15.953)).not.toThrow();
  });
});
