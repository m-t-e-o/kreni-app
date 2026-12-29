/**
 * One station in the nearby-stops card: name, how far it is on foot, the lines
 * that stop there, and the next departures of each platform.
 *
 * A row is a platform, not a station, because that is what the rider has to
 * pick: the two sides of the street go in opposite directions.
 */

import { ChevronRight, MapPin, Star } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../utils/gtfs';
import type { NearbyStopGroup as StopGroup } from '../../utils/nearbyStops';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { useSiblingPlatformRoutes } from '../../hooks/useSiblingPlatformRoutes';
import { useStopDepartures } from '../../hooks/useStopDepartures';
import { useStopTermini } from '../../hooks/useStopTermini';
import { useSettingsStore } from '../../stores/settingsStore';
import { formatRoughDistance } from '../../utils/format';
import { compassLabelForBearing } from '../../utils/localizedCompass';
import { badgesOnOneLine, mergeRoutes, walkMinutes } from '../../utils/nearbyStops';
import { MARK_AMBER } from '../../utils/routeStyle';
import { DepartureCard } from './DepartureCard';
import { RouteBadge } from './RouteBadge';

/** Usually the two directions; the rest of a terminal waits behind a button. */
const PLATFORMS_SHOWN = 2;
/** Further than this nobody is walking, so minutes on foot say nothing. */
const WALKABLE_METERS = 3000;

interface NearbyStopGroupProps {
  allPlatforms: boolean;
  departuresPerPlatform: number;
  group: StopGroup;
  nowMs: number;
  onSelectStop: (stopId: string) => void;
  onShowAllPlatforms: () => void;
  routesById: Map<string, Route>;
  /** Offer the platforms beyond the first two (off in the one-stop preview). */
  showPlatformToggle: boolean;
  stopsById: Map<string, Stop>;
}

interface PlatformRowProps {
  maxDepartures: number;
  nowMs: number;
  onSelectStop: (stopId: string) => void;
  routesById: Map<string, Route>;
  stop: Stop;
  stopsById: Map<string, Stop>;
}

export function NearbyStopGroup({
  allPlatforms,
  departuresPerPlatform,
  group,
  nowMs,
  onSelectStop,
  onShowAllPlatforms,
  routesById,
  showPlatformToggle,
  stopsById,
}: NearbyStopGroupProps) {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();
  const isFavourite = useSettingsStore((s) =>
    group.platforms.some((p) => s.favouriteStopIds.includes(p.id))
  );

  const platformIds = useMemo(() => group.platforms.map((p) => p.id), [group.platforms]);
  const { loading, routeMap, terminusSet } = useSiblingPlatformRoutes(platformIds, routesById, {
    dataDir,
  });

  // Nobody boards at an arrivals-only platform. If that (or a failed download)
  // leaves nothing, fall back to the closest one so the stop can still be opened.
  const boardable = group.platforms.filter(
    (p) => !terminusSet.has(p.id) && (routeMap.get(p.id)?.length ?? 0) > 0
  );
  const platforms = loading || boardable.length === 0 ? group.platforms.slice(0, 1) : boardable;
  const shown =
    allPlatforms && showPlatformToggle ? platforms : platforms.slice(0, PLATFORMS_SHOWN);
  const hiddenCount = platforms.length - shown.length;
  // Every line of the station, not just of the platforms shown below: at a
  // terminal this row is the only place most of them appear.
  const routes = mergeRoutes(boardable.map((p) => routeMap.get(p.id) ?? []));
  const badgeCount = badgesOnOneLine(routes);

  const distance = formatRoughDistance(group.distanceMeters, t);

  return (
    <li>
      <button
        className="w-full min-h-[44px] px-4 pt-3 pb-2 text-left hover:bg-base-200 active:bg-base-300 transition-colors"
        onClick={() => onSelectStop(platforms[0].id)}
        type="button"
      >
        <span className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-base-content/40 shrink-0" />
          <span className="font-semibold text-sm truncate">{group.name}</span>
          {isFavourite && (
            <Star
              aria-label={t('nearbyStops.favourite')}
              className="w-3.5 h-3.5 shrink-0"
              color={MARK_AMBER}
              fill={MARK_AMBER}
              role="img"
            />
          )}
          <span className="ml-auto pl-2 text-xs font-semibold text-primary whitespace-nowrap">
            {group.distanceMeters <= WALKABLE_METERS
              ? t('nearbyStops.walk', { distance, minutes: walkMinutes(group.distanceMeters) })
              : distance}
          </span>
        </span>
        {loading ? (
          <span className="block h-4 w-28 mt-1.5 ml-6 rounded bg-base-300 animate-pulse motion-reduce:animate-none" />
        ) : (
          routes.length > 0 && (
            <span className="flex flex-wrap items-center gap-1 mt-1.5 ml-6">
              {routes.slice(0, badgeCount).map((route) => (
                <RouteBadge className="badge-xs" key={route.id} route={route} />
              ))}
              {routes.length > badgeCount && (
                <span className="text-[11px] text-base-content/60">
                  +{routes.length - badgeCount}
                </span>
              )}
            </span>
          )
        )}
      </button>

      {loading
        ? group.platforms
            .slice(0, PLATFORMS_SHOWN)
            .map((p) => <DeparturesSkeleton key={p.id} rows={departuresPerPlatform} />)
        : shown.map((platform) => (
            <PlatformRow
              key={platform.id}
              maxDepartures={departuresPerPlatform}
              nowMs={nowMs}
              onSelectStop={onSelectStop}
              routesById={routesById}
              stop={platform}
              stopsById={stopsById}
            />
          ))}

      {showPlatformToggle && !loading && hiddenCount > 0 && (
        <button
          className="w-full min-h-[44px] px-4 text-xs font-medium text-base-content/60 hover:bg-base-200 active:bg-base-300 transition-colors"
          onClick={onShowAllPlatforms}
          type="button"
        >
          {t('nearbyStops.morePlatforms', { count: hiddenCount })}
        </button>
      )}
    </li>
  );
}

function DeparturesSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="px-4 py-2 space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        // As tall as a departure with its countdown, so the card does not grow when they load.
        <div
          className="h-[39px] rounded bg-base-300 animate-pulse motion-reduce:animate-none"
          key={i}
        />
      ))}
    </div>
  );
}

function PlatformRow({
  maxDepartures,
  nowMs,
  onSelectStop,
  routesById,
  stop,
  stopsById,
}: PlatformRowProps) {
  const { t } = useTranslation();
  const { dataDir, timetableLookaheadMinutes } = useGTFSMode();
  const { departures, error, loading } = useStopDepartures(stop.id, routesById, stopsById, nowMs, {
    dataDir,
    lookaheadMinutes: timetableLookaheadMinutes,
  });
  // One just missed is worth knowing on the stop's own board, not when choosing a stop.
  const next = departures.filter((d) => !d.passedStop).slice(0, maxDepartures);

  // Departures name their destination; without any, the row has to say itself
  // which side of the street it is.
  // Asked for up front (same cached files as the departures), so an empty row
  // does not appear with a compass direction and then swap it for a name.
  const { loading: terminiLoading, termini } = useStopTermini(stop.id, stopsById, routesById, {
    dataDir,
  });
  const heading =
    termini.length > 0
      ? termini.join(', ')
      : stop.bearing !== undefined
        ? compassLabelForBearing(stop.bearing, t)
        : null;

  if (loading || terminiLoading) return <DeparturesSkeleton rows={maxDepartures} />;

  return (
    <button
      className="w-full min-h-[44px] pl-4 pr-3 py-2 flex items-center gap-2 text-left hover:bg-base-200 active:bg-base-300 transition-colors"
      onClick={() => onSelectStop(stop.id)}
      type="button"
    >
      <div className="flex-1 min-w-0 space-y-2">
        {next.length === 0 ? (
          <div className="text-xs text-base-content/60">
            {heading && <div>{t('search.headingTowards', { place: heading })}</div>}
            <div>
              {error
                ? t('nearbyStops.departuresError')
                : t('stopView.noDeparturesInMins', { minutes: timetableLookaheadMinutes })}
            </div>
          </div>
        ) : (
          next.map((departure) => (
            <DepartureCard compact departure={departure} key={departure.tripId} />
          ))
        )}
      </div>
      <ChevronRight className="w-4 h-4 text-base-content/40 shrink-0" />
    </button>
  );
}
