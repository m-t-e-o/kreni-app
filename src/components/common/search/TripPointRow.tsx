import { ChevronRight, Landmark, Map as MapIcon, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { NamedTripPoint, TripPoint } from '../../../utils/tripPoints';

import { tripPointName } from '../../../utils/tripPoints';

const ICONS = {
  district: MapIcon,
  neighbourhood: MapIcon,
  place: Landmark,
  stop: MapPin,
};

/** Lines named in a row before the rest is only counted. */
const MAX_LINES = 8;

interface TripPointRowProps {
  /** The other name the search matched, shown so the row explains itself. */
  alias?: string;
  onSelect: (point: TripPoint) => void;
  point: NamedTripPoint;
}

/** A stop, or a name that opens the list of its stops. */
export function TripPointRow({ alias, onSelect, point }: TripPointRowProps) {
  const { t } = useTranslation();
  const Icon = ICONS[point.kind];

  const details = () => {
    switch (point.kind) {
      case 'district':
        return [
          t('tripPoints.district'),
          t('tripPoints.neighbourhoodCount', { count: point.neighbourhoods.length }),
        ];
      case 'neighbourhood':
        return [
          t('tripPoints.neighbourhood'),
          t('tripPoints.stopCount', { count: point.stopIds.length }),
        ];
      case 'place':
        return [t('tripPoints.place'), t('tripPoints.stopCount', { count: point.stopIds.length })];
      case 'stop': {
        const lines = point.routes.map((r) => r.shortName);
        const rest = lines.length - MAX_LINES;
        return [
          point.area?.name ?? t('tripPoints.stop'),
          lines.slice(0, MAX_LINES).join(', ') + (rest > 0 ? ` +${rest}` : ''),
        ];
      }
    }
  };

  return (
    <button
      className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-base-200 active:bg-base-300"
      onClick={() => onSelect(point)}
      type="button"
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0 text-base-content/50" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium leading-snug">
          {tripPointName(point)}
          {alias && <span className="font-normal text-base-content/60"> ({alias})</span>}
        </span>
        <span className="block truncate text-xs text-base-content/60">
          {details().filter(Boolean).join(' · ')}
        </span>
      </span>
      {point.kind !== 'stop' && (
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-base-content/40" />
      )}
    </button>
  );
}
