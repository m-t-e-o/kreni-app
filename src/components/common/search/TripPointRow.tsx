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
  /** Another row has the same name, so this one says what or where it is. */
  sharesName?: boolean;
}

/** One name to pick. The icon tells what it is; words only where that is not enough. */
export function TripPointRow({ alias, onSelect, point, sharesName }: TripPointRowProps) {
  const { t } = useTranslation();
  const Icon = ICONS[point.kind];

  const details = () => {
    if (point.kind !== 'stop') return sharesName ? [t(`tripPoints.${point.kind}`)] : [];
    const lines = point.routes.map((r) => r.shortName);
    const rest = lines.length - MAX_LINES;
    return [
      sharesName && point.area?.name,
      lines.slice(0, MAX_LINES).join(', ') + (rest > 0 ? ` +${rest}` : ''),
    ];
  };
  const subtitle = details().filter(Boolean).join(' · ');

  return (
    <button
      className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-base-200 active:bg-base-300"
      onClick={() => onSelect(point)}
      type="button"
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0 text-base-content/50" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium leading-snug">
          {tripPointName(point)}
          {alias && <span className="font-normal text-base-content/60"> ({alias})</span>}
        </span>
        {subtitle && (
          <span className="block truncate text-xs text-base-content/60">{subtitle}</span>
        )}
      </span>
      {point.kind === 'district' && (
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-base-content/40" />
      )}
    </button>
  );
}
