import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { Stop } from '../../utils/gtfs';
import type { OpenTrip, RideVehicle, RideView } from '../../utils/openTrip';
import type { TripEndPoint, TripLeg } from '../../utils/tripPlan';

import { formatMinutes } from '../../utils/format';
import { rideView } from '../../utils/openTrip';
import { routeBadgeColor } from '../../utils/routeStyle';
import { tripPointName } from '../../utils/tripPoints';
import { RouteBadge } from './RouteBadge';

export interface TripStripProps {
  className?: string;
  /** The leg the card around it is about. */
  legIndex: number;
  /** Back to the results this trip was picked from. */
  onBack: () => void;
  /** Forget the trip and show the card as usual. */
  onEnd: () => void;
  /** Open the stop where the next line leaves from. */
  onNextLeg: () => void;
  stopsById: Map<string, Stop>;
  trip: OpenTrip;
  /** The vehicle the card is about; without one the strip only names the stops. */
  vehicle?: null | RideVehicle;
}

/** The planned trip, inside a stop's or a vehicle's card: where to get off, and what then. */
export function TripStrip({
  className = '',
  legIndex,
  onBack,
  onEnd,
  onNextLeg,
  stopsById,
  trip: { ends, option },
  vehicle,
}: TripStripProps) {
  const { t } = useTranslation();
  const leg = option.legs[legIndex];
  const next = option.legs.at(legIndex + 1);
  const color = routeBadgeColor(leg.route);
  const view = vehicle ? rideView(leg, vehicle, stopsById) : null;
  const ride = view?.kind === 'ride' ? view : null;

  const nameAt = (l: TripLeg, i: number) => stopsById.get(l.parentStopIds[i])?.name ?? '';
  const endName = (point: TripEndPoint) =>
    point.kind === 'location' ? t('tripPoints.myLocation') : tripPointName(point);
  const offName = nameAt(leg, leg.toIndex);
  // A neighbourhood has no door to walk to.
  const walkOn = !next && ends.to.kind !== 'neighbourhood' && option.walkTo;
  const when = (stop: Extract<RideView, { kind: 'ride' }>['off']) => {
    if (stop.stopsAway == null) return formatMinutes(stop.minutes);
    if (stop.stopsAway === 0) return t('trip.now');
    return stop.stopsAway === 1 ? t('trip.nextStop') : t('trip.inStops', { count: stop.stopsAway });
  };

  return (
    <section
      aria-label={t('trip.yourTrip')}
      className={`overflow-hidden rounded-xl border border-primary/30 bg-primary/10 ${className}`}
    >
      <div className="flex items-center">
        <button
          aria-label={t('routeBar.backToResults')}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1 pl-2 text-left text-xs text-base-content/70 transition-colors hover:text-base-content"
          onClick={onBack}
          type="button"
        >
          <ChevronLeft aria-hidden className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {endName(ends.from)} – {endName(ends.to)}
          </span>
        </button>
        <button
          aria-label={t('trip.end')}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-base-content/60 transition-colors hover:text-base-content"
          onClick={onEnd}
          type="button"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-2.5">
        {view && !ride ? (
          <p className="text-sm">
            {t(view.kind === 'passed' ? 'trip.alreadyPassed' : 'trip.notServed', { stop: offName })}
          </p>
        ) : (
          <div className="space-y-1.5">
            {ride && ride.board.stopsAway !== null && (
              <Row color={color} when={when(ride.board)}>
                {t('trip.getOn')}{' '}
                <strong className="font-semibold">{nameAt(leg, leg.fromIndex)}</strong>
              </Row>
            )}
            <Row color={color} filled when={ride && when(ride.off)}>
              {t('trip.getOff')} <strong className="font-semibold">{offName}</strong>
              {!!walkOn && (
                <span className="block text-xs text-base-content/60">
                  {t('nearbyStops.walk', { minutes: walkOn })}
                </span>
              )}
            </Row>
          </div>
        )}
        {ride && !vehicle?.position && (
          <p className="mt-1.5 text-xs text-base-content/60">{t('trip.fromTimetable')}</p>
        )}
      </div>

      {next && (
        <button
          className="flex min-h-11 w-full items-center gap-2 border-t border-primary/20 px-3 py-1.5 text-left text-sm transition-colors hover:bg-primary/10 active:bg-primary/20"
          onClick={onNextLeg}
          type="button"
        >
          <span className="shrink-0 text-base-content/70">{t('trip.then')}</span>
          <RouteBadge className="min-w-[2.5rem] shrink-0 justify-center" route={next.route} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate">
              {t('trip.towards', { place: nameAt(next, next.parentStopIds.length - 1) })}
            </span>
            {option.transferWalk > 0 && (
              <span className="block truncate text-xs text-base-content/60">
                {nameAt(next, next.fromIndex)} ·{' '}
                {t('nearbyStops.walk', { minutes: option.transferWalk })}
              </span>
            )}
          </span>
          <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-base-content/50" />
        </button>
      )}
    </section>
  );
}

/** Marked like the stops on the map: a ring to get on at, filled where the ride ends. */
function Row({
  children,
  color,
  filled = false,
  when,
}: {
  children: ReactNode;
  color: string;
  filled?: boolean;
  when?: null | string;
}) {
  return (
    <p className="flex items-baseline gap-2 text-sm leading-snug">
      <span
        aria-hidden
        className="h-2.5 w-2.5 shrink-0 rounded-full border-2"
        style={{ backgroundColor: filled ? color : undefined, borderColor: color }}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {when && <span className="shrink-0 font-semibold tabular-nums">{when}</span>}
    </p>
  );
}
