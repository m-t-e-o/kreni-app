import { Bike, Bus, MapPin, TrainFront } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { FilterType } from '../../../utils/searchUtils';

import { MODE_INK, routeTypeColor } from '../../../utils/routeStyle';

interface CategoryPillsProps {
  categories: FilterType[];
  onSelect: (category: FilterType) => void;
  selected: FilterType;
}

const NEUTRAL = { backgroundColor: 'var(--color-base-content)', color: 'var(--color-base-100)' };
const mode = (routeType: number) => ({
  backgroundColor: routeTypeColor(routeType),
  color: MODE_INK,
});

/** The selected pill is filled: vehicles in their own colour, places in the text colour. */
const CATEGORIES = {
  bajs: { active: NEUTRAL, Icon: Bike, label: 'search.tabs.bikes' },
  bus: { active: mode(3), Icon: Bus, label: 'search.tabs.buses' },
  stanice: { active: NEUTRAL, Icon: MapPin, label: 'search.tabs.stations' },
  trains: { active: mode(2), Icon: TrainFront, label: 'search.tabs.trains' },
  tram: { active: mode(0), Icon: TrainFront, label: 'search.tabs.trams' },
} as const;

/** What to search in. One row that scrolls sideways when the labels do not fit. */
export function CategoryPills({ categories, onSelect, selected }: CategoryPillsProps) {
  const { t } = useTranslation();
  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none]">
      {categories.map((category) => {
        const { active, Icon, label } = CATEGORIES[category];
        const isSelected = category === selected;
        return (
          <button
            aria-pressed={isSelected}
            className={`flex h-11 shrink-0 grow items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm transition-colors ${
              isSelected
                ? 'font-bold'
                : 'bg-base-200 font-medium text-base-content/70 hover:bg-base-300'
            }`}
            key={category}
            onClick={(e) => {
              // A pill half off the edge slides fully into view once picked.
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
              onSelect(category);
            }}
            style={isSelected ? active : undefined}
            type="button"
          >
            <Icon aria-hidden className="h-4 w-4 shrink-0" />
            {t(label)}
          </button>
        );
      })}
    </div>
  );
}
