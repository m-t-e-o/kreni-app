import { useMapEvents } from 'react-leaflet';

import { useNavigationStore } from '../../stores/navigationStore';
import { setDevLocation } from '../../utils/devLocation';

/** Development only: a right click (long press) on the map puts the user there. */
export function DevLocationPicker() {
  useMapEvents({
    contextmenu: ({ latlng, originalEvent }) => {
      originalEvent.preventDefault();
      setDevLocation({ latitude: latlng.lat, longitude: latlng.lng });
      const { isTracking, onLocateClick } = useNavigationStore.getState();
      if (!isTracking) onLocateClick?.();
    },
  });
  return null;
}
