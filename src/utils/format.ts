/**
 * Shared formatting helpers for the route/vehicle panels.
 *
 * Note: distinct from the string-only `formatDelay` in `realtime.ts` — this one
 * returns a translated {positive,text} tuple for the delay pill.
 */

import type { TFunction } from 'i18next';

/** Storage size, with the language's own decimal mark. */
export function formatBytes(bytes: number, language: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = bytes > 0 ? Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1) : 0;
  const amount = (bytes / 1024 ** i).toLocaleString(language, { maximumFractionDigits: 1 });
  return `${amount} ${units[i]}`;
}

/** Format a delay in seconds as a translated {positive, text} tuple for the delay pill. */
export function formatDelay(seconds: number, t: TFunction): { positive: boolean; text: string } {
  const abs = Math.abs(seconds);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const time = mins > 0 ? `${mins} min ${secs} s` : `${secs} s`;
  return seconds > 30
    ? { positive: false, text: t('routeBar.delayLate', { time }) }
    : seconds < -30
      ? { positive: true, text: t('routeBar.delayEarly', { time }) }
      : { positive: true, text: t('routeBar.onTime') };
}

/** Format a distance in metres as "123 m" / "1.2 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/** A GTFS date, `20261221`, as `21.12.2026.` */
export function formatGtfsDate(date: string): string {
  if (date.length !== 8) return date;
  return `${date.slice(6, 8)}.${date.slice(4, 6)}.${date.slice(0, 4)}.`;
}

/** Format minutes-from-midnight (with optional delay in seconds) as HH:MM. */
export function formatMinutes(minutesFromMidnight: number, delaySeconds: number = 0): string {
  const total = minutesFromMidnight + Math.round(delaySeconds / 60);
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Format distance: metres below 1000, km above. Rounded coarsely on purpose — the feed
 * pings every 10–20 s and GPS jitters, so "187 m" would claim precision we don't have,
 * the same reasoning that puts a minutes floor on the countdown. Rounding happens before
 * the km cutover so 980 m reads as "1.0 km" rather than "1000 m".
 */
export function formatRoughDistance(meters: number, t: TFunction): string {
  const rounded =
    meters < 100 ? Math.max(10, Math.round(meters / 10) * 10) : Math.round(meters / 50) * 50;
  if (rounded < 1000) return t('common.metresShort', { metres: rounded });
  return t('common.kilometres', { km: (rounded / 1000).toFixed(1) });
}

/** Great-circle distance between two lat/lon points, in metres. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
