/**
 * Application configuration
 * Uses Vite environment variables (VITE_* prefix)
 */

import { isNative } from '../utils/platform';

/** Base URL of the GTFS Realtime proxy Cloudflare Worker */
export const GTFS_PROXY_URL = import.meta.env.VITE_GTFS_PROXY_URL || '';

/**
 * Origin to fetch the processed GTFS files (`/data`) from.
 *
 * Empty on the web, where they are same-origin. On native it is the deployed web
 * origin, so a timetable bump reaches installed apps without a Play release —
 * the copy inside the APK is frozen at build time, and ZET reissues the feed far
 * more often than we would ship. That copy stays as the offline fallback.
 *
 * Requests must carry `X-App-Request` or Cloudflare's WAF answers 403 — see
 * `dataFetch`, which every caller goes through.
 */
export const GTFS_DATA_ORIGIN: string = isNative()
  ? (import.meta.env.VITE_GTFS_DATA_URL || 'https://kreni.app').replace(/\/+$/, '')
  : '';

/** Optional API key for the proxy worker */
export const GTFS_API_KEY: string | undefined = import.meta.env.VITE_GTFS_API_KEY;

/** The Android app's listing. */
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=app.kreni';

/** The feedback form's ID in Tally (Publish → Share) */
export const TALLY_FEEDBACK_FORM_ID: string = import.meta.env.VITE_TALLY_FEEDBACK_FORM_ID || '';

/**
 * Dev-only preview toggle: inject fake ZET service alerts so the Disruptions
 * chip/modal can be reviewed without live alerts. Enable with
 * `VITE_MOCK_ALERTS=true` in .env.local. Forced off in production builds.
 */
export const MOCK_SERVICE_ALERTS: boolean =
  import.meta.env.DEV && import.meta.env.VITE_MOCK_ALERTS === 'true';

/** The form without its title, which the page's header has, on our own background. */
export function getTallyFeedbackEmbedSrc(formId: string): string {
  const params = new URLSearchParams({
    alignLeft: '1',
    hideTitle: '1',
    transparentBackground: '1',
  });
  return `https://tally.so/embed/${encodeURIComponent(formId)}?${params}`;
}

/**
 * How often to poll the realtime feed (ms). ZET regenerates every ~10 s, so 10 s
 * matches the source with no freshness loss (7 s over-polled ~30%).
 * INVARIANT: the Worker's CACHE_TTL_SECONDS must stay <= this value. If the worker
 * TTL ever exceeds the poll interval, the client polls while the edge cache is still
 * valid, gets stale HITs, and the adaptive scheduler (useRealtimeData.ts:getAdaptiveDelayMs)
 * degrades into 1 s rapid re-polls with paused vehicle motion. Keep TTL <= interval.
 */
export const REALTIME_POLL_INTERVAL = 10_000;
