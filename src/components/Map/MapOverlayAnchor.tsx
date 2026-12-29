import { useEffect } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';

import { selectTopOverlayBottom, useMapOverlayStore } from '../../stores/mapOverlayStore';
import { reanchor, releaseAnchor } from './mapCamera';

/** A panel height has to last this long before the camera reacts to it. */
const SETTLE_MS = 160;

/**
 * Keeps a just-flown-to target in view while the panel above it settles.
 *
 * Selecting a stop flies the map and opens its bar at the same moment; the bar
 * then grows as departures load, and can end up over the stop the map just
 * centred. This re-aims when the panel's measured height changes, and gives
 * up the moment the user touches the map.
 */
export function MapOverlayAnchor() {
  const map = useMap();
  const inset = useMapOverlayStore(selectTopOverlayBottom);

  useMapEvents({
    dragstart: () => releaseAnchor(map),
  });

  // Wait for the height to hold: a bar passes through a taller loading state
  // for a frame or two, and chasing that would leave the target too low.
  useEffect(() => {
    const timer = setTimeout(() => reanchor(map), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [inset, map]);

  return null;
}
