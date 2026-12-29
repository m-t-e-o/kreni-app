import L from 'leaflet';

import { MODE_OUTLINE, routeTypeColor } from '../../utils/routeStyle';

/**
 * Bubble icon for the low-zoom vehicle cluster layer.
 *
 * A circle rather than the city layer's pill: these are counts of one thing, so
 * there is no emoji row to make room for, and a disc reads faster at the sizes
 * involved. Mode is carried by the ring colour alone — no glyph — so the disc
 * stays small enough not to crowd the low-zoom map.
 *
 * Every bubble is single-mode by construction — {@link VehicleClusterLayer} runs
 * one cluster tree per vehicle type, so a group of trams and a group of buses in
 * the same area are two separate discs. That keeps the count on each disc a
 * count of one thing, which is the whole point.
 *
 * Hollow, where a single vehicle is solid ({@link makeVehicleIcon}): a "6" in a
 * ring is six vehicles, a "6" on a filled disc is line 6.
 */
export type VehicleClusterMode = 'bus' | 'tram';

const MODE_COLOR: Record<VehicleClusterMode, string> = {
  bus: routeTypeColor(3),
  tram: routeTypeColor(0),
};

const iconCache = new Map<string, L.DivIcon>();

export function createVehicleClusterIcon(mode: VehicleClusterMode, count: number): L.DivIcon {
  const cacheKey = `${mode}:${count}`;
  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  const { font, size } = sizeFor(count);
  const color = MODE_COLOR[mode];
  const label = count >= 1000 ? `${Math.round(count / 100) / 10}k` : String(count);

  const icon = L.divIcon({
    className: 'vehicle-cluster-bubble',
    html:
      `<div class="flex items-center justify-center rounded-full font-extrabold tabular-nums leading-none text-base-content"` +
      ` style="width:${size}px;height:${size}px;background:${MODE_OUTLINE};border:3px solid ${color};outline:2px solid ${MODE_OUTLINE};font-size:${font}px">${label}</div>`,
    iconAnchor: [size / 2, size / 2],
    iconSize: [size, size],
  });

  iconCache.set(cacheKey, icon);
  return icon;
}

/**
 * Diameter grows in steps with the count so a big group looks big. Tighter than
 * the glyph-bearing version these replaced — a lone numeral needs no stacked row,
 * and a smaller disc keeps the low-zoom map calmer.
 */
function sizeFor(count: number): { font: number; size: number } {
  if (count < 5) return { font: 11, size: 28 };
  if (count < 20) return { font: 12, size: 33 };
  if (count < 60) return { font: 13, size: 38 };
  return { font: 14, size: 44 };
}
