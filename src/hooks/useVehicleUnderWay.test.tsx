import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { VehicleStopPreview, VehicleTerminus } from './useVehicleStopPreview';

import { useVehicleUnderWay } from './useVehicleUnderWay';
import { VEHICLE_EASE_MS } from './vehicleAnimationTicker';

const travelling = {
  atStop: false,
  primaryStopKey: '1:b',
  serviceState: 'approaching',
  stopDetail: 'B',
  terminus: null,
  upcomingStops: [{ final: true, key: '2:c', name: 'C', stopId: 'c', time: '12:00' }],
} as unknown as VehicleStopPreview;
const inPhase = (phase: VehicleTerminus['phase']) =>
  ({ ...travelling, terminus: { phase } }) as VehicleStopPreview;

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;
function Probe({ preview }: { preview: null | VehicleStopPreview }) {
  return <>{String(useVehicleUnderWay(preview))}</>;
}
const underWay = () => container.textContent === 'true';
const show = async (preview: null | VehicleStopPreview) => {
  await act(async () => root.render(<Probe preview={preview} />));
  return underWay();
};

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe('useVehicleUnderWay', () => {
  it('is true between stops, leaving the first and approaching the last', async () => {
    expect(await show(travelling)).toBe(true);
    expect(await show(inPhase('departed'))).toBe(true);
    expect(await show({ ...inPhase('finalApproach'), upcomingStops: [] })).toBe(true);
  });

  it('is false without a position worth trusting', async () => {
    expect(await show(null)).toBe(false);
    for (const serviceState of ['stale', 'pending', 'stationary'] as const) {
      expect(await show({ ...travelling, serviceState })).toBe(false);
    }
  });

  it('is false while waiting to depart and once the trip is over', async () => {
    for (const phase of ['boarding', 'layover', 'ended'] as const) {
      expect(await show(inPhase(phase))).toBe(false);
    }
  });

  it('is false at once for a vehicle first seen standing at a stop', async () => {
    expect(await show({ ...travelling, atStop: true })).toBe(false);
  });

  it('lasts until the marker has eased up to the stop', async () => {
    await show(travelling);
    expect(await show({ ...travelling, atStop: true })).toBe(true);
    await act(async () => vi.advanceTimersByTime(VEHICLE_EASE_MS));
    expect(underWay()).toBe(false);
    expect(await show(travelling)).toBe(true);
  });
});
