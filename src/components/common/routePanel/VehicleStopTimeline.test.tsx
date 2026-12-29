import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { VehicleStopPreview } from '../../../hooks/useVehicleStopPreview';

import { VehicleStopTimeline } from './VehicleStopTimeline';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { name?: string }) => (vars?.name ? `${key} ${vars.name}` : key),
  }),
}));

const stops = ['A', 'B', 'C', 'D'];

/** The itinerary of a vehicle heading for `stops[primary]`. */
function heading(primary: number, over: Partial<VehicleStopPreview> = {}): VehicleStopPreview {
  return {
    atStop: false,
    delayInfo: null,
    distanceMeters: null,
    primaryStopId: `id-${stops[primary]}`,
    primaryStopKey: `${primary}:id-${stops[primary]}`,
    primaryStopTime: '12:00',
    segmentProgress: null,
    stopDetail: stops[primary],
    stopLabel: '',
    terminus: null,
    upcomingStops: stops.slice(primary + 1).map((name, i) => ({
      final: false,
      key: `${primary + 1 + i}:id-${name}`,
      name,
      stopId: `id-${name}`,
      time: '12:00',
    })),
    ...over,
  };
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onStopClick = vi.fn();

beforeEach(() => {
  onStopClick.mockClear();
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

const render = (preview: VehicleStopPreview) =>
  act(async () =>
    root.render(
      <VehicleStopTimeline color="#000" gpsActive onStopClick={onStopClick} preview={preview} />
    )
  );
const liveButtons = () =>
  Array.from(container.querySelectorAll('button')).filter((b) => !b.closest('[inert]'));

describe('stops of the tracked vehicle', () => {
  it('opens the tapped stop, the one just left included', async () => {
    await render(
      heading(1, {
        terminus: { departsInSeconds: null, phase: 'departed', stopId: 'id-A', stopName: 'A' },
      })
    );
    for (const button of liveButtons()) button.click();
    expect(onStopClick.mock.calls.flat()).toEqual(['id-A', 'id-B', 'id-C', 'id-D']);
    expect(liveButtons()[1].getAttribute('aria-label')).toBe('routeBar.showStopAria B');
  });

  it('offers no button for a stop the app does not know', async () => {
    await render(heading(3, { primaryStopId: null }));
    expect(liveButtons()).toHaveLength(0);
  });

  it('keeps the exiting copy of a passed stop out of reach', async () => {
    HTMLElement.prototype.animate = vi.fn(() => ({})) as unknown as HTMLElement['animate'];
    await render(heading(0));
    const pressed = liveButtons()[0];
    await render(heading(1));

    expect(container.querySelectorAll('[inert] button')).toHaveLength(1);
    expect(liveButtons()).toHaveLength(3);
    // A press begun on the passed stop must not turn into a tap on the next one.
    expect(pressed.isConnected).toBe(false);
  });
});
