import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StopDeparture } from '../../hooks/useStopDepartures';

import { DepartureCard } from './DepartureCard';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { count?: number }) =>
      vars?.count === undefined ? key : `${key} ${vars.count}`,
  }),
}));

/** Bus 268, timetabled 16:47, 17 minutes away, no vehicle position. */
const timetabled: StopDeparture = {
  adjustedMinutes: 16 * 60 + 47,
  confidence: 'scheduled',
  delaySeconds: null,
  distanceMeters: null,
  etaAlongRun: false,
  etaFromGpsSeconds: null,
  etaSeconds: 17 * 60,
  gpsArrivalMinutes: 16 * 60 + 47,
  gpsStale: false,
  hasGps: false,
  lat: null,
  lon: null,
  passedStop: false,
  realtimeSource: null,
  routeId: '268',
  routeLongName: 'Gl. kolodvor – Velika Gorica',
  routeShortName: '268',
  routeType: 3,
  scheduledMinutes: 16 * 60 + 47,
  stopsAway: null,
  tripDestinationName: 'Velika Gorica',
  tripId: 'trip',
  usualLateMinutes: null,
  vehicleId: null,
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = (departure: StopDeparture) =>
  act(async () => root.render(<DepartureCard departure={departure} />));

describe('a departure known only from the timetable', () => {
  it('says how late its line usually is, under the timetable time', async () => {
    await render({ ...timetabled, usualLateMinutes: 10 });
    expect(container.textContent).toContain('16:47');
    expect(container.textContent).toContain('timetableCard.usuallyLate 10');
  });

  it('shows the timetable time alone when the line is usually on time', async () => {
    await render(timetabled);
    expect(container.textContent).toContain('16:47');
    expect(container.textContent).not.toContain('timetableCard.usuallyLate');
  });

  it('prefers the note to the countdown when it is about to leave', async () => {
    await render({ ...timetabled, etaSeconds: 240, usualLateMinutes: 10 });
    expect(container.textContent).toContain('timetableCard.usuallyLate 10');
    expect(container.textContent).not.toContain('timetableCard.inMinutes');
  });
});
