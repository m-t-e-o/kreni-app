import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { TripStep } from '../../../hooks/useDirectionsModal';
import type { TripPoint } from '../../../utils/tripPoints';

import { useNavigationStore } from '../../../stores/navigationStore';
import { TripPointRow } from './TripPointRow';

interface TripStepViewProps {
  locateError: null | string;
  /** The user's position is known, but no stop is around it. */
  nothingNear: boolean;
  onBack: () => void;
  onPickPoint: (point: TripPoint) => void;
  onRetryLocation: () => void;
  step: TripStep;
}

/** The neighbourhoods of a district, or the wait for the user's position. */
export function TripStepView({
  locateError,
  nothingNear,
  onBack,
  onPickPoint,
  onRetryLocation,
  step,
}: TripStepViewProps) {
  const { t } = useTranslation();
  const { area } = step;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-base-300 p-4">
        <button
          aria-label={t('common.back')}
          className="btn btn-ghost btn-circle btn-sm -ml-2 min-h-[44px] min-w-[44px]"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-lg font-bold leading-tight">
            {area === 'locating' ? t('tripPoints.myLocation') : area.name}
          </h2>
          {area !== 'locating' && (
            <p className="text-sm text-base-content/60">{t('tripPoints.pickNeighbourhood')}</p>
          )}
        </div>
      </div>

      <div className="flex-1 divide-y divide-base-300 overflow-y-auto overscroll-contain">
        {area === 'locating' ? (
          <LocationStatus error={locateError} nothingNear={nothingNear} onRetry={onRetryLocation} />
        ) : (
          area.neighbourhoods.map((point) => (
            <TripPointRow key={point.name} onSelect={onPickPoint} point={point} />
          ))
        )}
      </div>
    </>
  );
}

function LocationStatus({
  error,
  nothingNear,
  onRetry,
}: {
  error: null | string;
  nothingNear: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const locating = useNavigationStore((s) => s.locating);
  if (nothingNear) {
    return <p className="p-6 text-center text-sm">{t('tripPoints.nothingNear')}</p>;
  }
  if (locating) {
    return (
      <p className="flex items-center justify-center gap-3 p-6 text-sm" role="status">
        <span aria-hidden className="loading loading-spinner loading-sm" />
        {t('tripPoints.locating')}
      </p>
    );
  }
  return (
    <div className="space-y-4 p-6 text-center">
      <p className="text-sm" role="alert">
        {error ?? t('geolocation.unavailable')}
      </p>
      <button className="btn btn-outline min-h-[44px]" onClick={onRetry} type="button">
        {t('tripPoints.retryLocation')}
      </button>
    </div>
  );
}
