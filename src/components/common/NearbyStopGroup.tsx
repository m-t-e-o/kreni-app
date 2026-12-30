/**
 * One station in the nearby-stops card: name, how far it is on foot, and what
 * leaves next from each platform, every line and destination once.
 *
 * Rows are kept by platform, because that is what the rider has to pick: the
 * two sides of the street go in opposite directions. Where there is more than one,
 * each says which it is: the pin it has on the map, and the stop that comes next.
 */

import { Star } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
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
import { groupByLine, walkMinutes } from '../../utils/nearbyStops';
import { MARK_AMBER, routeTypeColor } from '../../utils/routeStyle';
import { buildDirectionalPinPath } from '../../utils/stopMarkersMath';
import { LineDeparturesRow } from './LineDeparturesRow';

/** Usually the two directions; the rest of a terminal waits behind a button. */
const PLATFORMS_SHOWN = 2;
/** A platform with more ways on than this is described by its compass direction. */
const NEXT_STOPS_SHOWN = 2;
/** Further than this nobody is walking, so minutes on foot say nothing. */
const WALKABLE_METERS = 3000;

interface NearbyStopGroupProps {
  allPlatforms: boolean;
  group: StopGroup;
  linesPerPlatform: number;
  nowMs: number;
  onSelectStop: (stopId: string) => void;
  onShowAllPlatforms: () => void;
  routesById: Map<string, Route>;
  /** Offer the platforms beyond the first two (off in the one-stop preview). */
  showPlatformToggle: boolean;
  stopsById: Map<string, Stop>;
}

interface PlatformRowProps {
  maxLines: number;
  nowMs: number;
  onSelectStop: (stopId: string) => void;
  routesById: Map<string, Route>;
  /** Say which platform this is; pointless when it is the only one. */
  showHeading: boolean;
  stop: Stop;
  stopsById: Map<string, Stop>;
}

export function NearbyStopGroup({
  allPlatforms,
  group,
  linesPerPlatform,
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
  const distance = formatRoughDistance(group.distanceMeters, t);

  return (
    <li>
      <button
        className="flex min-h-[44px] w-full items-center gap-2 px-4 pt-1 text-left hover:bg-base-200 active:bg-base-300 transition-colors"
        onClick={() => onSelectStop(platforms[0].id)}
        type="button"
      >
        <span className="truncate text-sm font-bold">{group.name}</span>
        {isFavourite && (
          <Star
            aria-label={t('nearbyStops.favourite')}
            className="w-3.5 h-3.5 shrink-0"
            color={MARK_AMBER}
            fill={MARK_AMBER}
            role="img"
          />
        )}
        <span className="ml-auto shrink-0 whitespace-nowrap pl-2 text-xs text-base-content/60">
          {group.distanceMeters <= WALKABLE_METERS
            ? t('nearbyStops.walk', { minutes: walkMinutes(group.distanceMeters) })
            : distance}
        </span>
      </button>

      {loading
        ? group.platforms
            .slice(0, PLATFORMS_SHOWN)
            .map((p) => <DeparturesSkeleton key={p.id} rows={linesPerPlatform} />)
        : shown.map((platform) => (
            <PlatformRow
              key={platform.id}
              maxLines={linesPerPlatform}
              nowMs={nowMs}
              onSelectStop={onSelectStop}
              routesById={routesById}
              showHeading={platforms.length > 1}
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
        <div
          className="h-[28px] rounded bg-base-300 animate-pulse motion-reduce:animate-none"
          key={i}
        />
      ))}
    </div>
  );
}

/** The stop marker of the map, pointing the same way. */
function PlatformPin({ stop }: { stop: Stop }) {
  if (stop.bearing === undefined) return null;
  return (
    <svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="4 4 24 24">
      <path
        d={buildDirectionalPinPath(16, 7)}
        fill="none"
        stroke={routeTypeColor(stop.routeType)}
        strokeLinejoin="round"
        strokeWidth="2.5"
        transform={`rotate(${stop.bearing} 16 16)`}
      />
    </svg>
  );
}

function PlatformRow({
  maxLines,
  nowMs,
  onSelectStop,
  routesById,
  showHeading,
  stop,
  stopsById,
}: PlatformRowProps) {
  const { t } = useTranslation();
  const { dataDir, timetableLookaheadMinutes } = useGTFSMode();
  const { departures, error, loading } = useStopDepartures(stop.id, routesById, stopsById, nowMs, {
    dataDir,
    lookaheadMinutes: timetableLookaheadMinutes,
  });
  const lines = groupByLine(departures, maxLines);

  // Departures name their destination; without any, the row has to say itself
  // which side of the street it is.
  // Asked for up front (same cached files as the departures), so an empty row
  // does not appear with a compass direction and then swap it for a name.
  const {
    loading: terminiLoading,
    nextStops,
    termini,
  } = useStopTermini(stop.id, stopsById, routesById, {
    dataDir,
  });
  const compass = stop.bearing !== undefined ? compassLabelForBearing(stop.bearing, t) : null;
  const towards = termini.length > 0 ? termini.join(', ') : compass;

  if (loading || terminiLoading) return <DeparturesSkeleton rows={maxLines} />;

  const label =
    nextStops.length > 0 && nextStops.length <= NEXT_STOPS_SHOWN
      ? t('nearbyStops.nextStop', { place: nextStops.join(', ') })
      : compass && t('search.headingTowards', { place: compass });
  const heading = showHeading && label && (
    <p className="flex items-center gap-1.5 px-4 pt-1.5 text-xs text-base-content/70">
      <PlatformPin stop={stop} />
      <span className="truncate">{label}</span>
    </p>
  );

  if (lines.length === 0) {
    return (
      <PlatformRows heading={heading}>
        <button
          className="w-full min-h-[44px] px-4 py-1 text-left text-xs text-base-content/60 hover:bg-base-200 active:bg-base-300 transition-colors"
          onClick={() => onSelectStop(stop.id)}
          type="button"
        >
          {towards && (
            <span className="block">{t('search.headingTowards', { place: towards })}</span>
          )}
          <span className="block">
            {error
              ? t('nearbyStops.departuresError')
              : t('stopView.noDeparturesInMins', { minutes: timetableLookaheadMinutes })}
          </span>
        </button>
      </PlatformRows>
    );
  }

  return (
    <PlatformRows heading={heading}>
      {lines.map((line) => (
        <LineDeparturesRow
          key={line.next.tripId}
          line={line}
          onSelect={() => onSelectStop(stop.id)}
        />
      ))}
    </PlatformRows>
  );
}

/** One platform's rows, set off from the next platform by a line that starts at the text. */
function PlatformRows({ children, heading }: { children: ReactNode; heading: ReactNode }) {
  return (
    <div className="relative not-first-of-type:before:absolute not-first-of-type:before:inset-x-4 not-first-of-type:before:top-0 not-first-of-type:before:border-t not-first-of-type:before:border-base-300/60">
      {heading}
      {children}
    </div>
  );
}
