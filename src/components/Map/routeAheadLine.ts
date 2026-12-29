/**
 * The Leaflet side of the tracked vehicle's way ahead: one SVG path from the
 * vehicle to its last stop, on which short lights drift towards the next stops
 * (`.route-ahead` in index.css does the look and the motion).
 *
 * The path follows the marker's own easing through the shared ticker, and is
 * updated in place — a new element would restart the drift on every GPS fix.
 */

import L from 'leaflet';

import { getVehicleAnimationTicker } from '../../hooks/vehicleAnimationTicker';
import { locateOnPath, sliceAhead, stretchTo, type TripPath } from '../../utils/routeAhead';

/** Further out than this the vehicle's own marker is no longer drawn. */
const ROUTE_AHEAD_MIN_ZOOM = 14;

/** A vehicle this far off its route is on a detour, and the route ahead is not its way. */
const MAX_OFF_ROUTE_METERS = 120;

/** Less than this left to the last stop is hidden under the marker anyway. */
const MIN_AHEAD_METERS = 15;

const PANE = 'routeAheadPane';
const SHOWN_CLASS = 'route-ahead-shown';

interface RouteAheadState {
  color: string;
  /** Index of the stop the vehicle is heading for; -1 when unknown. */
  nextStopIndex: number;
  path: null | TripPath;
  underWay: boolean;
}

export function createRouteAheadLine(map: L.Map, tripId: string) {
  // Above the route lines (overlayPane, 400), below every stop and vehicle (markerPane, 600).
  if (!map.getPane(PANE)) {
    const pane = map.createPane(PANE);
    pane.style.zIndex = '450';
    pane.style.pointerEvents = 'none';
  }
  // The map draws vectors on canvas, which CSS cannot animate.
  const renderer = L.svg({ pane: PANE });
  const line = L.polyline([], {
    className: 'route-ahead',
    interactive: false,
    // The lights are spaced from the start of the path. Clipping it to the
    // screen or simplifying it would shift them whenever the map moves.
    noClip: true,
    pane: PANE,
    renderer,
    smoothFactor: 0,
  }).addTo(map);
  const element = line.getElement() as SVGPathElement;
  const ticker = getVehicleAnimationTicker(map);

  let state: RouteAheadState = { color: '', nextStopIndex: -1, path: null, underWay: false };
  /** The marker's current move, as metres along the path. */
  let move: null | {
    from: object;
    fromDistance: number;
    nextStopIndex: number;
    offset: number;
    path: TripPath;
    to: object;
    toDistance: number;
  } = null;
  let drawn: null | { distance: number; path: TripPath; point: L.Point } = null;
  let zooming = false;

  const show = (shown: boolean) => {
    if (element.classList.contains(SHOWN_CLASS) === shown) return;
    element.classList.toggle(SHOWN_CLASS, shown);
    if (!shown || typeof element.getAnimations !== 'function') return;
    // Same clock as the light in the stop list, so the two run in step.
    for (const animation of element.getAnimations()) {
      if ('animationName' in animation) animation.startTime = 0;
    }
  };

  const hide = () => {
    drawn = null;
    show(false);
  };

  const draw = () => {
    const { nextStopIndex, path, underWay } = state;
    const motion = ticker.motionOf(tripId);
    if (
      !underWay ||
      !path ||
      nextStopIndex < 0 ||
      !motion ||
      // Mid-zoom the map's projection and the SVG's do not match.
      zooming ||
      map.getZoom() < ROUTE_AHEAD_MIN_ZOOM
    ) {
      hide();
      return;
    }

    if (
      !move ||
      move.from !== motion.from ||
      move.to !== motion.to ||
      move.path !== path ||
      move.nextStopIndex !== nextStopIndex
    ) {
      const target = locateOnPath(path, motion.to, stretchTo(path, nextStopIndex));
      // The marker comes from where the line was last drawn from.
      const last = drawn?.path === path ? drawn.distance : target.distance;
      move = {
        from: motion.from,
        fromDistance:
          motion.from === motion.to
            ? target.distance
            : locateOnPath(path, motion.from, [
                Math.min(last, target.distance),
                Math.max(last, target.distance),
              ]).distance,
        nextStopIndex,
        offset: target.offset,
        path,
        to: motion.to,
        toDistance: target.distance,
      };
    }

    const distance = move.fromDistance + (move.toDistance - move.fromDistance) * motion.progress;
    const ahead = sliceAhead(path, distance);
    const remaining = path.stopDistances[path.stopDistances.length - 1] - distance;
    if (ahead.length === 0 || remaining < MIN_AHEAD_METERS || move.offset > MAX_OFF_ROUTE_METERS) {
      hide();
      return;
    }

    // Leaflet draws on whole pixels; frames that stay on the same one change nothing.
    const point = map.latLngToLayerPoint(ahead[0]);
    if (!drawn || drawn.path !== path || !drawn.point.equals(point)) line.setLatLngs(ahead);
    drawn = { distance, path, point };
    show(true);
  };

  const handleZoomStart = () => {
    zooming = true;
    hide();
  };
  // Fires once the SVG has caught up with the map after a pan or zoom.
  const handleRendererUpdate = () => {
    zooming = false;
    draw();
  };

  map.on('zoomstart', handleZoomStart);
  renderer.on('update', handleRendererUpdate);
  const unsubscribe = ticker.onMove(draw);

  return {
    remove() {
      unsubscribe();
      map.off('zoomstart', handleZoomStart);
      renderer.off('update', handleRendererUpdate);
      line.remove();
      renderer.remove();
    },
    update(next: RouteAheadState) {
      state = next;
      element.style.setProperty('--flow-color', next.color);
      draw();
    },
  };
}
