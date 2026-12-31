import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import indexHtml from '../../index.html?raw';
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

it.each([
  ['the site', 'https://kreni.app', true],
  ['the Android app', 'https://localhost', true],
  ['the dev server', 'http://localhost:5191', false],
  ['the dev server from a phone', 'http://192.168.1.10:5191', false],
  ['a preview', 'https://core-preview.zet-live.pages.dev', false],
])('loads the Google tag on %s: %s %s', (_, origin, loads) => {
  const code = /<script id="google-tag">(.*?)<\/script>/s.exec(indexHtml)?.[1] ?? '';
  const page = { gtag: undefined };
  const append = vi.fn();
  const document = { createElement: () => ({}), head: { append } };
  new Function('window', 'document', 'location', 'dataLayer', 'gtag', code)(
    page,
    document,
    { origin },
    [],
    vi.fn()
  );
  expect(append).toHaveBeenCalledTimes(loads ? 1 : 0);
  expect(typeof page.gtag).toBe(loads ? 'function' : 'undefined');
});

it('does nothing when the Google tag is blocked', () => {
  Reflect.deleteProperty(window, 'gtag');
  expect(() => {
    startAnalytics();
    trackEvent('theme_changed', { placement: 'menu' });
  }).not.toThrow();
});
