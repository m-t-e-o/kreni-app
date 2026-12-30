import type { LatLngBounds } from 'leaflet';

import L from 'leaflet';

/** Positions as `[lat, lng][]` (Leaflet / road closures). */
export function latLngPolylineIntersectsMapBounds(
  mapBounds: LatLngBounds,
  positions: [number, number][]
): boolean {
  if (positions.length === 0) return false;
  const bounds = L.latLngBounds([0, 0], [0, 0]);
  let has = false;
  for (const [lat, lng] of positions) {
    if (!has) {
      bounds.extend([lat, lng]);
      has = true;
    } else {
      bounds.extend([lat, lng]);
    }
  }
  if (!bounds.isValid()) return false;
  return mapBounds.intersects(bounds);
}
