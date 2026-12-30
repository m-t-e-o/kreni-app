/**
 * The stops around the user, with what leaves from them next.
 *
 * Opens small, showing only the closest stop: that answers "what is coming
 * here" without a tap and leaves the map in view. Expanding it lists the rest.
 */

import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { NearbyList } from '../../hooks/useNearbyList';
import type { BajsStation } from '../../hooks/useNextbikeData';
import type { Route, Stop } from '../../utils/gtfs';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { useBikeStations } from '../../hooks/useBikeStations';
import { useMapTopOverlay } from '../../hooks/useMapTopOverlay';
import { BIKES_ALTERNATIVE_METERS, nearestBikes } from '../../utils/nearbyBikes';
import { groupNearbyStops, walkMinutes } from '../../utils/nearbyStops';
import { BikeOption } from './BikeOption';
import { NearbyStopGroup } from './NearbyStopGroup';

const MAX_GROUPS = 12;
/** Every listed stop downloads its timetable, so the far ones wait to be asked for. */
const FIRST_GROUPS = 4;
/** Departures count in whole minutes; no need to recompute every second. */
const TICK_MS = 10_000;

const FOOTER_BUTTON_CLASS =
  'min-h-[44px] flex-1 px-2 text-sm font-semibold hover:bg-base-200 active:bg-base-300 transition-colors';

interface NearbyStopsModalProps {
  /** Outlives this card, which unmounts while a stop is open over it. */
  list: NearbyList;
  listExpanded: boolean;
  onClose: () => void;
  onListExpandedChange: (expanded: boolean) => void;
  onSelectBikeStation: (station: BajsStation) => void;
  onSelectStop: (stopId: string) => void;
  routesById: Map<string, Route>;
  /** Platform stops only (locationType === 0) to search against */
  stops: Stop[];
  stopsById: Map<string, Stop>;
}

export function NearbyStopsModal({
  list,
  listExpanded,
  onClose,
  onListExpandedChange,
  onSelectBikeStation,
  onSelectStop,
  routesById,
  stops,
  stopsById,
}: NearbyStopsModalProps) {
  const { t } = useTranslation();
  const { nearbyRadiusKm } = useGTFSMode();
  // The map aims below this card, so it needs to know how tall it currently is.
  const cardRef = useMapTopOverlay();
  const { openStations, position, recallScroll, rememberScroll, showAll } = list;

  // Once, on opening: later changes of the list must not move it under the user.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const scrollRestoredRef = useRef(false);
  useLayoutEffect(() => {
    if (scrollRestoredRef.current || !scrollerRef.current) return;
    scrollRestoredRef.current = true;
    scrollerRef.current.scrollTop = recallScroll();
  }, [recallScroll]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, []);

  const groups = useMemo(
    () =>
      position
        ? groupNearbyStops(stops, position, { limit: MAX_GROUPS, radiusKm: nearbyRadiusKm })
        : [],
    [stops, position, nearbyRadiusKm]
  );
  const { stations } = useBikeStations(true);
  const bikes = useMemo(
    () =>
      position
        ? nearestBikes(stations, position, { limit: 1, radiusMeters: BIKES_ALTERNATIVE_METERS })[0]
        : undefined,
    [position, stations]
  );
  const bikeRow = bikes && (
    <div className="shrink-0 border-t border-base-300 px-4">
      <BikeOption
        bikes={bikes}
        distanceLabel={t('nearbyStops.walk', { minutes: walkMinutes(bikes.distanceMeters) })}
        onSelect={onSelectBikeStation}
        wide
      />
    </div>
  );

  const visibleCount = !listExpanded ? 1 : showAll ? MAX_GROUPS : FIRST_GROUPS;
  const visibleGroups = groups.slice(0, visibleCount);
  const hiddenCount = groups.length - visibleGroups.length;

  return (
    <section
      aria-label={t('nearbyStops.title')}
      className="fixed top-[calc(3.5rem+env(safe-area-inset-top))] left-2 right-2 sm:top-[calc(5rem+env(safe-area-inset-top))] sm:left-4 sm:right-auto sm:w-96 z-[1050]"
      data-testid="nearby-stops-panel"
      ref={cardRef}
    >
      {/* Compact card — top overlay on mobile, top-left card on desktop */}
      <div
        className="relative w-full bg-base-100 rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[50svh] sm:max-h-[70svh]"
        style={{ animation: 'modal-fade-in 0.18s ease-out' }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 pl-4 pr-2 py-1 border-b border-base-300 shrink-0">
          <h2 className="text-base font-bold flex-1 min-w-0 truncate">{t('nearbyStops.title')}</h2>
          <button
            aria-label={t('common.close')}
            className="btn btn-ghost btn-circle btn-sm min-h-[44px] min-w-[44px]"
            onClick={onClose}
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="flex-1 overflow-y-auto overscroll-contain min-h-0"
          onScroll={(e) => rememberScroll(e.currentTarget.scrollTop)}
          ref={scrollerRef}
        >
          {groups.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-base-content/60">
              {t('nearbyStops.empty', { km: nearbyRadiusKm })}
            </p>
          ) : (
            <ul className="divide-y divide-base-300">
              {visibleGroups.map((group) => (
                <NearbyStopGroup
                  allPlatforms={openStations.includes(group.key)}
                  group={group}
                  key={group.key}
                  linesPerPlatform={listExpanded ? 2 : 1}
                  nowMs={nowMs}
                  onSelectStop={onSelectStop}
                  onShowAllPlatforms={() => list.openStation(group.key)}
                  routesById={routesById}
                  showPlatformToggle={listExpanded}
                  stopsById={stopsById}
                />
              ))}
            </ul>
          )}
          {listExpanded && bikeRow}
        </div>

        {!listExpanded && bikeRow}

        {groups.length > 1 && (
          <div className="flex shrink-0 divide-x divide-base-300 border-t border-base-300">
            {listExpanded && (
              <button
                aria-expanded
                className={FOOTER_BUTTON_CLASS}
                onClick={() => onListExpandedChange(false)}
                type="button"
              >
                {t('nearbyStops.collapseList')}
              </button>
            )}
            {hiddenCount > 0 && (
              <button
                aria-expanded={listExpanded ? undefined : false}
                className={FOOTER_BUTTON_CLASS}
                onClick={() => (listExpanded ? list.showAllStops() : onListExpandedChange(true))}
                type="button"
              >
                {t('nearbyStops.moreStops', { count: hiddenCount })}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
