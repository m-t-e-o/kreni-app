/**
 * An open Bajs station: the counterpart of StopInfoBar, in the same place on
 * screen. Below the bikes one row leads to the transit stop it belongs to; the
 * departures are there, not here, since who opens this is asking about bikes.
 */

import { Bike, ChevronRight, MapPin, X } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { BajsStation } from '../../hooks/useNextbikeData';
import type { Route, Stop } from '../../utils/gtfs';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { useBikeStations } from '../../hooks/useBikeStations';
import { useMapTopOverlay } from '../../hooks/useMapTopOverlay';
import { useSiblingPlatformRoutes } from '../../hooks/useSiblingPlatformRoutes';
import { formatRoughDistance, haversineMeters } from '../../utils/format';
import {
  BIKES_ALTERNATIVE_METERS,
  bikeStationName,
  childSeatBikes,
  nearestBikes,
} from '../../utils/nearbyBikes';
import { groupNearbyStops, mergeRoutes } from '../../utils/nearbyStops';
import { NEXTBIKE_APP_BASE_URL } from '../../utils/nextbikeAppLinks';
import { stopGroupKey } from '../../utils/searchUtils';
import { BikeStar } from './BikeStar';
import { RouteBadge } from './RouteBadge';

/** Further than this a stop is not "at" the station any more. */
const STOP_RADIUS_KM = 0.5;

/** Line badges next to the stop's name; the rest is a "+N". */
const ROUTES_SHOWN = 4;

interface BikeStationBarProps {
  /** The stop the station was opened from: shown instead of the closest one. */
  fromStop: null | Stop;
  onClose: () => void;
  onSelectStation: (station: BajsStation) => void;
  onSelectStop: (stopId: string) => void;
  platformStops: Stop[];
  routesById: Map<string, Route>;
  uid: number;
}

export function BikeStationBar({
  fromStop,
  onClose,
  onSelectStation,
  onSelectStop,
  platformStops,
  routesById,
  uid,
}: BikeStationBarProps) {
  const { t } = useTranslation();
  const barRef = useMapTopOverlay();
  const { loading, stations } = useBikeStations(true);
  const station = stations.find((s) => s.uid === uid);

  const alternative =
    station && station.bikes_available_to_rent === 0
      ? nearestBikes(
          stations,
          { lat: station.lat, lon: station.lng },
          { limit: 1, radiusMeters: BIKES_ALTERNATIVE_METERS }
        )[0]
      : undefined;
  const childSeats = station
    ? Math.min(childSeatBikes(station), station.bikes_available_to_rent)
    : 0;

  return (
    <div
      className="fixed left-2 right-2 sm:left-4 sm:right-auto sm:w-96 z-[1150] bg-base-100 rounded-xl shadow-2xl flex flex-col overflow-hidden top-[calc(4rem+env(safe-area-inset-top))] sm:top-[calc(5rem+env(safe-area-inset-top))] max-h-[calc(100dvh-5rem-env(safe-area-inset-top))] sm:max-h-[calc(100dvh-6rem-env(safe-area-inset-top))]"
      data-testid="bike-station-panel"
      ref={barRef}
      style={{ animation: 'modal-fade-in 0.2s ease-out' }}
    >
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
        <div className="flex items-start gap-2">
          <Bike aria-hidden className="w-5 h-5 shrink-0 mt-0.5 text-base-content/70" />
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-base leading-tight">
              {station ? bikeStationName(station.name) : t('bikes.station')}
            </h2>
            {station && <p className="text-xs text-base-content/60 mt-0.5">{t('bikes.station')}</p>}
          </div>
          {station && (
            <BikeStar className="btn btn-ghost btn-circle btn-sm -mt-1" place={station} />
          )}
          <button
            aria-label={t('common.close')}
            className="btn btn-ghost btn-circle btn-sm -mt-1 -mr-1 shrink-0"
            onClick={onClose}
            type="button"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!station ? (
          <div className="py-4 text-sm text-base-content/60">
            {loading ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              t('bikes.unavailable')
            )}
          </div>
        ) : (
          <>
            <dl className="flex gap-8 mt-3">
              <Figure
                label={t('bikes.bikes', { count: station.bikes_available_to_rent })}
                note={childSeats > 0 ? t('bikes.withChildSeat', { count: childSeats }) : null}
                value={station.bikes_available_to_rent}
              />
              <Figure
                label={t('bikes.freeRacks', { count: station.free_racks })}
                value={station.free_racks}
              />
            </dl>

            {alternative ? (
              <button
                className="mt-1 min-h-11 text-left text-sm font-semibold underline underline-offset-4"
                onClick={() => onSelectStation(alternative.station)}
                type="button"
              >
                {t('bikes.nearestWithBikes', { name: bikeStationName(alternative.station.name) })}
              </button>
            ) : (
              <a
                className="mt-1 min-h-11 inline-flex items-center text-sm font-semibold underline underline-offset-4"
                href={NEXTBIKE_APP_BASE_URL}
                rel="noopener noreferrer"
                target="_blank"
              >
                {t('cyclingMode.nextbikeOpenApp')}
              </a>
            )}

            <StationStop
              fromStop={fromStop}
              lat={station.lat}
              lng={station.lng}
              onSelectStop={onSelectStop}
              platformStops={platformStops}
              routesById={routesById}
            />
          </>
        )}
      </div>
    </div>
  );
}

function Figure({ label, note, value }: { label: string; note?: null | string; value: number }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-sm">
        {label}
        {note && <span className="block text-xs text-base-content/60">{note}</span>}
      </dt>
      <dd className="text-3xl font-bold leading-none tabular-nums">{value}</dd>
    </div>
  );
}

/** The transit stop at the station, in one row: its departures are one tap away. */
function StationStop({
  fromStop,
  lat,
  lng,
  onSelectStop,
  platformStops,
  routesById,
}: Pick<BikeStationBarProps, 'fromStop' | 'onSelectStop' | 'platformStops' | 'routesById'> & {
  lat: number;
  lng: number;
}) {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();

  const group = useMemo(() => {
    const key = fromStop && stopGroupKey(fromStop);
    const candidates = key ? platformStops.filter((s) => stopGroupKey(s) === key) : platformStops;
    const radiusKm = key ? Infinity : STOP_RADIUS_KM;
    return groupNearbyStops(candidates, { lat, lon: lng }, { limit: 1, radiusKm })[0] ?? null;
  }, [fromStop, lat, lng, platformStops]);

  const platformIds = useMemo(() => group?.platforms.map((p) => p.id) ?? [], [group]);
  const { routeMap, terminusSet } = useSiblingPlatformRoutes(platformIds, routesById, { dataDir });

  if (!group) return null;
  // Nobody boards at an arrivals-only platform; the closest of the others opens.
  const boardable = group.platforms.filter(
    (p) => !terminusSet.has(p.id) && (routeMap.get(p.id)?.length ?? 0) > 0
  );
  const target = fromStop ?? boardable[0] ?? group.platforms[0];
  const distance = haversineMeters(lat, lng, target.lat, target.lon);
  const routes = mergeRoutes(boardable.map((p) => routeMap.get(p.id) ?? []));
  const hidden = routes.length - ROUTES_SHOWN;

  return (
    <button
      className="-mx-4 -mb-4 mt-2 flex w-[calc(100%+2rem)] items-center gap-3 border-t border-base-300 px-4 py-3 text-left transition-colors hover:bg-base-200 active:bg-base-300"
      onClick={() => onSelectStop(target.id)}
      type="button"
    >
      <MapPin aria-hidden className="w-5 h-5 shrink-0 text-base-content/50" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{group.name}</span>
        <span className="mt-0.5 flex h-4 items-center gap-1 text-xs text-base-content/60">
          <span className="mr-1 shrink-0">
            {t('bikes.about', { distance: formatRoughDistance(distance, t) })}
          </span>
          {routes.slice(0, ROUTES_SHOWN).map((route) => (
            <RouteBadge className="badge-xs" key={route.id} route={route} />
          ))}
          {hidden > 0 && <span>+{hidden}</span>}
        </span>
      </span>
      <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-base-content/40" />
    </button>
  );
}
