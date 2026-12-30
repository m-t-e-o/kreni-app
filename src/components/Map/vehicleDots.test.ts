import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AllVehiclePosition } from '../../utils/vehicles';

import { VEHICLE_EASE_MS } from '../../hooks/vehicleAnimationTicker';
import { VehicleDots } from './vehicleDots';

const vehicle = (tripId: string, lat: number, lon: number) =>
  ({ lat, lon, routeId: tripId, routeShortName: '6', routeType: 0, tripId }) as AllVehiclePosition;

const colors = { ink: '#fff', ofVehicle: () => '#00f', outline: '#fff' };
const [LAT, LON] = [45.8131, 15.9775];

let map: L.Map;
let dots: VehicleDots;
const onTap = vi.fn();

const drawn = () => {
  const found: L.CircleMarker[] = [];
  map.eachLayer((layer) => layer instanceof L.CircleMarker && found.push(layer));
  return found;
};

const start = (zoom: number) => {
  map = L.map(document.createElement('div'), {
    center: [LAT, LON],
    // jsdom has no canvas; where the dots are does not depend on it.
    renderer: L.svg(),
    zoom,
  });
  dots = new VehicleDots(map, colors, onTap);
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  dots.destroy();
  map.remove();
  onTap.mockReset();
  vi.useRealTimers();
});

describe('VehicleDots', () => {
  it('keeps one dot per vehicle and drops those that are gone', () => {
    start(12);
    dots.update([vehicle('a', LAT, LON), vehicle('b', LAT, LON + 0.01)]);
    expect(drawn()).toHaveLength(2);
    dots.update([vehicle('b', LAT, LON + 0.01)]);
    expect(drawn()).toHaveLength(1);
  });

  it('jumps to a new position far out and glides there closer in', () => {
    start(12);
    dots.update([vehicle('a', LAT, LON)]);
    dots.update([vehicle('a', LAT + 0.001, LON)]);
    expect(drawn()[0].getLatLng().lat).toBe(LAT + 0.001);
    dots.destroy();
    map.remove();

    start(14);
    dots.update([vehicle('a', LAT, LON)]);
    dots.update([vehicle('a', LAT + 0.001, LON)]);
    vi.advanceTimersByTime(VEHICLE_EASE_MS / 2);
    const halfway = drawn()[0].getLatLng().lat;
    expect(halfway).toBeGreaterThan(LAT + 0.0004);
    expect(halfway).toBeLessThan(LAT + 0.0006);
    vi.advanceTimersByTime(VEHICLE_EASE_MS);
    expect(drawn()[0].getLatLng().lat).toBe(LAT + 0.001);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tells a tap on one vehicle from a tap on several', () => {
    start(14);
    dots.update([vehicle('a', LAT, LON), vehicle('b', LAT, LON), vehicle('c', LAT, LON + 0.05)]);
    const tap = (lon: number, dx = 0) => {
      const latlng = L.latLng(LAT, lon);
      const containerPoint = map.latLngToContainerPoint(latlng).add([dx, 0]);
      map.fire('click', {
        containerPoint,
        latlng,
        originalEvent: { target: map.getContainer() },
      });
      return onTap.mock.lastCall?.[0].map((v: AllVehiclePosition) => v.tripId);
    };
    expect(tap(LON)).toEqual(['a', 'b']);
    // Just outside the dot still counts.
    expect(tap(LON + 0.05, 12)).toEqual(['c']);
    onTap.mockReset();
    expect(tap(LON + 0.02)).toBeUndefined();
  });
});
