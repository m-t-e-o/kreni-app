import { Star, X } from 'lucide-react';
import { type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../../utils/gtfs';
import type { FilterType } from '../../../utils/searchUtils';

import { isNightRoute } from '../../../utils/nightLines';
import { routeBadgeColor } from '../../../utils/routeStyle';
import { NightMoon } from '../NightMoon';
import { CategoryPills } from './CategoryPills';
import { SearchField } from './SearchField';

interface GTFSModeConfig {
  dataDir: string;
  id: string;
}

interface SearchHeaderProps {
  badgeColor: string;
  config: GTFSModeConfig;
  favRoutes: Route[];
  favStops: Stop[];
  filter: FilterType;
  onClose: () => void;
  onSelectRoute: (route: Route) => void;
  onSelectStop: (stop: Stop) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  setFilter: (f: FilterType) => void;
  setSearchQuery: (q: string) => void;
  /** Offer the Bajs stations as a category. */
  showBikes: boolean;
}

export function SearchHeader({
  badgeColor,
  config,
  favRoutes,
  favStops,
  filter,
  onClose,
  onSelectRoute,
  onSelectStop,
  searchInputRef,
  searchQuery,
  setFilter,
  setSearchQuery,
  showBikes,
}: SearchHeaderProps) {
  const { t } = useTranslation();
  const isRouteFilter = filter === 'tram' || filter === 'bus' || filter === 'trains';
  const placeholder =
    filter === 'stanice'
      ? t('search.placeholder.stopName')
      : filter === 'bajs'
        ? t('search.placeholder.bikeStation')
        : t('search.placeholder.routeQuery');

  return (
    <div className="p-4 border-b border-base-300">
      {/* Title row */}
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-lg font-bold flex-1">{t('search.title')}</h2>
        <button
          aria-label={t('common.close')}
          className="btn btn-ghost btn-circle btn-sm -mr-2 min-h-[44px] min-w-[44px]"
          onClick={onClose}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <CategoryPills
        categories={
          config.id === 'train'
            ? ['trains', 'stanice']
            : ['stanice', 'tram', 'bus', ...(showBikes ? (['bajs'] as const) : [])]
        }
        onSelect={setFilter}
        selected={filter}
      />

      <div className="mt-3">
        <SearchField
          inputRef={searchInputRef}
          onChange={setSearchQuery}
          placeholder={placeholder}
          value={searchQuery}
        />
      </div>

      {/* Favourites quick access */}
      {!searchQuery && (
        <>
          {isRouteFilter && favRoutes.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1.5">
                <Star className="w-3 h-3 fill-current text-warning" />
                <span>{t('search.favourites')}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {favRoutes.map((route) => (
                  <button
                    className="badge badge-lg font-bold hover:opacity-80 transition-opacity cursor-pointer text-mode-ink"
                    key={route.id}
                    onClick={() => onSelectRoute(route)}
                    style={{
                      backgroundColor: isNightRoute(route) ? routeBadgeColor(route) : badgeColor,
                    }}
                  >
                    {route.shortName}
                    {isNightRoute(route) && <NightMoon className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>
          )}
          {filter === 'stanice' && favStops.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1.5">
                <Star className="w-3 h-3 fill-current text-warning" />
                <span>{t('search.favourites')}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {favStops.map((stop) => (
                  <button
                    className="badge badge-outline badge-lg hover:badge-primary transition-colors cursor-pointer text-xs"
                    key={stop.id}
                    onClick={() => onSelectStop(stop)}
                  >
                    {stop.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
