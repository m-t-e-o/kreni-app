import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

import type { Stop } from '../../utils/gtfs';

import { selectTopOverlayBottom, useMapOverlayStore } from '../../stores/mapOverlayStore';

interface SelectedStopWatcherProps {
  onVisibleChange: (visible: boolean) => void;
  stop: Stop;
}

/**
 * Tells whether the open stop can be seen: on the map, and not under the card
 * lying over its top. Reported once the map rests, so a flight to the stop does
 * not count as having lost it.
 */
export function SelectedStopWatcher({ onVisibleChange, stop }: SelectedStopWatcherProps) {
  const map = useMap();

  useEffect(() => {
    const report = () => {
      const { x, y } = map.latLngToContainerPoint([stop.lat, stop.lon]);
      const size = map.getSize();
      const top = selectTopOverlayBottom(useMapOverlayStore.getState());
      onVisibleChange(x >= 0 && x <= size.x && y >= top && y <= size.y);
    };
    map.on('moveend', report);
    return () => {
      map.off('moveend', report);
      onVisibleChange(true);
    };
  }, [map, onVisibleChange, stop.lat, stop.lon]);

  return null;
}
