import { Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { StopDeparture } from '../../hooks/useStopDepartures';
import type { LineDepartures } from '../../utils/nearbyStops';

import { formatTime24h } from '../../utils/gtfs';
import { RouteBadge } from './RouteBadge';

/**
 * One line towards one destination, with its next two departures. As on the
 * stop's own board, green minutes are a tracked vehicle and a plain clock time
 * is the timetable.
 */
export function LineDeparturesRow({
  line: { following, next },
  onSelect,
}: {
  line: LineDepartures;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const live = isLive(next);
  const uncertain = next.serviceState === 'stale' || next.serviceState === 'stationary';

  const time = (departure: StopDeparture) => {
    if (isLive(departure)) {
      // Rounded up, as on the board: promising too early makes people miss trust in it.
      const mins = Math.max(1, Math.ceil(departure.etaSeconds / 60));
      return t('vehicleCard.minutesTilde', { mins });
    }
    return formatTime24h(
      departure.realtimeSource !== null && departure.delaySeconds !== null
        ? departure.adjustedMinutes
        : departure.scheduledMinutes
    );
  };

  return (
    <button
      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-left transition-colors hover:bg-base-200 active:bg-base-300"
      onClick={onSelect}
      type="button"
    >
      <RouteBadge
        className="badge-sm min-w-[2.5rem] shrink-0 justify-center"
        route={{
          id: next.routeId,
          longName: next.routeLongName,
          shortName: next.routeShortName,
          type: next.routeType,
        }}
      />
      <span className="min-w-0 flex-1 truncate text-sm">{next.tripDestinationName}</span>
      <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums">
        {uncertain ? (
          <span className="text-xs text-base-content/60">{t('vehicleCard.arrivalUncertain')}</span>
        ) : (
          <>
            {live && <Navigation aria-hidden className="h-3 w-3 text-success" />}
            <span className={`text-sm font-bold ${live ? 'text-success' : ''}`}>{time(next)}</span>
          </>
        )}
        {following && !uncertain && (
          <span className="text-xs text-base-content/60">{time(following)}</span>
        )}
      </span>
    </button>
  );
}

function isLive({ hasGps, passedStop, serviceState }: StopDeparture): boolean {
  return hasGps && !passedStop && (!serviceState || serviceState === 'approaching');
}
