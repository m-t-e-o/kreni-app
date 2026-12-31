import { BusFront, ChevronDown, ChevronRight, Footprints, TramFront } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { PlannedTrip } from '../../../hooks/useTripPlan';
import type { Stop } from '../../../utils/gtfs';
import type { OpenTrip } from '../../../utils/openTrip';
import type { TripEnd, TripLeg } from '../../../utils/tripPlan';

import { useGTFSMode } from '../../../contexts/GTFSModeContext';
import { useTripApproach } from '../../../hooks/useTripApproach';
import { fetchRouteStops } from '../../../utils/gtfs';
import { routeBadgeColor } from '../../../utils/routeStyle';
import { RouteBadge } from '../RouteBadge';

interface TripRowProps {
  ends: { from: TripEnd; to: TripEnd };
  expanded: boolean;
  /** Opens the platform the trip leaves from. */
  onOpenTrip: (trip: Omit<OpenTrip, 'ends'>) => void;
  onToggle: () => void;
  stopsById: Map<string, Stop>;
  trip: PlannedTrip;
}

/** One way to get there: lines and times, and its steps while it is the open one. */
export function TripRow({ expanded, onToggle, ...props }: TripRowProps) {
  const { i18n, t } = useTranslation();
  const stepsId = useId();
  const { option, time } = props.trip;
  const clock = useClock();
  const day =
    time && new Date(time.departureMs).toDateString() !== new Date().toDateString()
      ? new Date(time.departureMs).toLocaleDateString(i18n.resolvedLanguage || i18n.language, {
          weekday: 'long',
        })
      : null;

  return (
    <div>
      <button
        aria-controls={expanded ? stepsId : undefined}
        aria-expanded={expanded}
        className="flex min-h-14 w-full items-center gap-1 py-2.5 pl-3.5 pr-2 text-left transition-colors hover:bg-base-200 active:bg-base-300"
        onClick={onToggle}
        type="button"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
            <span className="flex items-center gap-0.5">
              {option.legs.map((leg, i) => (
                <span className="flex items-center gap-0.5" key={leg.route.id}>
                  {i > 0 && <ChevronRight aria-hidden className="h-4 w-4 text-base-content/50" />}
                  <RouteBadge className="min-w-[2.75rem] justify-center" route={leg.route} />
                </span>
              ))}
            </span>
            {time && (
              <span className="ml-auto flex items-baseline gap-2 whitespace-nowrap text-md tabular-nums">
                <span>
                  {clock(time.departureMs)} – {clock(time.arrivalMs)}
                </span>
                <span className="min-w-[3rem] text-right font-semibold">
                  {t('trip.minutes', { count: minutesOf(time) })}
                </span>
              </span>
            )}
          </span>
          {(day || !time) && (
            <span className="mt-1 block text-[13px] text-quiet">
              {time ? t('trip.runsOn', { day }) : t('search.scheduleUnavailable')}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden
          className={`h-5 w-5 shrink-0 text-base-content/60 motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </button>
      {expanded && (
        <div id={stepsId}>
          <TripSteps {...props} />
        </div>
      )}
    </div>
  );
}

const minutesOf = (ride: { arrivalMs: number; departureMs: number }) =>
  Math.round((ride.arrivalMs - ride.departureMs) / 60_000);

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

/** The trip from top to bottom: your vehicle, where to get on, change and get off. */
function TripSteps({
  ends,
  onOpenTrip,
  stopsById,
  trip: { option, time },
}: Omit<TripRowProps, 'expanded' | 'onToggle'>) {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();
  const clock = useClock();
  const { legs, transferWalk, walkFrom, walkTo } = option;
  const [first] = legs;
  const last = legs[legs.length - 1];
  const stopsAway = useTripApproach(first, time, stopsById);
  const tram = first.route.type === 0;
  const Vehicle = tram ? TramFront : BusFront;

  const nameAt = (leg: TripLeg, i: number) => stopsById.get(leg.parentStopIds[i])?.name ?? '';
  const walk = (minutes: number) => t('nearbyStops.walk', { minutes });

  const openBoardingStop = async () => {
    const boardStopIds = await Promise.all(
      legs.map((leg) => resolveBoardingPlatform(leg, stopsById, dataDir))
    );
    onOpenTrip({ boardStopIds, option });
  };

  return (
    <button
      className="block w-full px-3.5 pb-0.5 pt-1 text-left transition-colors hover:bg-base-200 active:bg-base-300"
      onClick={openBoardingStop}
      type="button"
    >
      {stopsAway !== null && (
        <Step
          below={DASHED}
          mark={
            <span className="absolute -top-0.5 left-0 flex h-6 w-6 items-center justify-center rounded-full bg-success text-base-100">
              <Vehicle className="h-4 w-4" />
            </span>
          }
        >
          <span className="block text-md font-semibold text-success">
            {t(stopsAway === 0 ? 'trip.vehicleHere' : 'trip.vehicleAway', {
              count: stopsAway,
              vehicle: t(tram ? 'trip.yourTram' : 'trip.yourBus'),
            })}
          </span>
        </Step>
      )}

      {legs.map((leg, i) => {
        const color = routeBadgeColor(leg.route);
        const before = i > 0 ? legs[i - 1] : null;
        const onFoot = !!before && transferWalk > 0;
        const above = before
          ? onFoot
            ? DASHED
            : routeBadgeColor(before.route)
          : stopsAway === null
            ? undefined
            : DASHED;
        const ride = time?.legs[i];
        const stops = t('trip.stops', { count: leg.toIndex - leg.fromIndex });
        const towards = { place: nameAt(leg, leg.parentStopIds.length - 1) };
        return (
          <div key={leg.route.id}>
            {onFoot && (
              <>
                <Step
                  above={routeBadgeColor(before.route)}
                  below={DASHED}
                  mark={<Dot color={routeBadgeColor(before.route)} />}
                  time={time && clock(time.legs[i - 1].arrivalMs)}
                >
                  <StopName>{nameAt(before, before.toIndex)}</StopName>
                </Step>
                <Step above={DASHED} below={DASHED}>
                  <span className="flex items-center gap-1.5 text-sm text-quiet">
                    <Footprints aria-hidden className="h-4 w-4" />
                    {walk(transferWalk)}
                  </span>
                </Step>
              </>
            )}
            <Step
              above={above}
              below={color}
              mark={<Dot color={color} />}
              tight
              time={ride && clock(ride.departureMs)}
            >
              <span className="flex items-start gap-2">
                <span className="min-w-0 flex-1">
                  <StopName walk={!before && ends.from.exact && walkFrom > 0 && walk(walkFrom)}>
                    {nameAt(leg, leg.fromIndex)}
                  </StopName>
                  <span className="block text-sm text-quiet">
                    {t(before ? 'trip.changeTowards' : 'trip.towards', towards)}
                  </span>
                </span>
                {!before && (
                  <ChevronRight
                    aria-hidden
                    className="mt-0.5 h-4 w-4 shrink-0 text-base-content/50"
                  />
                )}
              </span>
            </Step>
            <Step above={color} below={color}>
              <span className="flex items-center gap-2.5 text-sm text-quiet">
                <RouteBadge className="min-w-[3rem] shrink-0 justify-center" route={leg.route} />
                {ride ? `${t('trip.minutes', { count: minutesOf(ride) })}, ${stops}` : stops}
              </span>
            </Step>
          </div>
        );
      })}

      <Step
        above={routeBadgeColor(last.route)}
        mark={<Dot color={routeBadgeColor(last.route)} filled />}
        time={time && clock(time.arrivalMs)}
      >
        <StopName walk={ends.to.exact && walkTo > 0 && walk(walkTo)}>
          {nameAt(last, last.toIndex)}
        </StopName>
      </Step>
    </button>
  );
}

function useClock() {
  const { i18n } = useTranslation();
  return (ms: number) =>
    new Date(ms).toLocaleTimeString(i18n.resolvedLanguage || i18n.language, {
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
    });
}

/** Where nobody rides: the vehicle still on its way, or a walk between stops. */
const DASHED =
  'repeating-linear-gradient(color-mix(in srgb, currentColor 45%, transparent) 0 4px, transparent 4px 8px)';

/** Marked like the stops on the map: a ring to get on at, filled where the ride ends. */
function Dot({ color, filled = false }: { color: string; filled?: boolean }) {
  return (
    <span
      className="absolute left-[5px] top-1 h-3.5 w-3.5 rounded-full border-[3px] bg-base-100"
      style={{ backgroundColor: filled ? color : undefined, borderColor: color }}
    />
  );
}

/** One line of the trip. `above` and `below` colour the track on either side of its mark. */
function Step({
  above,
  below,
  children,
  mark,
  tight = false,
  time,
}: {
  above?: string;
  below?: string;
  children: ReactNode;
  mark?: ReactNode;
  /** Closer to the next line, which is about the same stop. */
  tight?: boolean;
  time?: null | string;
}) {
  return (
    <span className="flex leading-snug">
      <span className="w-12 shrink-0 text-md font-semibold tabular-nums">{time}</span>
      <span aria-hidden className="relative w-6 shrink-0">
        {above && (
          <span
            className="absolute left-2.5 top-0 w-1"
            style={{ background: above, height: mark ? 8 : '100%' }}
          />
        )}
        {below && mark && (
          <span className="absolute bottom-0 left-2.5 w-1" style={{ background: below, top: 12 }} />
        )}
        {mark}
      </span>
      <span className={`min-w-0 flex-1 pl-2.5 ${tight ? 'pb-2' : 'pb-3.5'}`}>{children}</span>
    </span>
  );
}

function StopName({ children, walk }: { children: ReactNode; walk?: false | string }) {
  return (
    <span className="block text-md font-semibold">
      {children}
      {walk && <span className="ml-2 inline-block text-sm font-normal text-quiet">{walk}</span>}
    </span>
  );
}
