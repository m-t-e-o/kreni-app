/**
 * Colours of the transit modes (tram, bus, train, night tram).
 *
 * The values live in one place, src/index.css: `--mode-*` variables per theme.
 * Everything that draws with CSS — markup, badges, Leaflet DivIcons — uses the
 * `var(...)` references returned here, so a theme switch needs no re-render.
 * Canvas layers cannot read variables; they go through {@link resolveColor}.
 *
 * Text and glyphs on top of a mode colour use `text-mode-ink` (Tailwind) or
 * {@link MODE_INK}: white in the light theme, near-black in the dark one.
 *
 * GTFS route_type: 0 = tram, 2 = rail, 3 = bus.
 *
 * Icons stay inline at each call site (`type === 3 ? Bus : Train`): lint's
 * react-hooks/static-components rule can't see through a helper that returns a
 * component, so a stable ternary is the clean way to pick the glyph.
 */
import { isNightRoute } from './nightLines';

/** Labels and glyphs on a mode colour. */
export const MODE_INK = 'var(--mode-ink)';

/** Outline around solid marks, and the core of hollow ones: the panel colour. */
export const MODE_OUTLINE = 'var(--mode-outline)';

/** Alerts and favourites. Kept clear of the bus orange. */
export const MARK_AMBER = 'var(--mark-amber)';

/**
 * The current value of a `var(--name)` reference, for layers drawn on canvas.
 * Read it while rendering a component that subscribes to the theme.
 */
export function resolveColor(reference: string): string {
  const name = /^var\((--[\w-]+)\)$/.exec(reference)?.[1];
  if (!name) return reference;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Colour of a specific route: its mode, with night lines on their own shade.
 * Prefer this over routeTypeColor() wherever a whole route is being drawn.
 */
export function routeBadgeColor(route: { shortName: string; type: null | number }): string {
  return isNightRoute(route) ? 'var(--mode-night)' : routeTypeColor(route.type);
}

/** Softer tint of routeBadgeColor(), for the direction a line is not shown for. */
export function routeSoftColor(route: { shortName: string; type: null | number }): string {
  return routeBadgeColor(route).replace(')', '-soft)');
}

/** Colour of a mode, where only the route_type is known. */
export function routeTypeColor(routeType: null | number | undefined): string {
  if (routeType === 0) return 'var(--mode-tram)';
  if (routeType === 2) return 'var(--mode-rail)';
  if (routeType === 3) return 'var(--mode-bus)';
  return 'var(--mode-mixed)';
}
