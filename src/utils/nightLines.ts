/**
 * ZET night lines.
 *
 * Four tram lines — 31, 32, 33, 34 — run only overnight, roughly from the last
 * day departure until the first one the next morning. They share the numbering
 * space with day lines and carry no marker in the GTFS feed, so the set is
 * listed here explicitly. If ZET ever renumbers night service or adds night
 * buses, this list is the one place to update.
 *
 * (For the record: the current feed backs the list up — 31/32/33/34 start
 * 94–100% of their trips between 23:00 and 05:00, and no other route
 * exceeds 25%.)
 */

/** Route short names that only run overnight. */
export const NIGHT_LINE_SHORT_NAMES: ReadonlySet<string> = new Set(['31', '32', '33', '34']);

/** Whether a route runs only at night. */
export function isNightRoute(route: null | undefined | { shortName: string }): boolean {
  return !!route && NIGHT_LINE_SHORT_NAMES.has(route.shortName);
}
