import { describe, expect, it } from 'vitest';

import { isLocationDenied } from './geolocation';

describe('isLocationDenied', () => {
  it('recognises a refusal from the browser and from the native plugin', () => {
    expect(isLocationDenied({ code: 1 })).toBe(true);
    expect(isLocationDenied({ code: 'OS-PLUG-GLOC-0003' })).toBe(true);
  });

  it('does not blame permissions for a timeout, a missing fix or GPS being off', () => {
    expect(isLocationDenied({ code: 2 })).toBe(false);
    expect(isLocationDenied({ code: 3 })).toBe(false);
    expect(isLocationDenied({ code: 'OS-PLUG-GLOC-0007' })).toBe(false);
    expect(isLocationDenied(new Error('No position'))).toBe(false);
  });
});
