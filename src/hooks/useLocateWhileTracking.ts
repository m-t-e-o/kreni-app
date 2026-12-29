import { useEffect } from 'react';

import { useNavigationStore } from '../stores/navigationStore';

interface LocateWhileTrackingDeps {
  hasLocation: boolean;
  /** A line's panel is open, with or without a vehicle picked on it. */
  lineOpen: boolean;
  /** The nearby-stops card is on screen. */
  nearbyVisible: boolean;
  openNearby: () => void;
}

/**
 * Decides what "my location" does once tracking is on:
 *   - with a line open, "where am I along it": only move the map;
 *   - with the nearby stops closed or covered by a stop, bring them back;
 *   - with the nearby stops on screen, nothing is registered and the tap stops
 *     the tracking.
 */
export function useLocateWhileTracking({
  hasLocation,
  lineOpen,
  nearbyVisible,
  openNearby,
}: LocateWhileTrackingDeps): void {
  const setLocateWhileTracking = useNavigationStore((s) => s.setLocateWhileTracking);
  const triggerLocate = useNavigationStore((s) => s.triggerLocate);

  useEffect(() => {
    if (!hasLocation || nearbyVisible) return;
    setLocateWhileTracking(() => {
      if (!lineOpen) openNearby();
      triggerLocate();
    });
    return () => setLocateWhileTracking(null);
  }, [hasLocation, lineOpen, nearbyVisible, openNearby, setLocateWhileTracking, triggerLocate]);
}
