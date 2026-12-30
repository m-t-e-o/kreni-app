/**
 * One route line on the map: the mode colour on a slightly wider outline, both
 * opaque, so lines that cross or run side by side stay apart instead of mixing.
 */

import type { LatLngExpression } from 'leaflet';

import { memo } from 'react';
import { Polyline } from 'react-leaflet';

import { useSettingsStore } from '../../stores/settingsStore';
import { MODE_OUTLINE, resolveColor } from '../../utils/routeStyle';

const LINE_WEIGHT = 5;
/** The way of the vehicle being followed. */
const TRACKED_LINE_WEIGHT = 8;
const OUTLINE_EXTRA = 4;

interface RouteLineProps {
  /** A `var(--mode-…)` reference. */
  color: string;
  positions: LatLngExpression[];
  /** Draw it thicker: the tracked vehicle runs along it. */
  tracked?: boolean;
}

export const RouteLine = memo(function RouteLine({
  color,
  positions,
  tracked = false,
}: RouteLineProps) {
  const weight = tracked ? TRACKED_LINE_WEIGHT : LINE_WEIGHT;

  // The map draws lines on canvas, where the colours have to be looked up again
  // for each theme.
  useSettingsStore((s) => s.theme);

  // Not simplified, so that the light on the route ahead stays centred on it.
  return (
    <>
      <Polyline
        interactive={false}
        pathOptions={{
          color: resolveColor(MODE_OUTLINE),
          opacity: 1,
          weight: weight + OUTLINE_EXTRA,
        }}
        positions={positions}
        smoothFactor={0}
      />
      <Polyline
        interactive={false}
        pathOptions={{ color: resolveColor(color), opacity: 1, weight }}
        positions={positions}
        smoothFactor={0}
      />
    </>
  );
});
