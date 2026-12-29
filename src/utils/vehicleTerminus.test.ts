import { describe, expect, it } from 'vitest';

import { computeVehicleStopProgress } from './vehicles';
import { type TerminusInput, type TerminusStop, vehicleTerminusPhase } from './vehicleTerminus';

/** A point `north`/`east` metres from an arbitrary spot in Zagreb. */
function at(north: number, east = 0): TerminusStop {
  return { lat: 45.8 + north / 111_195, lon: 15.97 + east / 77_520 };
}

const MIN = 60;

/**
 * A straight 5-stop trip heading north, 500 m between stops. Both ends are big
 * terminals: other lines' platforms stand 100 m to the side of this trip's own.
 */
const stops = [at(0), at(500), at(1000), at(1500), at(2000)];
const originTerminal = [stops[0], at(0, 100), at(-40, 60), at(30, 110)];
const endTerminal = [stops[4], at(2000, 100), at(2060, 60)];

function phase(
  position: TerminusStop,
  clock: { endIn?: number; startIn: number; still?: number },
  trip: { platforms?: Map<TerminusStop, TerminusStop[]>; stops: TerminusStop[] } = { stops }
) {
  const platforms =
    trip.platforms ??
    new Map([
      [stops[0], originTerminal],
      [stops[4], endTerminal],
    ]);
  const input: TerminusInput = {
    endInSeconds: clock.endIn ?? clock.startIn + 20 * MIN,
    lat: position.lat,
    lon: position.lon,
    platformsOf: (stop) => platforms.get(stop) ?? [stop],
    progress: computeVehicleStopProgress(position.lat, position.lon, trip.stops),
    startInSeconds: clock.startIn,
    stationarySeconds: clock.still ?? 0,
    stops: trip.stops,
  };
  return vehicleTerminusPhase(input);
}

describe('waiting to leave the first stop', () => {
  it('is boarding when it stands at its own stop before departure time', () => {
    expect(phase(at(3, 2), { startIn: 4 * MIN, still: 360 })).toBe('boarding');
  });

  it('is on layover when it stands by another line’s platform in the same terminal', () => {
    // 100 m from its own stop, 9 m from a neighbouring platform.
    expect(phase(at(5, 92), { startIn: 4 * MIN, still: 300 })).toBe('layover');
  });

  it('is on layover in the turning loop behind the terminal', () => {
    // 150 m from its own stop, ~80 m from the nearest platform of the station.
    expect(phase(at(-110, 100), { startIn: 12 * MIN, still: 90 })).toBe('layover');
  });

  it('is still waiting when it is a few minutes overdue', () => {
    expect(phase(at(3, 2), { startIn: -3 * MIN, still: 500 })).toBe('boarding');
  });

  it('says nothing about a vehicle parked there on a trip from hours ago', () => {
    expect(phase(at(3, 2), { startIn: -14 * 60 * MIN, still: 500 })).toBeNull();
  });

  it('counts a vehicle held just short of its first stop, off any station', () => {
    const lonely = new Map<TerminusStop, TerminusStop[]>();
    expect(
      phase(at(-200, 20), { startIn: 5 * MIN, still: 120 }, { platforms: lonely, stops })
    ).toBe('layover');
    expect(
      phase(at(-450, 20), { startIn: 5 * MIN, still: 120 }, { platforms: lonely, stops })
    ).toBe(null);
  });
});

describe('leaving the first stop', () => {
  it('has departed once it moves forward off its stop at departure time', () => {
    // 80 m up the line, still within reach of the terminal's other platforms.
    expect(phase(at(80, 5), { startIn: -48, still: 0 })).toBe('departed');
  });

  it('has not departed when it merely stands ahead of its stop before time', () => {
    expect(phase(at(80, 60), { startIn: 9 * MIN, still: 354 })).toBe('layover');
  });

  it('has not departed when it moves about the terminal well before time', () => {
    expect(phase(at(60, 70), { startIn: 9 * MIN, still: 0 })).toBe('layover');
  });

  it('stays departed while held at a red light on the first stretch', () => {
    expect(phase(at(300, 3), { startIn: -2 * MIN, still: 70 })).toBe('departed');
  });

  it('is an ordinary vehicle again from the second stop on', () => {
    expect(phase(at(620, 3), { startIn: -4 * MIN })).toBeNull();
  });

  it('does not call a stale trip on the first stretch a departure', () => {
    expect(phase(at(150, 140), { startIn: -14 * 60 * MIN, still: 400 })).toBeNull();
  });
});

describe('reaching the last stop', () => {
  it('is on final approach on the last stretch', () => {
    expect(phase(at(1700, 2), { endIn: 2 * MIN, startIn: -18 * MIN })).toBe('finalApproach');
  });

  it('is still approaching when it passes another platform 126 m short of its own', () => {
    // Inbound past the terminal's departure platform, not yet at the set-down one.
    const terminal = new Map([[stops[4], [stops[4], at(1880, 30)]]]);
    expect(
      phase(at(1874, 2), { endIn: 12, startIn: -20 * MIN }, { platforms: terminal, stops })
    ).toBe('finalApproach');
  });

  it('has arrived at its last stop', () => {
    expect(phase(at(1990, 4), { endIn: -30, startIn: -21 * MIN, still: 40 })).toBe('arrived');
  });

  it('has arrived when it has run past the stop into the terminal', () => {
    expect(phase(at(2070, 50), { endIn: -4 * MIN, startIn: -24 * MIN })).toBe('arrived');
  });

  it('has ended when it is past the last stop and out of the station', () => {
    expect(phase(at(2360, 0), { endIn: -12 * MIN, startIn: -32 * MIN })).toBe('ended');
  });

  it('does not finish a trip that has not been due to start yet', () => {
    // Seen live: a bus standing at the far end of a trip that begins in 38 min.
    expect(phase(at(1996, 3), { endIn: 64 * MIN, startIn: 38 * MIN, still: 300 })).toBeNull();
  });

  it('does not call a vehicle parked beside the last stretch an approach', () => {
    const parked = at(1990, 470);
    expect(phase(parked, { endIn: -33 * MIN, startIn: -45 * MIN, still: 500 })).toBeNull();
    // The same spot is a late arrival if it is still on the move.
    expect(phase(at(1700, 2), { endIn: -33 * MIN, startIn: -53 * MIN, still: 0 })).toBe(
      'finalApproach'
    );
  });

  it('does not end a trip the timetable says is still running', () => {
    expect(phase(at(2360, 0), { endIn: 5 * MIN, startIn: -15 * MIN })).toBeNull();
  });
});

describe('trips that are not a simple line', () => {
  it('ignores a terminal the vehicle only passes through mid-trip', () => {
    const through = new Map([[stops[2], [stops[2], at(1000, 80), at(1040, 60)]]]);
    expect(
      phase(at(1003, 4), { startIn: -10 * MIN, still: 60 }, { platforms: through, stops })
    ).toBeNull();
  });

  it('tells the two ends of a loop line apart by the clock', () => {
    // Starts and ends at neighbouring platforms of one station.
    const loop = [at(0), at(400, 300), at(800, 0), at(400, -300), at(10, 15)];
    const station = new Map([
      [loop[0], [loop[0], loop[4]]],
      [loop[4], [loop[0], loop[4]]],
    ]);
    const trip = { platforms: station, stops: loop };
    expect(phase(at(2, 1), { endIn: 17 * MIN, startIn: 4 * MIN, still: 500 }, trip)).toBe(
      'boarding'
    );
    expect(phase(at(2, 1), { endIn: -10 * MIN, startIn: -23 * MIN, still: 500 }, trip)).toBe(
      'arrived'
    );
  });

  it('needs two stops', () => {
    expect(phase(at(0), { startIn: 60 }, { stops: [at(0)] })).toBeNull();
  });
});
