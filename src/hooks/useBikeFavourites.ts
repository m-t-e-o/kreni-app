import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type { MapPlaceFavourite } from '../types/mapPlaceFavourite';
import type { BikePlace } from '../utils/nearbyBikes';

import { MAX_MAP_PLACE_FAVOURITES, useSettingsStore } from '../stores/settingsStore';
import { trackEvent } from '../utils/analytics';

/**
 * Starred Bajs stations. They are the cycling map's saved places, so a star set
 * on either map is there on the other.
 */
export function useBikeFavourites(): {
  isFavourite: (uid: number) => boolean;
  toggle: (place: BikePlace) => void;
} {
  const { t } = useTranslation();
  const saved = useSettingsStore((s) => s.mapPlaceFavouritesCycling);
  const toggleMapPlaceFavourite = useSettingsStore((s) => s.toggleMapPlaceFavourite);

  const isFavourite = useCallback(
    (uid: number) => saved.some((place) => bikeFavouriteUid(place) === uid),
    [saved]
  );

  const toggle = useCallback(
    ({ lat, lng, name, uid }: BikePlace) => {
      const result = toggleMapPlaceFavourite({
        lat,
        layerId: 'nextbikeStations',
        lng,
        scope: 'cycling',
        sourceId: String(uid),
        title: name,
      });
      if (result === 'at_cap') {
        window.alert(t('mapSavedPlaces.atCap', { max: MAX_MAP_PLACE_FAVOURITES }));
        return;
      }
      trackEvent('favourite_toggled', {
        action: result === 'added' ? 'add' : 'remove',
        item_type: 'bike_station',
      });
    },
    [t, toggleMapPlaceFavourite]
  );

  return { isFavourite, toggle };
}

/** The station a saved cycling place stands for, or null for any other kind of place. */
function bikeFavouriteUid(place: MapPlaceFavourite): null | number {
  return place.layerId === 'nextbikeStations' ? Number(place.sourceId) || null : null;
}
