import { Footprints, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Stop } from '../../../utils/gtfs';
import type { OpenTrip } from '../../../utils/openTrip';
import type { PlannedTrip, TripEnd } from '../../../utils/tripPlan';

import { walkBetween } from '../../../utils/tripPlan';
import { TripRow } from './TripRow';

interface TripResultsProps {
  ends: { from: TripEnd; to: TripEnd };
  /** The timetable could not be loaded. */
  failed: boolean;
  loading: boolean;
  /** Tapping a trip opens the platform it leaves from. */
  onOpenTrip: (trip: Omit<OpenTrip, 'ends'>) => void;
  stopsById: Map<string, Stop>;
  trips: PlannedTrip[];
}

const FIRST_SHOWN = 3;
/** Up to here walking the whole way is worth a mention. */
const WALKABLE_MINUTES = 15;

export function TripResults({
  ends,
  failed,
  loading,
  onOpenTrip,
  stopsById,
  trips,
}: TripResultsProps) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  /** The best trip is open until another is tapped; null = all closed. */
  const [picked, setPicked] = useState<null | string>();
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
        <p className="py-4 text-center text-sm text-base-content/70">
          {t(failed ? 'trip.failed' : 'trip.none')}
        </p>
      ) : (
        <>
          <div className="divide-y divide-base-300 overflow-hidden rounded-xl border border-base-300">
            {shown.map((trip, i) => {
              const key = tripKeyOf(trip);
              const expanded = picked === undefined ? i === 0 : picked === key;
              return (
                <TripRow
                  ends={ends}
                  expanded={expanded}
                  key={key}
                  onOpenTrip={onOpenTrip}
                  onToggle={() => setPicked(expanded ? null : key)}
                  stopsById={stopsById}
                  trip={trip}
                />
              );
            })}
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

const tripKeyOf = ({ option }: PlannedTrip) => option.legs.map((leg) => leg.route.id).join('-');
