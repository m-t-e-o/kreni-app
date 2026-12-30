import { ChevronRight, Footprints, Loader2 } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { PlannedTrip } from '../../../hooks/useTripPlan';
import type { Stop } from '../../../utils/gtfs';
import type { TripEnd, TripLeg } from '../../../utils/tripPlan';
import type { AllVehiclePosition } from '../../../utils/vehicles';

import { useGTFSMode } from '../../../contexts/GTFSModeContext';
import { useRouteTripDirections } from '../../../hooks/useRouteTripDirections';
import { fetchRouteStops } from '../../../utils/gtfs';
import { routeBadgeColor } from '../../../utils/routeStyle';
import { walkBetween } from '../../../utils/tripPlan';
import { RouteBadge } from '../RouteBadge';
import { RouteMiniTrack } from '../RouteMiniTrack';

export interface JourneyStopFilter {
  fromName: string;
  routeIds: string[];
  toName: string;
}

interface TripResultsProps {
  ends: { from: TripEnd; to: TripEnd };
  loading: boolean;
  /** Tapping a trip jumps to the boarding platform's stop view, filtered to its line. */
  onSelectJourneyStop: (childStopId: string, filter: JourneyStopFilter) => void;
  stopsById: Map<string, Stop>;
  trips: PlannedTrip[];
  vehicles: AllVehiclePosition[];
}

const FIRST_SHOWN = 3;
/** Up to here walking the whole way is worth a mention. */
const WALKABLE_MINUTES = 15;

export function TripResults({
  ends,
  loading,
  onSelectJourneyStop,
  stopsById,
  trips,
  vehicles,
}: TripResultsProps) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const walk = walkBetween(ends.from, ends.to);
  const shown = showAll ? trips : trips.slice(0, FIRST_SHOWN);

  return (
    <div aria-busy={loading} className="space-y-3 p-4">
      {walk <= WALKABLE_MINUTES && (
        <p className="flex items-center gap-3 rounded-xl bg-base-200 px-4 py-3 text-sm">
          <Footprints aria-hidden className="h-5 w-5 shrink-0" />
          {t('trip.walkable', { minutes: walk })}
        </p>
      )}
      {loading ? (
        <p className="flex items-center gap-2 px-1 text-sm text-base-content/60" role="status">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          {t('trip.searching')}
        </p>
      ) : trips.length === 0 ? (
        <p className="py-4 text-center text-sm text-base-content/70">{t('trip.none')}</p>
      ) : (
        <>
          <div className="divide-y divide-base-300 overflow-hidden rounded-xl border border-base-300">
            {shown.map((trip) => (
              <TripRow
                ends={ends}
                key={trip.option.legs.map((leg) => leg.route.id).join('-')}
                onSelectJourneyStop={onSelectJourneyStop}
                stopsById={stopsById}
                trip={trip}
                vehicles={vehicles}
              />
            ))}
          </div>
          {trips.length > shown.length && (
            <button
              className="btn btn-ghost min-h-[44px] w-full"
              onClick={() => setShowAll(true)}
              type="button"
            >
              {t('trip.showAll', { count: trips.length - shown.length })}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Instruction({ children, time }: { children: ReactNode; time?: string }) {
  return (
    <span className="flex gap-3 text-sm">
      <span className="w-10 shrink-0 tabular-nums text-base-content/70">{time}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </span>
  );
}

/**
 * The origin parent may have several platforms; the one this route+direction
 * actually departs from is the exact stop to send the user to. We match the
 * origin parent against the direction's platform-level stop list. A parent can
 * appear more than once on loop/branch routes, so ties break to the occurrence
 * nearest the boarding index. Falls back to any child platform of the parent,
 * then the parent id itself.
 */
async function resolveBoardingPlatform(
  item: TripLeg,
  stopsById: Map<string, Stop>,
  dataDir: string
): Promise<string> {
  const originParent = item.parentStopIds[item.fromIndex];
  const parentOf = (platformId: string) => stopsById.get(platformId)?.parentStation ?? platformId;
  try {
    const platforms = (await fetchRouteStops(item.route.id, dataDir)).orderedStops?.[
      item.directionKey
    ];
    const candidates = (platforms ?? []).filter((p) => parentOf(p) === originParent);
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1 && platforms) {
      const ratio =
        item.parentStopIds.length > 1 ? item.fromIndex / (item.parentStopIds.length - 1) : 0;
      const target = ratio * (platforms.length - 1);
      return candidates.reduce((best, c) =>
        Math.abs(platforms.indexOf(c) - target) < Math.abs(platforms.indexOf(best) - target)
          ? c
          : best
      );
    }
  } catch {
    // fall through to the parent-scan fallback
  }
  for (const s of stopsById.values()) {
    if (s.locationType === 0 && s.parentStation === originParent) return s.id;
  }
  return originParent;
}

/** Where to get on, change and get off, with the first line's live vehicles. */
function TripRow({
  ends,
  onSelectJourneyStop,
  stopsById,
  trip: { option, time },
  vehicles,
}: Omit<TripResultsProps, 'loading' | 'trips'> & { trip: PlannedTrip }) {
  const { i18n, t } = useTranslation();
  const { dataDir } = useGTFSMode();
  const { legs, transferWalk, walkFrom, walkTo } = option;
  const [first, second] = legs;

  const candidateVehicles = useMemo(
    () => vehicles.filter((v) => v.routeId === first.route.id),
    [vehicles, first.route.id]
  );
  // The realtime feed gives no direction; the route's trip index does.
  const tripDirections = useRouteTripDirections(
    first.route.id,
    candidateVehicles.length > 0,
    dataDir
  );
  const wantDirection = Number(first.directionKey);
  const routeVehicles = useMemo(
    () => candidateVehicles.filter((v) => tripDirections.get(v.tripId) === wantDirection),
    [candidateVehicles, tripDirections, wantDirection]
  );

  const nameAt = (leg: TripLeg, i: number) => stopsById.get(leg.parentStopIds[i])?.name ?? '';
  const clock = (ms: number | undefined) =>
    ms === undefined
      ? undefined
      : new Date(ms).toLocaleTimeString(i18n.resolvedLanguage || i18n.language, {
          hour: '2-digit',
          hour12: false,
          minute: '2-digit',
        });
  const day =
    time && new Date(time.departureMs).toDateString() !== new Date().toDateString()
      ? new Date(time.departureMs).toLocaleDateString(i18n.resolvedLanguage || i18n.language, {
          weekday: 'long',
        })
      : null;
  const minutes = time && Math.round((time.arrivalMs - time.departureMs) / 60_000);
  const last = legs[legs.length - 1];
  const getOff = nameAt(last, last.toIndex);

  const openBoardingStop = async () => {
    const childStopId = await resolveBoardingPlatform(first, stopsById, dataDir);
    onSelectJourneyStop(childStopId, {
      fromName: nameAt(first, first.fromIndex),
      routeIds: [first.route.id],
      toName: nameAt(first, first.toIndex),
    });
  };

  const strong = (text: string) => <strong className="font-semibold">{text}</strong>;
  // Which of the platforms to stand on.
  const towards = (leg: TripLeg) => (
    <span className="block text-xs text-base-content/60">
      {t('trip.towards', { place: nameAt(leg, leg.parentStopIds.length - 1) })}
    </span>
  );
  const walked = (count: number) => (
    <span className="text-base-content/60"> · {t('nearbyStops.walk', { minutes: count })}</span>
  );

  return (
    <div>
      <button
        className="block w-full px-3 pb-2 pt-3 text-left transition-colors hover:bg-base-200 active:bg-base-300"
        onClick={openBoardingStop}
        type="button"
      >
        <span className="flex items-center gap-2">
          {legs.map((leg, i) => (
            <span className="flex items-center gap-2" key={leg.route.id}>
              {i > 0 && <ChevronRight aria-hidden className="h-4 w-4 text-base-content/50" />}
              <RouteBadge className="min-w-[3rem] justify-center" route={leg.route} />
            </span>
          ))}
          <span className="flex-1" />
          {minutes !== null && (
            <span className="shrink-0 text-sm font-semibold">
              {t('trip.minutes', { count: minutes })}
            </span>
          )}
          <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-base-content/40" />
        </span>
        <span className="mt-2 block space-y-1">
          <Instruction time={clock(time?.legs[0].departureMs)}>
            {t('trip.getOn')} {strong(nameAt(first, first.fromIndex))}
            {ends.from.exact && walkFrom > 0 && walked(walkFrom)}
            {towards(first)}
          </Instruction>
          {second && (
            <Instruction time={clock(time?.legs[1].departureMs)}>
              {t('trip.change', { line: second.route.shortName })}{' '}
              {strong(nameAt(first, first.toIndex))}
              {transferWalk > 0 && (
                <>
                  {' → '}
                  {strong(nameAt(second, second.fromIndex))}
                  {walked(transferWalk)}
                </>
              )}
              {towards(second)}
            </Instruction>
          )}
          <Instruction time={clock(time?.arrivalMs)}>
            {t('trip.getOff')} {strong(getOff)}
            {ends.to.exact && walkTo > 0 && walked(walkTo)}
          </Instruction>
        </span>
        {(day || !time) && (
          <span className="mt-1.5 block text-xs text-base-content/70">
            {time ? t('trip.runsOn', { day }) : t('search.scheduleUnavailable')}
          </span>
        )}
      </button>

      {routeVehicles.length > 0 && (
        <div className="px-3 pb-3">
          <RouteMiniTrack
            color={routeBadgeColor(first.route)}
            expanded={false}
            journeySegment={{ fromIdx: first.fromIndex, toIdx: first.toIndex }}
            onVehicleClick={openBoardingStop}
            orderedStopIds={first.parentStopIds}
            routeType={first.route.type}
            stopsById={stopsById}
            vehicles={routeVehicles}
          />
        </div>
      )}
    </div>
  );
}
