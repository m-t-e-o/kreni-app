/**
 * Invisible Leaflet child that keeps the followed vehicle in the middle of the
 * visible map — the part the route panel leaves free, not the middle of the
 * screen.
 *
 * Between fixes the map glides at the same pace as the marker eases (see
 * `vehicleAnimationTicker`), so the vehicle holds still on screen and the city
 * moves under it instead of the camera jumping ahead and the marker catching
 * up. Dragging the map hands the camera back to the user.
 */

import { useCallback, useEffect, useRef } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';

import {
  getVehicleAnimationTicker,
  VEHICLE_ANIMATE_MIN_ZOOM,
  VEHICLE_EASE_MS,
  VEHICLE_SNAP_GAP_MS,
} from '../../hooks/vehicleAnimationTicker';
import { selectTopOverlayBottom, useMapOverlayStore } from '../../stores/mapOverlayStore';
import { CAMERA_CLAIM_EVENT, centerForVisible, releaseAnchor } from './mapCamera';
import { useSpiderfierContext } from './SpiderfierContext';

/**
 * Following starts no further out than this. Vehicle markers fade out below
 * zoom 14, so a vehicle picked from a stop's board or the line diagram while
 * the map shows the whole city would otherwise be tracked invisibly.
 */
const FOLLOW_MIN_ZOOM = 15;

/** The fly that brings the camera onto a newly followed vehicle. */
const ENGAGE_FLY_MS = 700;

/** A quick re-centre: the panel changed height, or a zoom knocked the glide off. */
const RECENTRE_MS = 400;

interface Fix {
  at: number;
  inset: number;
  lat: number;
  lon: number;
  tripId: string;
}

interface VehicleFollowerProps {
  /** Called when the user drags the map — parent should pause following. */
  onDisengage: () => void;
  /** Current GPS position of the followed vehicle. */
  position: { lat: number; lon: number };
  /** Which vehicle this is: a change means fly to it rather than glide. */
  tripId: string;
}

export function VehicleFollower({ onDisengage, position, tripId }: VehicleFollowerProps) {
  const map = useMap();
  // Re-centre when the panel above changes height (its itinerary loading, an
  // alert banner appearing), not only when the vehicle moves.
  const inset = useMapOverlayStore(selectTopOverlayBottom);
  // A fan of overlapping markers is open where the user tapped: they are about
  // to pick from it, so the map holds still until it closes.
  const fanOpen = !!useSpiderfierContext()?.spiderfied;
  const fanOpenRef = useRef(fanOpen);
  const heldRef = useRef(false);
  const lastFixRef = useRef<Fix | null>(null);
  const engageRef = useRef<null | { until: number; zoom: number }>(null);
  const glideTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const arrivalCheckRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /**
   * Bring the camera onto the vehicle over `durationMs`, then keep pace with it.
   *
   * The marker is usually part-way through easing to its latest fix. Aiming at
   * the fix itself would leave the marker short of centre, creeping in for the
   * rest of its ease — so aim at where the marker will be when the camera
   * arrives, and glide alongside it from there.
   */
  const catchUp = useCallback(
    (lat: number, lon: number, zoom: number, durationMs: number) => {
      clearTimeout(glideTimerRef.current);
      const inFlight = getVehicleAnimationTicker(map).easeTowards(lat, lon, durationMs);
      const meet: [number, number] = inFlight ? [inFlight.lat, inFlight.lon] : [lat, lon];
      const center = centerForVisible(map, meet, zoom);
      // Across more than a screen a flat pan drags through tiles that are not
      // loaded; a fly pulls back first and shows where the vehicle is.
      const size = map.getSize();
      const distancePx = map.latLngToContainerPoint(center).distanceTo(size.divideBy(2));
      if (zoom !== map.getZoom() || distancePx > Math.max(size.x, size.y)) {
        map.flyTo(center, zoom, { duration: durationMs / 1000, easeLinearity: 0.25 });
      } else {
        map.panTo(center, { animate: true, duration: durationMs / 1000 });
      }
      if (!inFlight) return;
      glideTimerRef.current = setTimeout(() => {
        map.panTo(centerForVisible(map, [lat, lon]), {
          animate: true,
          duration: inFlight.remainingMs / 1000,
          easeLinearity: 1,
        });
      }, durationMs + 30);
    },
    [map]
  );

  // Leaving forgets the vehicle as well as the pending glide, so that coming
  // back (following resumed, or React re-running effects) engages afresh.
  useEffect(
    () => () => {
      clearTimeout(glideTimerRef.current);
      clearTimeout(arrivalCheckRef.current);
      lastFixRef.current = null;
      engageRef.current = null;
    },
    []
  );

  // The user sent the camera somewhere else (their location, an alert's stops).
  useEffect(() => {
    map.on(CAMERA_CLAIM_EVENT, onDisengage);
    return () => {
      map.off(CAMERA_CLAIM_EVENT, onDisengage);
    };
  }, [map, onDisengage]);

  useMapEvents({
    dragstart: onDisengage,
    // A pinch or a double-tap stops the glide mid-way; pick the vehicle back up
    // as soon as the zoom settles rather than at the next fix.
    zoomend: () => {
      const last = lastFixRef.current;
      const engage = engageRef.current;
      // The engage fly ends in a zoomend of its own; that one needs no answer.
      if (!last || fanOpenRef.current) return;
      if (engage && performance.now() < engage.until + 150) return;
      catchUp(last.lat, last.lon, map.getZoom(), RECENTRE_MS);
    },
  });

  useEffect(() => {
    fanOpenRef.current = fanOpen;
    if (fanOpen) {
      clearTimeout(glideTimerRef.current);
      heldRef.current = true;
      return;
    }
    const last = lastFixRef.current;
    const now = performance.now();
    const engaging = !last || last.tripId !== tripId;
    const moved = !last || last.lat !== position.lat || last.lon !== position.lon;
    // Coming back from a hold is a re-centre like any other.
    const insetChanged = !last || last.inset !== inset || heldRef.current;
    heldRef.current = false;
    if (!engaging && !moved && !insetChanged) return;
    lastFixRef.current = { at: !last || moved ? now : last.at, inset, ...position, tripId };

    // This camera now owns the view; a stop fly still settling must not pull back.
    releaseAnchor(map);

    // The panel usually finishes loading while the engage fly is still in the
    // air. A plain pan would stop that fly at whatever fractional zoom it had
    // reached, so anything arriving mid-fly re-aims the fly at the same zoom.
    const engage = engageRef.current;
    if (engaging || (engage && now < engage.until)) {
      const zoom = engaging || !engage ? Math.max(map.getZoom(), FOLLOW_MIN_ZOOM) : engage.zoom;
      engageRef.current = { until: now + ENGAGE_FLY_MS, zoom };
      catchUp(position.lat, position.lon, zoom, ENGAGE_FLY_MS);
      // Another camera move can land inside the fly (a line being framed as
      // its stops arrive) and leave the map zoomed out on the wrong place, with
      // nothing due to correct it until the vehicle next moves. Check once.
      clearTimeout(arrivalCheckRef.current);
      arrivalCheckRef.current = setTimeout(() => {
        const fix = lastFixRef.current;
        if (!fix || fanOpenRef.current || map.getZoom() >= zoom) return;
        engageRef.current = { until: performance.now() + ENGAGE_FLY_MS, zoom };
        catchUp(fix.lat, fix.lon, zoom, ENGAGE_FLY_MS);
      }, ENGAGE_FLY_MS + 300);
      return;
    }
    engageRef.current = null;

    // Glide only when the marker eases too; it snaps after a long gap or when
    // zoomed out (same conditions as the ticker), and so should the camera.
    const markerEases =
      moved &&
      !insetChanged &&
      now - last.at <= VEHICLE_SNAP_GAP_MS &&
      map.getZoom() >= VEHICLE_ANIMATE_MIN_ZOOM;
    if (markerEases) {
      clearTimeout(glideTimerRef.current);
      map.panTo(centerForVisible(map, [position.lat, position.lon]), {
        animate: true,
        duration: VEHICLE_EASE_MS / 1000,
        easeLinearity: 1,
      });
    } else {
      catchUp(position.lat, position.lon, map.getZoom(), RECENTRE_MS);
    }
  }, [position, tripId, inset, fanOpen, map, catchUp]);

  return null;
}
