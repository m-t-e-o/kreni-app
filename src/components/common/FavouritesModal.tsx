/**
 * Small modal with everything the rider has starred — stops and lines — for one
 * tap to any of them. Mounted only while open.
 */

import { Star, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { Favourites } from '../../utils/favourites';
import type { Route, Stop } from '../../utils/gtfs';
import type { BikePlace } from '../../utils/nearbyBikes';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { useBikeStations } from '../../hooks/useBikeStations';
import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { MARK_AMBER } from '../../utils/routeStyle';
import { BikeStationRow } from './BikeStationRow';
import { RouteList } from './search/RouteList';
import { TerminalStopRow } from './search/TerminalStopRow';

interface FavouritesModalProps {
  favourites: Favourites;
  onClose: () => void;
  onSelectBikeStation: (place: BikePlace) => void;
  onSelectRoute: (routeId: string, routeType: number) => void;
  onSelectStop: (stopId: string) => void;
  routesById: Map<string, Route>;
  stopsById: Map<string, Stop>;
}

const HEADING_CLASS =
  'px-4 pt-3 pb-1 text-xs font-bold uppercase tracking-wide text-base-content/60';

export function FavouritesModal({
  favourites,
  onClose,
  onSelectBikeStation,
  onSelectRoute,
  onSelectStop,
  routesById,
  stopsById,
}: FavouritesModalProps) {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();
  const favouriteRouteIds = useSettingsStore((s) => s.favouriteRouteIds);
  const toggleFavouriteRoute = useSettingsStore((s) => s.toggleFavouriteRoute);
  const toggleFavouriteStop = useSettingsStore((s) => s.toggleFavouriteStop);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const { bikes, count, routes, stops } = favourites;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The last star was taken off: nothing left to pick from.
  useEffect(() => {
    if (count === 0) onClose();
  }, [count, onClose]);

  if (count === 0) return null;

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
        style={{ animation: 'backdrop-fade-in 0.15s ease-out' }}
      />

      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="relative w-full max-w-sm max-h-[min(70dvh,32rem)] bg-base-100 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        role="dialog"
        style={{ animation: 'modal-fade-in 0.2s ease-out' }}
      >
        <div className="flex items-center gap-2 py-2 pl-4 pr-2 border-b border-base-300 shrink-0">
          <Star className="w-5 h-5 shrink-0" color={MARK_AMBER} fill={MARK_AMBER} />
          <h2 className="text-lg font-bold flex-1 min-w-0" id={titleId}>
            {t('favouritesModal.title')}
          </h2>
          <button
            aria-label={t('common.close')}
            className="btn btn-ghost btn-circle btn-sm min-h-[44px] min-w-[44px]"
            onClick={onClose}
            ref={closeRef}
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-2">
          {stops.length > 0 && (
            <section>
              <h3 className={HEADING_CLASS}>{t('favouritesModal.stops')}</h3>
              <div className="divide-y divide-base-300">
                {stops.map((stop) => (
                  <div className="flex items-stretch" key={stop.id}>
                    <div className="flex-1 min-w-0">
                      <TerminalStopRow
                        dataDir={dataDir}
                        onSelect={() => {
                          trackEvent('stop_selected', { stop_id: stop.id, stop_name: stop.name });
                          onClose();
                          onSelectStop(stop.id);
                        }}
                        routesById={routesById}
                        showName
                        stop={stop}
                        stopsById={stopsById}
                      />
                    </div>
                    <button
                      className="px-3 min-h-[52px] flex items-center"
                      onClick={() => {
                        trackEvent('favourite_toggled', {
                          action: 'remove',
                          item_type: 'stop',
                          stop_id: stop.id,
                        });
                        toggleFavouriteStop(stop.id);
                      }}
                      title={t('search.favouriteRemove')}
                      type="button"
                    >
                      <Star className="w-4 h-4" color={MARK_AMBER} fill={MARK_AMBER} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {bikes.length > 0 && (
            <section>
              <h3 className={HEADING_CLASS}>{t('favouritesModal.bikes')}</h3>
              <FavouriteBikes
                onSelect={(place) => {
                  onClose();
                  onSelectBikeStation(place);
                }}
                places={bikes}
              />
            </section>
          )}

          {routes.length > 0 && (
            <section>
              <h3 className={HEADING_CLASS}>{t('favouritesModal.lines')}</h3>
              <RouteList
                favouriteRouteIds={favouriteRouteIds}
                filteredRoutes={routes}
                onSelectRoute={(route) => {
                  onClose();
                  onSelectRoute(route.id, route.type);
                }}
                searchQuery=""
                toggleFavouriteRoute={toggleFavouriteRoute}
              />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** Listed from what was saved, so they are there before (or without) the live numbers. */
function FavouriteBikes({
  onSelect,
  places,
}: {
  onSelect: (place: BikePlace) => void;
  places: BikePlace[];
}) {
  const { stations } = useBikeStations(true);
  return (
    <div className="divide-y divide-base-300">
      {places.map((place) => (
        <BikeStationRow
          bikes={stations.find((s) => s.uid === place.uid)?.bikes_available_to_rent}
          key={place.uid}
          onSelect={onSelect}
          place={place}
        />
      ))}
    </div>
  );
}
