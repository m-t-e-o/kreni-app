/**
 * Camera moves that aim at the part of the map the user can actually see.
 *
 * On a phone the stop bar or the route panel covers the top of the map, so
 * "centre on X" has to mean the centre of what is left below it. Everything
 * that moves the camera goes through here rather than working out its own
 * offset: the panels report their real height (`useMapTopOverlay`), and this
 * turns it into a centre or a padding.
 */

import L from 'leaflet';

import { selectTopOverlayBottom, useMapOverlayStore } from '../../stores/mapOverlayStore';

/** However tall a panel grows, the camera keeps aiming inside this share of the map. */
const MIN_VISIBLE_FRACTION = 0.3;

/** Below this width a top panel spans the map (the `sm` breakpoint). */
const NARROW_MAP_PX = 640;

/**
 * Share of a narrow map a panel is assumed to cover before it has mounted.
 * Selecting a stop starts the fly and mounts its bar in the same breath, so
 * the first aim is a guess; `MapOverlayAnchor` corrects it once the bar is
 * measured.
 */
const ANTICIPATED_INSET_FRACTION = 0.5;

/** How long a fly stays anchored to its target while panels finish loading. */
const ANCHOR_SETTLE_MS = 2500;

/** Corrections smaller than this are not worth moving the map for. */
const ANCHOR_TOLERANCE_PX = 12;

const EDGE_PADDING_PX = 24;

interface Anchor {
  /** Inset the last fly was aimed with; a correction only happens past it. */
  aimedInset: number;
  expiresAt: number;
  target: L.LatLng;
  zoom: number;
}

interface FlyToVisibleOptions {
  /** Aim below a panel that is about to open but has not been measured yet. */
  anticipatePanel?: boolean;
  duration?: number;
  easeLinearity?: number;
}

const anchors = new WeakMap<L.Map, Anchor>();

/** Fired on the map when something the user asked for takes the camera. */
export const CAMERA_CLAIM_EVENT = 'kreni:cameraclaim';

/**
 * The map centre that puts `target` in the middle of the visible map at `zoom`.
 */
export function centerForVisible(
  map: L.Map,
  target: L.LatLngExpression,
  zoom: number = map.getZoom(),
  inset: number = topInset(map)
): L.LatLng {
  if (inset === 0) return L.latLng(target);
  const point = map.project(target, zoom);
  return map.unproject(L.point(point.x, point.y - inset / 2), zoom);
}

/**
 * Announce that the user has sent the camera somewhere on purpose (their own
 * location, an alert's stops). Vehicle following listens and stands down, so it
 * does not haul the map back at the next GPS fix.
 */
export function claimCamera(map: L.Map): void {
  map.fire(CAMERA_CLAIM_EVENT);
}

/**
 * Fit `bounds` into the visible map, clear of the top panel.
 */
export function flyToBoundsVisible(
  map: L.Map,
  bounds: L.LatLngBounds,
  options: { anticipatePanel?: boolean; duration?: number; maxZoom?: number } = {}
): void {
  const { anticipatePanel = false, duration = 0.8, maxZoom } = options;
  anchors.delete(map);
  map.flyToBounds(bounds, {
    duration,
    maxZoom,
    paddingBottomRight: [EDGE_PADDING_PX, EDGE_PADDING_PX],
    paddingTopLeft: [EDGE_PADDING_PX, topInset(map, anticipatePanel) + EDGE_PADDING_PX],
  });
}

/**
 * Fly so `target` lands in the middle of the visible map, and keep it there
 * for a moment while the panel above it finishes loading (see `reanchor`).
 */
export function flyToVisible(
  map: L.Map,
  target: L.LatLngExpression,
  zoom: number,
  options: FlyToVisibleOptions = {}
): void {
  const { anticipatePanel = false, duration = 0.8, easeLinearity = 0.25 } = options;
  map.flyTo(holdInView(map, target, zoom, { anticipatePanel }), zoom, { duration, easeLinearity });
}

/**
 * For a caller that moves the map itself: work out the centre that shows
 * `target`, and keep `target` in view afterwards the way `flyToVisible` does.
 */
export function holdInView(
  map: L.Map,
  target: L.LatLngExpression,
  zoom: number = map.getZoom(),
  options: { anticipatePanel?: boolean } = {}
): L.LatLng {
  const latLng = L.latLng(target);
  const inset = topInset(map, options.anticipatePanel);
  anchors.set(map, {
    aimedInset: inset,
    expiresAt: performance.now() + ANCHOR_SETTLE_MS,
    target: latLng,
    zoom,
  });
  return centerForVisible(map, latLng, zoom, inset);
}

/**
 * Called when the top panel changes height. If a recent fly is still anchored
 * and the panel has grown over where it was aimed, nudge the map so the target
 * stays visible.
 *
 * One-directional on purpose: a panel that turns out shorter than expected
 * leaves the target in view, just lower than centre, and moving the map a
 * second time for that is more distracting than the offset.
 */
export function reanchor(map: L.Map): void {
  const anchor = anchors.get(map);
  if (!anchor) return;
  if (performance.now() > anchor.expiresAt) {
    anchors.delete(map);
    return;
  }
  const inset = topInset(map);
  if (inset - anchor.aimedInset < ANCHOR_TOLERANCE_PX * 2) return;
  anchor.aimedInset = inset;
  map.flyTo(centerForVisible(map, anchor.target, anchor.zoom, inset), anchor.zoom, {
    duration: 0.45,
    easeLinearity: 0.25,
  });
}

/** Drop the anchor: the user has taken the camera, or something else is aiming it. */
export function releaseAnchor(map: L.Map): void {
  anchors.delete(map);
}

/**
 * Height of the map's top edge that a panel covers, in px.
 *
 * @param anticipatePanel When nothing is measured yet, assume the panel a
 *   narrow map is about to get. Wide maps get side cards, which cover nothing.
 */
export function topInset(map: L.Map, anticipatePanel = false): number {
  const size = map.getSize();
  const overlayBottom = selectTopOverlayBottom(useMapOverlayStore.getState());
  if (overlayBottom > 0) {
    const mapTop = map.getContainer().getBoundingClientRect().top;
    const covered = overlayBottom - mapTop;
    return Math.round(Math.min(Math.max(covered, 0), size.y * (1 - MIN_VISIBLE_FRACTION)));
  }
  if (anticipatePanel && size.x < NARROW_MAP_PX) {
    return Math.round(size.y * ANTICIPATED_INSET_FRACTION);
  }
  return 0;
}
