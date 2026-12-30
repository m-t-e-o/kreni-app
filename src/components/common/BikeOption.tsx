import { Bike } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { BajsStation } from '../../hooks/useNextbikeData';
import type { NearbyBikes } from '../../utils/nearbyBikes';

import { formatRoughDistance } from '../../utils/format';
import { bikeStationName } from '../../utils/nearbyBikes';

interface BikeOptionProps {
  bikes: NearbyBikes;
  /** How far it is, in the words of the list it is in. */
  distanceLabel?: string;
  onSelect: (station: BajsStation) => void;
  /** Name the station too, and fill the row: for a list of several. */
  wide?: boolean;
}

/** "7 bikes, about 100 m": a Bajs station offered from a transit stop. */
export function BikeOption({ bikes, distanceLabel, onSelect, wide = false }: BikeOptionProps) {
  const { t } = useTranslation();
  const { distanceMeters, station } = bikes;
  const distance =
    distanceLabel ?? t('bikes.about', { distance: formatRoughDistance(distanceMeters, t) });
  const name = bikeStationName(station.name);

  return (
    <button
      className={`flex min-h-11 min-w-0 items-center gap-2 text-left text-sm transition-opacity hover:opacity-70 ${
        wide ? 'w-full' : ''
      }`}
      onClick={() => onSelect(station)}
      title={name}
      type="button"
    >
      <Bike aria-hidden className="h-[18px] w-[18px] shrink-0" />
      <span className="shrink-0 font-semibold">
        {t('cyclingMode.favouriteNextbikeRentableBikes', {
          count: station.bikes_available_to_rent,
        })}
      </span>
      <span className={`truncate text-xs text-base-content/60 ${wide ? 'ml-auto' : ''}`}>
        {wide ? `${name}, ${distance}` : distance}
      </span>
    </button>
  );
}
