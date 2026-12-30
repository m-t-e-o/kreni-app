import type { LatLngBounds } from 'leaflet';

import { MAP_ZOOM_ROAD_CLOSURES_MIN } from '../components/Map/mapZoomConstants';
import { useMapViewport } from './useMapBounds';

/** Skip road closures when zoomed out; when zoomed in, use `bounds` to cull those off screen. */
export function useStaticLayerRenderGate(): {
  bounds: LatLngBounds;
  shouldRenderDetail: boolean;
} {
  const { bounds, zoom } = useMapViewport();
  const threshold = MAP_ZOOM_ROAD_CLOSURES_MIN;
  return {
    bounds,
    shouldRenderDetail: zoom > threshold,
  };
}
