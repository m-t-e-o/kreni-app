/**
 * Leaflet DivIcon factory for vehicle markers.
 *
 * A vehicle is a solid shape in its mode colour with the route number inside:
 * a disc, drawn out into a pin when the direction of travel is known. The body
 * keeps one size either way, so a vehicle does not change size when it stops.
 *
 * No `filter` or shadow: a couple of hundred of these move every frame.
 */
import L from 'leaflet';

import { MODE_INK, MODE_OUTLINE } from './routeStyle';
import { buildDirectionalPinPath, MOON_PATH, SOLID_MARK_OUTLINE } from './stopMarkersMath';

/** Radius of the vehicle's body (px). */
const BODY_RADIUS = 14;

/** Icon box, large enough for the pin's tip and for a comfortable tap. */
const MOVING_SIZE = 46;
const STATIONARY_SIZE = 38;

/** The ring reaches 3px past the vehicle's own 2px outline, and has one itself. */
const TRACKED_RING_STROKE = 10;
const TRACKED_OUTLINE_STROKE = TRACKED_RING_STROKE + 4;

interface VehicleIconOptions {
  /** Degrees clockwise from North; undefined → no pin. */
  bearing: number | undefined;
  color: string;
  /** Route short name shown inside the marker. */
  label?: string;
  /** Night line: a moon above the number. */
  night?: boolean;
  opacity?: number;
  /** The vehicle the route panel is showing: gets a second ring in its own colour. */
  tracked?: boolean;
}

export function makeVehicleIcon({
  bearing,
  color,
  label = '',
  night = false,
  opacity = 1,
  tracked = false,
}: VehicleIconOptions): L.DivIcon {
  const size = bearing === undefined ? STATIONARY_SIZE : MOVING_SIZE;
  const cx = size / 2;
  const len = label.length;
  const fontSize = night ? 13 : len <= 1 ? 16 : len === 2 ? 14 : len === 3 ? 11 : 9;
  // Number and moon share the body: the pair is centred, not the number alone.
  const labelCentre = night ? cx + 4 : cx;

  const shape = (attributes: string) =>
    bearing === undefined
      ? `<circle cx="${cx}" cy="${cx}" r="${BODY_RADIUS}" ${attributes}/>`
      : `<path d="${buildDirectionalPinPath(cx, BODY_RADIUS)}" transform="rotate(${bearing} ${cx} ${cx})" ${attributes}/>`;

  const html =
    `<svg data-testid="vehicle-marker" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"` +
    ` style="display:block;opacity:${opacity};overflow:visible;">` +
    (tracked
      ? shape(
          `fill="none" stroke="${MODE_OUTLINE}" stroke-width="${TRACKED_OUTLINE_STROKE}" stroke-linejoin="round"`
        ) +
        shape(
          `data-tracked fill="none" stroke="${color}" stroke-width="${TRACKED_RING_STROKE}" stroke-linejoin="round"`
        )
      : '') +
    shape(`fill="${color}" ${SOLID_MARK_OUTLINE}`) +
    `<text x="${cx}" y="${(labelCentre + fontSize * 0.36).toFixed(2)}" text-anchor="middle" font-size="${fontSize}"` +
    ` font-weight="bold" fill="${MODE_INK}" font-family="system-ui,sans-serif">${label}</text>` +
    (night
      ? `<path data-moon d="${MOON_PATH}" fill="${MODE_INK}" transform="translate(${cx - 5} ${cx - 12}) scale(${10 / 24})"/>`
      : '') +
    `</svg>`;

  return L.divIcon({
    className: '',
    html,
    iconAnchor: [cx, cx],
    iconSize: [size, size],
    tooltipAnchor: [0, -cx],
  });
}
