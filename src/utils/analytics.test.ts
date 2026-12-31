import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startAnalytics, trackEvent } from './analytics';
import { isNative } from './platform';

vi.mock('./platform', () => ({ isNative: vi.fn(() => false) }));

const gtag = vi.fn();
beforeEach(() => {
  vi.stubGlobal('__APP_VERSION__', '1.2.3');
  window.gtag = gtag;
});
afterEach(() => {
  gtag.mockReset();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'gtag');
});

describe('startAnalytics', () => {
  it.each([
    ['android', true, false],
    ['pwa', false, true],
    ['web', false, false],
  ])('sends the platform %s with the first page view', (platform, native, standalone) => {
    vi.mocked(isNative).mockReturnValue(native);
    vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
    startAnalytics();
    expect(gtag.mock.calls).toEqual([
      [
        'config',
        expect.any(String),
        { user_properties: { app_platform: platform, app_version: '1.2.3' } },
      ],
    ]);
  });
});

it('does nothing when the Google tag is blocked', () => {
  Reflect.deleteProperty(window, 'gtag');
  expect(() => {
    startAnalytics();
    trackEvent('theme_changed', { placement: 'menu' });
  }).not.toThrow();
});
