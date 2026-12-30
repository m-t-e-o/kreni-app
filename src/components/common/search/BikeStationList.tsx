import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { BikePlace } from '../../../utils/nearbyBikes';

import { useBikeFavourites } from '../../../hooks/useBikeFavourites';
import { useBikeStations } from '../../../hooks/useBikeStations';
import { searchBikeStations } from '../../../utils/nearbyBikes';
import { BikeStationRow } from '../BikeStationRow';

interface BikeStationListProps {
  onSelect: (place: BikePlace) => void;
  searchQuery: string;
}

/** Every Bajs station by name, starred ones first. */
export function BikeStationList({ onSelect, searchQuery }: BikeStationListProps) {
  const { t } = useTranslation();
  const { loading, stations } = useBikeStations(true);
  const { isFavourite } = useBikeFavourites();
  // Decided once, on opening: a row must not jump away from the finger that stars it.
  const [startedFavourite] = useState(() => isFavourite);
  const shown = useMemo(
    () => searchBikeStations(stations, searchQuery, startedFavourite),
    [searchQuery, startedFavourite, stations]
  );

  if (shown.length === 0) {
    return (
      <div className="p-8 text-center text-base-content/50">
        {loading ? (
          <span className="loading loading-spinner loading-sm" />
        ) : stations.length === 0 ? (
          t('bikes.listUnavailable')
        ) : (
          t('search.emptyNoResults')
        )}
      </div>
    );
  }

  return (
    <div className="divide-y divide-base-300">
      {shown.map((station) => (
        <BikeStationRow
          bikes={station.bikes_available_to_rent}
          key={station.uid}
          onSelect={onSelect}
          place={station}
        />
      ))}
    </div>
  );
}
