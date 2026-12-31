import { isNative } from './platform';

const GA_MEASUREMENT_ID = 'G-C6L98QJ4Z3';

// Extend window with gtag
declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

type EventParams = Partial<Record<TrafficParam, never>> &
  Record<string, boolean | number | string | undefined>;

/**
 * GA4 takes these names for where the visit came from, so an event that carries one
 * invents a traffic source. Where in the interface something was tapped is `placement`.
 */
type TrafficParam = 'campaign' | 'content' | 'medium' | 'source' | 'term';

/** The first page view, with what tells the Android app and an installed PWA from a browser tab. */
export function startAnalytics() {
  if (typeof window.gtag !== 'function') return;
  window.gtag('config', GA_MEASUREMENT_ID, {
    user_properties: {
      app_platform: isNative()
        ? 'android'
        : window.matchMedia('(display-mode: standalone)').matches
          ? 'pwa'
          : 'web',
      app_version: __APP_VERSION__,
    },
  });
}

export function trackEvent(eventName: string, params?: EventParams) {
  if (typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, {
    ...params,
    send_to: GA_MEASUREMENT_ID,
  });
}

export function trackPageView(path: string) {
  if (typeof window.gtag !== 'function') return;
  window.gtag('event', 'page_view', {
    page_path: path,
    send_to: GA_MEASUREMENT_ID,
  });
}
