import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import type { VehicleStopPreview } from '../../../hooks/useVehicleStopPreview';

import { VEHICLE_EASE_MS } from '../../../hooks/vehicleAnimationTicker';
import { formatDistance } from '../../../utils/format';
import { BikesAtStop } from '../BikesAtStop';

interface VehicleStopTimelineProps {
  /** Bikes to rent at the stops that have a Bajs station (stopId → bikes). */
  bikesAtStops?: Map<string, number>;
  color: string;
  /** Whether a live GPS position exists (drives the no-stop-data fallback copy). */
  gpsActive: boolean;
  /** Open a stop picked off the itinerary. */
  onStopClick: (stopId: string) => void;
  preview: VehicleStopPreview;
  timetableLoading?: boolean;
}

/** How long a row takes to slide to its new place when the itinerary moves on. */
const ADVANCE_MS = 520;
const ADVANCE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Rows rise in one after another when a vehicle's itinerary first appears. */
const ENTRANCE_STAGGER_MS = 55;

/**
 * A change in distance larger than a vehicle covers between two fixes is a new
 * target (the next stop took over), not movement — show it, don't count to it.
 */
const MAX_TWEEN_METERS = 250;

/** One pass of the light down the line, including the pause before the next. */
const FLOW_MS = 2600;

/** Centre of a stop's dot, measured from the top of its row. */
const PRIMARY_DOT_CENTRE_PX = 10;
const UPCOMING_DOT_CENTRE_PX = 8;

/** The countdown ring fills over this long before the scheduled departure. */
const DEPARTURE_RING_SECONDS = 10 * 60;

/** Either side of the scheduled time counts as "departing now": the feed runs about a minute behind. */
const DEPARTING_NOW_SECONDS = 120;

const RING_RADIUS = 11;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * Vertical metro-dot itinerary for the focused vehicle: the primary (next) stop
 * with its delay/distance pill, followed by the upcoming stops.
 *
 * It moves the way the display inside the vehicle does. A ring around the next
 * stop closes as the vehicle approaches it; when the vehicle passes, that stop
 * lifts away and the rest of the line slides up one place. The ring and the
 * metre count only interpolate between two real GPS fixes, in step with the
 * marker on the map.
 *
 * A light also runs down the line, stop to stop, in the direction of travel.
 * It says "live and under way", not where the vehicle is: it rests while the
 * vehicle stands at a stop (the stop's dot breathes instead) and is absent
 * whenever the position cannot be vouched for.
 *
 * The two ends of the trip are drawn as a ring with a centre dot and have their own states
 * (`preview.terminus`): a countdown ring while the vehicle waits to depart, the
 * terminus it has just left kept above the next stop, and the line running
 * into the last stop and coming to rest there.
 */
export function VehicleStopTimeline({
  bikesAtStops,
  color,
  gpsActive,
  onStopClick,
  preview,
  timetableLoading = false,
}: VehicleStopTimelineProps) {
  const { t } = useTranslation();
  const {
    atStop,
    delayInfo,
    distanceMeters,
    primaryStopId,
    primaryStopKey,
    primaryStopTime,
    segmentProgress,
    stopDetail,
    stopLabel,
    terminus,
    upcomingStops,
  } = preview;
  const state = preview.serviceState;
  const uncertain = state && state !== 'approaching';
  const phase = uncertain ? null : (terminus?.phase ?? null);
  const waiting = phase === 'boarding' || phase === 'layover';
  const atLastStop = phase === 'finalApproach' || phase === 'arrived' || phase === 'ended';
  const atStopNow = phase === 'arrived' || (atStop && !waiting && phase !== 'ended');

  const listRef = useRef<HTMLDivElement>(null);
  const ghostLayerRef = useRef<HTMLDivElement>(null);
  useItineraryMotion(listRef, ghostLayerRef);
  const arrived = useArrived(atStopNow, primaryStopKey);

  if (!stopDetail && uncertain)
    return (
      <p className="text-xs text-base-content/70" role="status">
        {t(
          state === 'pending' ? 'vehicleCard.departureUnconfirmed' : 'vehicleCard.arrivalUncertain'
        )}
      </p>
    );

  if (!stopDetail) {
    return (
      <div className="flex items-center gap-2 text-xs text-base-content/50">
        {gpsActive ? (
          <>
            <span className="w-2 h-2 rounded-full bg-success animate-pulse shrink-0" />
            <span>{t('routeBar.gpsActiveNoStop')}</span>
          </>
        ) : (
          <>
            <span className="loading loading-dots loading-xs" />
            <span>{t('routeBar.waitingGpsSignal')}</span>
          </>
        )}
      </div>
    );
  }

  const hasUpcoming = upcomingStops.length > 0 || timetableLoading;
  // An uncertain vehicle (stale feed, not yet departed) is not shown closing in
  // on anything: the ring would be reporting progress nobody can vouch for.
  const departure =
    waiting && terminus?.departsInSeconds != null
      ? departureCountdown(terminus.departsInSeconds)
      : null;
  const ringProgress =
    uncertain || phase === 'ended'
      ? null
      : waiting
        ? (departure?.ring ?? 0)
        : atStopNow
          ? 1
          : segmentProgress;
  const standing = arrived && !uncertain;
  // The terminus just left sits above the next stop; the last stop gets a
  // stretch of line running into it. Either way the line starts higher up.
  const lead = phase === 'departed' ? 'origin' : atLastStop ? 'approach' : null;
  const hasRail = hasUpcoming || lead !== null;
  const flowing =
    !uncertain &&
    gpsActive &&
    !arrived &&
    !waiting &&
    phase !== 'ended' &&
    (upcomingStops.length > 0 || lead !== null);
  const endOfLine = waiting || atLastStop;
  const stopColor =
    phase === 'ended' ? 'color-mix(in oklab, var(--color-base-content) 40%, transparent)' : color;
  const filled = standing || phase === 'boarding';
  const primaryLabel = waiting
    ? t(phase === 'boarding' ? 'routeBar.terminusBoarding' : 'routeBar.terminusLayover')
    : phase === 'ended'
      ? t('routeBar.tripEnded')
      : atLastStop
        ? t(standing ? 'routeBar.arrivedLastStop' : 'routeBar.lastStop')
        : standing
          ? t('routeBar.atStop')
          : stopLabel;
  const railStyle: CSSProperties =
    lead === 'origin'
      ? { bottom: hasUpcoming ? 8 : undefined, height: hasUpcoming ? undefined : 30, top: 8 }
      : lead === 'approach'
        ? {
            height: 24,
            maskImage: 'linear-gradient(to bottom, transparent, black 75%)',
            top: 0,
          }
        : { bottom: 8, top: 24 };

  return (
    <div className="mt-1" data-terminus-phase={phase ?? undefined}>
      {uncertain && (
        <p className="mb-3 text-xs text-base-content/70" role="status">
          {t(
            state === 'pending'
              ? 'vehicleCard.departureUnconfirmed'
              : state === 'stale'
                ? 'vehicleCard.feedStale'
                : 'vehicleCard.positionUnchanged'
          )}
        </p>
      )}

      <div
        className="relative"
        ref={listRef}
        style={{ '--flow-color': color, '--flow-ms': `${FLOW_MS}ms` } as CSSProperties}
      >
        {hasRail && (
          <div
            className="absolute left-[7px] w-[2px] bg-base-content/20 rounded-full overflow-hidden"
            data-flow-rail
            style={railStyle}
          >
            {flowing && <div className="stop-flow-light absolute inset-0" data-flow />}
            {/* Pulling out: one bright pass down the line as it leaves. */}
            {lead === 'origin' && flowing && <div className="stop-flow-launch absolute inset-0" />}
            {/* About to go: the head of the line glows until it does. */}
            {departure?.imminent && (
              <div className="stop-flow-armed absolute inset-x-0 top-0 h-6" />
            )}
          </div>
        )}
        {/* Where a passed stop plays its exit; see useItineraryMotion. Inert: the
            copy still contains its button, which nothing may focus or press. */}
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          inert
          ref={ghostLayerRef}
        />

        {lead === 'origin' && terminus && (
          <div className="relative flex h-7 items-start text-xs text-base-content/50 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-500">
            <div
              className="absolute left-[3px] top-[3px] w-2.5 h-2.5 rounded-full border-2 bg-base-100 z-10 flex items-center justify-center opacity-70"
              style={{ borderColor: color }}
            >
              <span className="w-[3px] h-[3px] rounded-full" style={{ backgroundColor: color }} />
            </div>
            <span className="ml-8 truncate">
              {t('routeBar.departedFrom', { name: terminus.stopName })}
            </span>
            <StopButton
              gapBelow
              name={terminus.stopName}
              onStopClick={onStopClick}
              stopId={terminus.stopId}
            />
          </div>
        )}
        {lead === 'approach' && <div aria-hidden className="h-5" />}

        {/* Primary (next) stop */}
        <div
          className={`relative flex items-start ${hasUpcoming ? 'pb-3.5' : ''}`}
          data-stop-key={primaryStopKey ?? 'primary'}
        >
          {ringProgress !== null && <ApproachRing color={color} progress={ringProgress} />}
          {filled && (
            <span
              aria-hidden
              className={`absolute left-0 top-[2px] w-4 h-4 rounded-full ${
                // Reaching the end of the line is announced, then left alone.
                phase === 'arrived'
                  ? 'motion-safe:animate-[livePing_1.8s_ease-out_2_both]'
                  : 'motion-safe:animate-[livePing_1.8s_ease-out_infinite]'
              }`}
              style={{ backgroundColor: color }}
            />
          )}
          <div
            className={`absolute left-0 top-[2px] w-4 h-4 rounded-full z-10 flex items-center justify-center transition-[background-color,border-color,border-width] duration-500 ${
              endOfLine ? 'border-[3px]' : 'border-[4.5px]'
            } ${flowing && lead !== null ? 'stop-flow-sink' : ''}`}
            data-flow={(flowing && lead !== null) || undefined}
            style={{
              backgroundColor: filled ? color : 'var(--color-base-100)',
              borderColor: stopColor,
            }}
          >
            {/* An end of the trip: a ring with a centre dot. */}
            {endOfLine && (
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: stopColor }} />
            )}
          </div>

          <div className="ml-8 min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 min-w-0">
              <span className="font-semibold text-sm leading-snug text-base-content truncate">
                {stopDetail}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {primaryStopId && <BikesAtStop count={bikesAtStops?.get(primaryStopId)} />}
                {primaryStopTime && (
                  <span className="text-xs font-medium tabular-nums text-base-content/70">
                    {primaryStopTime}
                  </span>
                )}
              </span>
            </div>
            {primaryLabel && (
              <div className="mt-0.5 text-xs text-base-content/50">{primaryLabel}</div>
            )}

            {departure && (
              <div className="flex items-center gap-2 mt-2 px-2.5 py-1.5 w-fit rounded-md bg-base-200/70 border border-base-300/60 shadow-sm">
                <div
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    departure.tone === 'now'
                      ? 'bg-success animate-pulse'
                      : departure.tone === 'overdue'
                        ? 'bg-warning'
                        : 'bg-base-content/40'
                  }`}
                />
                <span
                  className={`text-xs font-medium tabular-nums ${
                    departure.tone === 'now'
                      ? 'text-success'
                      : departure.tone === 'overdue'
                        ? 'text-warning'
                        : 'text-base-content/70'
                  }`}
                >
                  {departure.tone === 'now'
                    ? t('routeBar.departsNow')
                    : departure.tone === 'overdue'
                      ? t('routeBar.departureOverdue', { time: primaryStopTime ?? '' })
                      : t('routeBar.departsIn', { mins: departure.minutes })}
                </span>
              </div>
            )}

            {(delayInfo || distanceMeters !== null) && (
              <div className="flex items-center gap-2 mt-2 px-2.5 py-1.5 w-fit rounded-md bg-base-200/70 border border-base-300/60 shadow-sm">
                <div
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${uncertain ? 'bg-base-content/40' : 'bg-success animate-pulse'}`}
                />
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  {delayInfo && (
                    <span
                      className={`font-medium ${delayInfo.positive ? 'text-success' : 'text-error'}`}
                    >
                      {delayInfo.text}
                    </span>
                  )}
                  {delayInfo && distanceMeters !== null && (
                    <span aria-hidden className="text-base-content/20">
                      |
                    </span>
                  )}
                  {distanceMeters !== null && (
                    <span className="font-medium text-base-content/60 tabular-nums">
                      {/* Keyed by stop: a new target starts its own count. */}
                      <LiveDistance key={primaryStopKey} meters={distanceMeters} />
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
          <StopButton
            gapBelow={hasUpcoming}
            key={primaryStopId}
            name={stopDetail}
            onStopClick={onStopClick}
            stopId={primaryStopId}
          />
        </div>

        {/* Upcoming stops */}
        {upcomingStops.map((s, i) => (
          <div
            className={`relative flex items-center text-xs text-base-content/70 ${
              i < upcomingStops.length - 1 ? 'pb-3.5' : ''
            }`}
            data-stop-key={s.key}
            key={s.key}
          >
            <div
              className={`absolute rounded-full bg-base-100 border-base-content/40 z-10 flex items-center justify-center ${
                // The last stop is a little larger, to hold its centre dot.
                s.final
                  ? 'left-[2px] top-[2px] w-3 h-3 border-2'
                  : 'left-[3px] top-[3px] w-2.5 h-2.5 border-[2.5px]'
              } ${flowing ? 'stop-flow-dot' : ''}`}
              data-flow={flowing || undefined}
            >
              {s.final && <span className="w-1 h-1 rounded-full bg-base-content/60" />}
            </div>
            <span
              className={`ml-8 truncate font-medium ${flowing ? 'stop-flow-name' : ''}`}
              data-flow={flowing || undefined}
            >
              {s.name}
            </span>
            {s.final && (
              <span className="ml-1.5 shrink-0 text-[10px] uppercase tracking-wide text-base-content/40">
                {t('routeBar.lastStopTag')}
              </span>
            )}
            <span className="ml-auto flex shrink-0 items-center gap-2 pl-2">
              {s.stopId && <BikesAtStop count={bikesAtStops?.get(s.stopId)} />}
              <span className="tabular-nums text-base-content/50">{s.time}</span>
            </span>
            <StopButton
              gapBelow={i < upcomingStops.length - 1}
              name={s.name}
              onStopClick={onStopClick}
              stopId={s.stopId}
            />
          </div>
        ))}
        {upcomingStops.length === 0 && timetableLoading && (
          <div className="space-y-3.5">
            {[1, 2, 3].map((i) => (
              <div className="relative flex items-center text-xs" key={i}>
                <div className="absolute left-[3px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-base-100 border-[2.5px] border-base-content/20 z-10" />
                <div className="ml-8 skeleton h-3 w-32" />
                <div className="skeleton h-3 w-8 ml-auto" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Ring around the next stop that closes as the vehicle covers the stretch
 * leading to it. Between fixes it advances at the pace the marker eases on the
 * map, so the two never disagree about where the vehicle is.
 */
function ApproachRing({ color, progress }: { color: string; progress: number }) {
  return (
    <svg
      aria-hidden
      className="absolute left-2 top-[10px] w-[30px] h-[30px] -translate-x-1/2 -translate-y-1/2 -rotate-90"
      viewBox="0 0 30 30"
    >
      <circle
        className="text-base-content/10"
        cx="15"
        cy="15"
        fill="none"
        r={RING_RADIUS}
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle
        className="transition-[stroke-dashoffset] ease-linear motion-reduce:transition-none"
        cx="15"
        cy="15"
        fill="none"
        r={RING_RADIUS}
        stroke={color}
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - progress)}
        strokeLinecap="round"
        strokeWidth="2.5"
        style={{ transitionDuration: `${VEHICLE_EASE_MS}ms` }}
      />
    </svg>
  );
}

/**
 * A vehicle waiting at its first stop, against its scheduled departure. The
 * timetable is all there is to go on, so this never claims more than "due".
 */
function departureCountdown(seconds: number): {
  /** Close enough to going that the head of the line lights up. */
  imminent: boolean;
  minutes: number;
  /** 0–1: how much of the final wait has run down. */
  ring: number;
  tone: 'later' | 'now' | 'overdue';
} {
  const tone = seconds < -DEPARTING_NOW_SECONDS ? 'overdue' : seconds <= 60 ? 'now' : 'later';
  return {
    imminent: tone === 'now',
    minutes: Math.max(1, Math.ceil(seconds / 60)),
    ring: Math.min(1, Math.max(0, 1 - seconds / DEPARTURE_RING_SECONDS)),
    tone,
  };
}

/**
 * Distance to the next stop, counted down between fixes instead of dropping
 * 80 m at a time every poll.
 */
function LiveDistance({ meters }: { meters: number }) {
  const [shown, setShown] = useState(meters);
  const shownRef = useRef(meters);

  useEffect(() => {
    const from = shownRef.current;
    if (from === meters) return;
    if (prefersReducedMotion() || Math.abs(meters - from) > MAX_TWEEN_METERS) {
      shownRef.current = meters;
      setShown(meters);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / VEHICLE_EASE_MS);
      const value = Math.round(from + (meters - from) * progress);
      if (value !== shownRef.current) {
        shownRef.current = value;
        setShown(value);
      }
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [meters]);

  return <>{formatDistance(shown)}</>;
}

/**
 * Tells each upcoming stop how far down the line it sits (`--flow-at`, 0–1), and
 * puts every flow animation on one clock. Without the shared start a stop that
 * joins the list later would light out of step with the light passing it.
 */
function placeOnFlow(list: HTMLElement, rows: HTMLElement[]): void {
  const rail = list.querySelector<HTMLElement>('[data-flow-rail]');
  if (!rail || rail.offsetHeight === 0) return;
  rows.forEach((row, index) => {
    const dotCentre = index === 0 ? PRIMARY_DOT_CENTRE_PX : UPCOMING_DOT_CENTRE_PX;
    const at = (row.offsetTop + dotCentre - rail.offsetTop) / rail.offsetHeight;
    row.style.setProperty('--flow-at', Math.min(1, Math.max(0, at)).toFixed(3));
  });
  for (const el of list.querySelectorAll<HTMLElement>('[data-flow]')) {
    if (typeof el.getAnimations !== 'function') return;
    for (const animation of el.getAnimations()) {
      if (animation.startTime !== 0) animation.startTime = 0;
    }
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * The tap target of one stop: a clear button laid over its whole row.
 *
 * It is an overlay rather than a wrapper so the row keeps the box the FLIP
 * measures. Each one reaches half-way into the gap on either side, so
 * neighbours meet without overlapping. Give the primary row's a `key` of its
 * stop: that row is reused when the itinerary moves on, and a press begun on
 * one stop must not land on the next.
 */
function StopButton({
  gapBelow = false,
  name,
  onStopClick,
  stopId,
}: {
  /** The row's own box already includes the gap to the row below. */
  gapBelow?: boolean;
  name: string;
  onStopClick: (stopId: string) => void;
  stopId: null | string;
}) {
  const { t } = useTranslation();
  if (!stopId) return null;
  return (
    <button
      aria-label={t('routeBar.showStopAria', { name })}
      className={`absolute -inset-x-2 -top-[7px] z-20 cursor-pointer rounded-lg transition-colors hover:bg-base-content/5 active:bg-base-content/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        gapBelow ? 'bottom-[7px]' : '-bottom-[7px]'
      }`}
      onClick={() => onStopClick(stopId)}
      type="button"
    />
  );
}

/**
 * `atStop`, held back until the list has finished counting the vehicle in.
 *
 * The fix that says "at the stop" arrives while the ring is still closing and
 * the metres are still running down (and the marker is still easing there on
 * the map), so announcing it at once reads as "At stop · 94 m". A vehicle that
 * is already standing when the list opens is shown standing straight away.
 */
function useArrived(atStop: boolean, stopKey: null | string): boolean {
  const [arrived, setArrived] = useState(atStop);
  const stopKeyRef = useRef(stopKey);

  useEffect(() => {
    const approachedThisStop = stopKeyRef.current === stopKey;
    stopKeyRef.current = stopKey;
    const wait = atStop && approachedThisStop && !prefersReducedMotion() ? VEHICLE_EASE_MS : 0;
    const timer = setTimeout(() => setArrived(atStop), wait);
    return () => clearTimeout(timer);
  }, [atStop, stopKey]);

  return arrived && atStop;
}

/**
 * Moves the itinerary's rows instead of swapping them.
 *
 * Rows are matched by `data-stop-key` between renders (first-last-invert-play):
 * a row that is still there slides from where it was, a new one rises in at the
 * bottom, and the stop the vehicle just passed — already gone from the React
 * tree — plays its exit as a detached copy in `ghostLayerRef`, an element React
 * renders empty and never looks inside.
 */
function useItineraryMotion(
  listRef: RefObject<HTMLElement | null>,
  ghostLayerRef: RefObject<HTMLElement | null>
): void {
  const previousRef = useRef<null | {
    first: null | { key: string; node: HTMLElement };
    tops: Map<string, number>;
  }>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      previousRef.current = null;
      return;
    }
    const rows = Array.from(list.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el.dataset.stopKey !== undefined
    );
    const tops = new Map(rows.map((row) => [row.dataset.stopKey as string, row.offsetTop]));
    placeOnFlow(list, rows);
    const previous = previousRef.current;
    const firstRow = rows[0];
    previousRef.current = {
      first: firstRow
        ? { key: firstRow.dataset.stopKey as string, node: firstRow.cloneNode(true) as HTMLElement }
        : null,
      tops,
    };

    if (prefersReducedMotion() || typeof firstRow?.animate !== 'function') return;

    if (!previous) {
      rows.forEach((row, index) => {
        row.animate(
          [
            { opacity: 0, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'none' },
          ],
          {
            delay: index * ENTRANCE_STAGGER_MS,
            duration: 380,
            easing: ADVANCE_EASING,
            fill: 'backwards',
          }
        );
      });
      return;
    }

    // The old first stop is gone and a stop that was below it now leads: the
    // vehicle passed it. (Anything else — a re-resolved trip — just redraws.)
    const passed = previous.first;
    const ghostLayer = ghostLayerRef.current;
    const advanced =
      !!passed && !tops.has(passed.key) && previous.tops.has(firstRow.dataset.stopKey as string);
    if (advanced && passed && ghostLayer) {
      const ghost = passed.node;
      ghost.removeAttribute('data-stop-key');
      ghost.style.position = 'absolute';
      ghost.style.inset = '0 0 auto 0';
      ghostLayer.appendChild(ghost);
      const exit = ghost.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-20px)' },
        ],
        { duration: ADVANCE_MS * 0.7, easing: 'ease-in', fill: 'forwards' }
      );
      exit.onfinish = () => ghost.remove();
      exit.oncancel = () => ghost.remove();
    }

    for (const row of rows) {
      const top = tops.get(row.dataset.stopKey as string) as number;
      const was = previous.tops.get(row.dataset.stopKey as string);
      if (was === undefined) {
        row.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: ADVANCE_MS, easing: ADVANCE_EASING }
        );
      } else if (was !== top) {
        row.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], {
          duration: ADVANCE_MS,
          easing: ADVANCE_EASING,
        });
      }
    }
  });
}
