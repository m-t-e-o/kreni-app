/**
 * Component to handle zooming when parent stations are clicked
 */

import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

import { flyToVisible } from './mapCamera';

interface ParentStationZoomControllerProps {
  onZoomComplete: () => void;
  zoomTarget: null | { lat: number; lon: number; zoom?: number };
}

export function ParentStationZoomController({
  onZoomComplete,
  zoomTarget,
}: ParentStationZoomControllerProps) {
  const map = useMap();

  useEffect(() => {
    if (zoomTarget) {
      // Zoom to provided level (fallback to 17). The stop's bar opens over the
      // top of the map as this starts, so aim below where it is going to be.
      flyToVisible(map, [zoomTarget.lat, zoomTarget.lon], zoomTarget.zoom ?? 17, {
        anticipatePanel: true,
      });

      // Clear the zoom target after animation completes
      const timer = setTimeout(() => {
        onZoomComplete();
      }, 1000); // Give time for animation to complete

      return () => clearTimeout(timer);
    }
  }, [zoomTarget, map, onZoomComplete]);

  return null;
}
