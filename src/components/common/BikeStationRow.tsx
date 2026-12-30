import { Bike } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { BikePlace } from '../../utils/nearbyBikes';

import { bikeStationName } from '../../utils/nearbyBikes';
import { BikeStar } from './BikeStar';

interface BikeStationRowProps {
  /** Rentable now; undefined while that is not known. */
  bikes: number | undefined;
  onSelect: (place: BikePlace) => void;
  place: BikePlace;
}

/** A Bajs station in a list: name, bikes to rent, star. */
export function BikeStationRow({ bikes, onSelect, place }: BikeStationRowProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-stretch hover:bg-base-200 transition-colors">
      <button
        className="flex-1 min-w-0 flex items-center gap-3 py-2 pl-4 min-h-[52px] text-left active:opacity-70"
        onClick={() => onSelect(place)}
        type="button"
      >
        <Bike aria-hidden className="w-4 h-4 text-base-content/40 shrink-0" />
        <span className="flex-1 min-w-0 text-sm font-medium leading-tight">
          {bikeStationName(place.name)}
        </span>
        {bikes !== undefined && (
          <span
            className={`shrink-0 text-xs tabular-nums ${
              bikes > 0 ? 'font-semibold' : 'text-base-content/50'
            }`}
          >
            {t('cyclingMode.favouriteNextbikeRentableBikes', { count: bikes })}
          </span>
        )}
      </button>
      <BikeStar className="px-3" place={place} />
    </div>
  );
}
