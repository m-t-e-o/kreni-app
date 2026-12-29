import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ParsedTripUpdate, ParsedVehiclePosition } from '../utils/realtime';

type VehicleFocusState = null | {
  isFollowing: boolean;
  routeId: string;
  tripId: string;
};

/**
 * Manages vehicle focus/follow state for the route panel.
 *
 * Two facts are held here:
 *  - a vehicle is focused when `vehicleFocus.tripId` is set (`activeTripId`)
 *  - the map is locked to it when `vehicleFocus.isFollowing` is true
 *
 * Following is not a separate action: picking a vehicle — on the map, from a
 * stop's departures, off the line diagram — is asking to watch it, so focus
 * always starts locked. Dragging the map pauses the lock without losing the
 * vehicle, and the re-centre control resumes it.
 */
export function useVehicleFollow(
  selectedRouteId: null | string,
  vehiclePositions: Map<string, ParsedVehiclePosition>,
  tripUpdates: Map<string, ParsedTripUpdate>
) {
  const [vehicleFocus, setVehicleFocus] = useState<VehicleFocusState>(null);
  const [zoomToRouteTrigger, setZoomToRouteTrigger] = useState<number>(0);

  const vehicleFocusRef = useRef(vehicleFocus);
  useEffect(() => {
    vehicleFocusRef.current = vehicleFocus;
  }, [vehicleFocus]);

  // Clear focus when the route changes, UNLESS the route change was triggered
  // by focusing a vehicle on that specific route.
  useEffect(() => {
    if (selectedRouteId && vehicleFocusRef.current?.routeId === selectedRouteId) return;
    setVehicleFocus(null);
  }, [selectedRouteId]);

  const activeTripId = vehicleFocus?.tripId ?? null;

  const followedRawPos = activeTripId ? (vehiclePositions.get(activeTripId) ?? null) : null;
  // Keyed on the coordinates so the object only changes when the vehicle moves:
  // it is a prop of the memoized MapView.
  const followedLat = followedRawPos?.latitude;
  const followedLon = followedRawPos?.longitude;
  const followedVehiclePos = useMemo(
    () =>
      followedLat === undefined || followedLon === undefined
        ? null
        : { lat: followedLat, lon: followedLon },
    [followedLat, followedLon]
  );
  const followedTripUpdate = activeTripId ? (tripUpdates.get(activeTripId) ?? null) : null;

  /** Focus a vehicle and lock the map to it. */
  const focusVehicle = useCallback(
    (tripId: string, opts?: { routeId?: string }) => {
      setVehicleFocus((prev) => {
        const routeId = opts?.routeId ?? selectedRouteId;
        if (!routeId) return prev;
        return { isFollowing: true, routeId, tripId };
      });
    },
    [selectedRouteId]
  );

  /** Resume following the focused vehicle after a drag paused it. */
  const handleResumeFollowing = useCallback(() => {
    setVehicleFocus((prev) => (prev ? { ...prev, isFollowing: true } : null));
  }, []);

  /** Pause following but keep the vehicle focused (the user dragged the map). */
  const handleStopFollowing = useCallback(() => {
    setVehicleFocus((prev) => (prev ? { ...prev, isFollowing: false } : null));
  }, []);

  /** Clear the focused vehicle, returning to the route overview and re-zooming to it. */
  const handleClearVehicleFocus = useCallback(() => {
    setVehicleFocus(null);
    setZoomToRouteTrigger(Date.now());
  }, []);

  return {
    activeTripId,
    focusVehicle,
    followedTripUpdate,
    followedVehicleParsedPos: followedRawPos,
    followedVehiclePos,
    handleClearVehicleFocus,
    handleResumeFollowing,
    handleStopFollowing,
    vehicleFocus,
    zoomToRouteTrigger,
  };
}
