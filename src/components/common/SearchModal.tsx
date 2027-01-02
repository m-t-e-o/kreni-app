/**
 * Search modal – lines and stations in one list, with the tram map and a few
 * shortcuts before anything is typed. Opens from the floating search bar on the map.
 */

import { ArrowLeft, X } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../utils/gtfs';
import type { BikePlace } from '../../utils/nearbyBikes';

import { useBikesEnabled } from '../../hooks/useBikeStations';
import { useSearchModal } from '../../hooks/useSearchModal';
import { BikeStationList } from './search/BikeStationList';
import { SearchField } from './search/SearchField';
import { SearchResults } from './search/SearchResults';
import { SearchStart } from './search/SearchStart';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBikeStation: (place: BikePlace) => void;
  onSelectRoute: (routeId: string, routeType: number, directionFilter?: 'A' | 'B') => void;
  onSelectStop: (stopId: string) => void;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
}

export const SearchModal = memo(function SearchModal(props: SearchModalProps) {
  const { t } = useTranslation();
  const {
    bikesOpen,
    config,
    handleSelectRoute,
    handleSelectStop,
    platformsOf,
    results,
    routesById,
    searchInputRef,
    searchQuery,
    setBikesOpen,
    setSearchQuery,
    sharedNameRows,
    shortcuts,
  } = useSearchModal(props);
  const showBikes = useBikesEnabled();

  if (!props.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[3000] flex items-start justify-center">
      {/* Backdrop */}
      <div className="scrim absolute inset-0" onClick={props.onClose} />

      {/* Modal */}
      <div
        aria-label={t('search.title')}
        aria-modal="true"
        className="modal-card-safe relative w-full max-w-lg mx-2 bg-base-100 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        role="dialog"
        style={{ animation: 'modal-fade-in 0.2s ease-out' }}
      >
        <div className="flex items-center gap-1 border-b border-base-300 py-3 pl-3 pr-1.5">
          <div className="min-w-0 flex-1">
            <SearchField
              inputRef={searchInputRef}
              onChange={setSearchQuery}
              placeholder={
                bikesOpen ? t('search.placeholder.bikeStation') : t('search.placeholder.any')
              }
              value={searchQuery}
            />
          </div>
          <button
            aria-label={t('common.close')}
            className="btn btn-ghost btn-circle btn-sm min-h-[44px] min-w-[44px]"
            onClick={props.onClose}
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain">
          {bikesOpen ? (
            <>
              <button
                className="flex h-11 items-center gap-2 px-4 text-sm font-semibold text-base-content/70"
                onClick={() => setBikesOpen(false)}
                type="button"
              >
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {t('search.backFromBikes')}
              </button>
              <BikeStationList
                onSelect={(place) => {
                  props.onClose();
                  props.onSelectBikeStation(place);
                }}
                searchQuery={searchQuery}
              />
            </>
          ) : searchQuery.trim() ? (
            <SearchResults
              dataDir={config.dataDir}
              hasMore={results.hasMore}
              onSelectRoute={handleSelectRoute}
              onSelectStop={handleSelectStop}
              platformsOf={platformsOf}
              query={searchQuery}
              routesById={routesById}
              rows={results.rows}
              sharedNames={sharedNameRows}
              stopsById={props.stopsById}
            />
          ) : (
            <SearchStart
              onOpenBikes={showBikes ? () => setBikesOpen(true) : undefined}
              onSelectRoute={handleSelectRoute}
              onSelectStop={handleSelectStop}
              shortcuts={shortcuts}
            />
          )}
        </div>
      </div>
    </div>
  );
});
