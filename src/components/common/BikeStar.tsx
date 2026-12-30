import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { BikePlace } from '../../utils/nearbyBikes';

import { useBikeFavourites } from '../../hooks/useBikeFavourites';
import { MARK_AMBER } from '../../utils/routeStyle';

/** Adds a Bajs station to the favourites, or takes it off. */
export function BikeStar({ className = '', place }: { className?: string; place: BikePlace }) {
  const { t } = useTranslation();
  const { isFavourite, toggle } = useBikeFavourites();
  const saved = isFavourite(place.uid);
  const label = t(saved ? 'search.favouriteRemove' : 'search.favouriteAdd');
  return (
    <button
      aria-label={label}
      aria-pressed={saved}
      className={`flex items-center justify-center text-base-content/30 hover:text-warning transition-colors ${className}`}
      onClick={() => toggle(place)}
      title={label}
      type="button"
    >
      <Star
        className="w-4 h-4"
        color={saved ? MARK_AMBER : 'currentColor'}
        fill={saved ? MARK_AMBER : 'none'}
      />
    </button>
  );
}
