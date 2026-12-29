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
const OUTLINE_WEIGHT = LINE_WEIGHT + 4;

interface RouteLineProps {
  /** A `var(--mode-…)` reference. */
  color: string;
  positions: LatLngExpression[];
}

export const RouteLine = memo(function RouteLine({ color, positions }: RouteLineProps) {
  // The map draws lines on canvas, where the colours have to be looked up again
  // for each theme.
  useSettingsStore((s) => s.theme);

  // Not simplified, so that the light on the route ahead stays centred on it.
  return (
    <>
      <Polyline
        interactive={false}
        pathOptions={{ color: resolveColor(MODE_OUTLINE), opacity: 1, weight: OUTLINE_WEIGHT }}
        positions={positions}
        smoothFactor={0}
      />
      <Polyline
        interactive={false}
        pathOptions={{ color: resolveColor(color), opacity: 1, weight: LINE_WEIGHT }}
        positions={positions}
        smoothFactor={0}
      />
    </>
  );
});
