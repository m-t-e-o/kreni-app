import { Bus, TramFront } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { Route } from '../../utils/gtfs';

import { isRouteTypeTram } from '../../utils/gtfs';
import { isNightRoute } from '../../utils/nightLines';
import { routeBadgeColor } from '../../utils/routeStyle';
import { NightMoon } from './NightMoon';

interface RouteBadgeProps {
  /** Extra classes for the badge itself (sizing, min-width, …). */
  className?: string;
  /**
   * Background override for day lines, where the caller already has a colour of
   * its own (the search list tints by active filter, not by route type). Night
   * lines ignore it — their night colour is the whole point.
   */
  color?: string;
  /**
   * Dim the badge to mark a line that is not running — a night line during the
   * day, or one suspended for a stretch of days. Either way the line stays fully
   * selectable; this just stops it competing with lines you can board right now.
   */
  dimmed?: boolean;
  /** Lead with a tram or a bus, where the colour alone has to be learnt first. */
  icon?: boolean;
  /** Overrides the displayed text (train numbers stand in for the short name). */
  label?: string;
  route: Route;
}

/**
 * A route's number as a fully-styled coloured badge, moon included for
 * night-only lines.
 *
 * Use this where a badge is being written fresh. Badges that already exist with
 * their own bespoke classes instead drop a bare <NightMoon /> inside themselves —
 * same glyph, no restyling. The map is a third case: it builds badges as an HTML
 * string for a Leaflet DivIcon, so it repeats the glyph as NIGHT_MOON_SVG in
 * StopMarkers.tsx and the badge in index.css under `.spider-route-badge`.
 */
export function RouteBadge({
  className = '',
  color,
  dimmed = false,
  icon = false,
  label,
  route,
}: RouteBadgeProps) {
  const { t } = useTranslation();
  const night = isNightRoute(route);
  const ModeIcon = isRouteTypeTram(route.type) ? TramFront : Bus;

  return (
    <span
      className={`badge font-bold text-mode-ink ${icon ? 'gap-1' : ''} ${dimmed ? 'opacity-50' : ''} ${className}`}
      style={{
        backgroundColor: night ? routeBadgeColor(route) : (color ?? routeBadgeColor(route)),
      }}
      title={night ? t('search.nightLine') : undefined}
    >
      {icon && <ModeIcon aria-hidden className="h-[1.05em] w-[1.05em] shrink-0" />}
      {label ?? route.shortName}
      {night && <NightMoon />}
    </span>
  );
}
