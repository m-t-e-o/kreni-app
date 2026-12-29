import { describe, expect, it } from 'vitest';

import { makeVehicleIcon } from './vehicleIcon';

const color = 'var(--mode-tram)';
const html = (options: Parameters<typeof makeVehicleIcon>[0]) =>
  String(makeVehicleIcon(options).options.html);

describe('makeVehicleIcon', () => {
  it('stays centred on the vehicle in every state', () => {
    for (const night of [false, true]) {
      for (const tracked of [false, true]) {
        const moving = makeVehicleIcon({ bearing: 90, color, label: '31', night, tracked });
        expect(moving.options).toMatchObject({ iconAnchor: [23, 23], iconSize: [46, 46] });
        const standing = makeVehicleIcon({
          bearing: undefined,
          color,
          label: '31',
          night,
          tracked,
        });
        expect(standing.options).toMatchObject({ iconAnchor: [19, 19], iconSize: [38, 38] });
      }
    }
  });

  it('puts a moon on night lines only', () => {
    expect(html({ bearing: 90, color, label: '31', night: true })).toContain('data-moon');
    expect(html({ bearing: 90, color, label: '6' })).not.toContain('data-moon');
  });

  it('rings the tracked vehicle only', () => {
    expect(html({ bearing: 90, color, label: '6', tracked: true })).toContain('data-tracked');
    expect(html({ bearing: 90, color, label: '6' })).not.toContain('data-tracked');
  });

  it('uses no filter: hundreds of these move every frame', () => {
    expect(html({ bearing: 90, color, label: '6', tracked: true })).not.toMatch(/filter|shadow/);
  });
});
