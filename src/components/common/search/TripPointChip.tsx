import type { TripEndPoint } from '../../../utils/tripPlan';

import { type NamedTripPoint, tripPointName } from '../../../utils/tripPoints';
import { TRIP_POINT_ICONS } from './tripPointIcons';

/** A name offered before typing. The icon tells a neighbourhood from a place or a stop. */
export function TripPointChip({ onSelect, point }: { onSelect: () => void; point: TripEndPoint }) {
  if (point.kind === 'location') return null;
  const named: NamedTripPoint = point;
  const Icon = TRIP_POINT_ICONS[named.kind];
  return (
    <button
      className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-base-300 pr-4 pl-3 text-sm font-medium transition-colors hover:bg-base-200 active:bg-base-200"
      onClick={onSelect}
      type="button"
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0 text-quiet" />
      {tripPointName(named)}
    </button>
  );
}
