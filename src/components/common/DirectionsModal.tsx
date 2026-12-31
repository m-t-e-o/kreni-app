import { ArrowUpDown, MapPin, Star, X } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { TripField } from '../../hooks/useDirectionsModal';
import type { Route, Stop } from '../../utils/gtfs';
import type { Position } from '../../utils/nearbyStops';
import type { OpenTrip } from '../../utils/openTrip';
import type { AllVehiclePosition } from '../../utils/vehicles';

import { useDirectionsModal } from '../../hooks/useDirectionsModal';
import { tripPointKey } from '../../utils/tripPlan';
import { tripPointName } from '../../utils/tripPoints';
import { SearchField } from './search/SearchField';
import { TripPointDropdown } from './search/TripPointDropdown';
import { TripResults } from './search/TripResults';
import { TripStepView } from './search/TripStepView';

interface DirectionsModalProps {
  /** Open on these ends' results instead of an empty search. */
  initialEnds?: null | OpenTrip['ends'];
  isOpen: boolean;
  locateError: null | string;
  onClose: () => void;
  onOpenTrip: (trip: OpenTrip) => void;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
  userLocation: null | Position;
  vehicles: AllVehiclePosition[];
}

export const DirectionsModal = memo(function DirectionsModal(props: DirectionsModalProps) {
  const { t } = useTranslation();
  const trip = useDirectionsModal(props);
  const { picked, queries, step } = trip;
  const [focused, setFocused] = useState<null | TripField>(null);

  if (!props.isOpen) return null;

  const field = (which: TripField) => {
    const inputRef = which === 'from' ? trip.fromInputRef : trip.toInputRef;
    const point = picked[which];
    if (point) {
      return (
        <PickedEnd
          label={t(which === 'from' ? 'search.dirFromLabel' : 'search.dirToLabel')}
          name={point.kind === 'location' ? t('tripPoints.myLocation') : tripPointName(point)}
          onClear={() => trip.clear(which)}
        />
      );
    }
    return (
      <>
        <SearchField
          inputRef={inputRef}
          onBlur={() => setTimeout(() => setFocused((f) => (f === which ? null : f)), 150)}
          onChange={(value) => trip.setQuery(which, value)}
          onFocus={() => setFocused(which)}
          placeholder={t(
            which === 'from' ? 'search.placeholder.fromWhere' : 'search.placeholder.toWhere'
          )}
          value={queries[which]}
        />
        <TripPointDropdown
          districts={trip.districts}
          inputRef={inputRef}
          isOpen={focused === which}
          onPickLocation={() => {
            setFocused(null);
            trip.pickLocation(which);
          }}
          onSelect={(point) => {
            setFocused(null);
            trip.pickPoint(which, point);
          }}
          query={queries[which]}
          recentPoints={trip.recentPoints}
          results={trip.results[which]}
        />
      </>
    );
  };

  return (
    <div className="fixed inset-0 z-[3000] flex items-start justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={props.onClose}
        style={{ animation: 'backdrop-fade-in 0.15s ease-out' }}
      />

      {/* Modal */}
      <div
        className="modal-card-safe relative w-full max-w-lg mx-2 bg-base-100 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        style={{ animation: 'modal-fade-in 0.2s ease-out' }}
      >
        {step ? (
          <TripStepView
            locateError={props.locateError}
            nothingNear={trip.nothingNearUser}
            onBack={trip.stepBack}
            onPickPoint={(point) => trip.pickPoint(step.field, point)}
            onRetryLocation={() => trip.pickLocation(step.field)}
            step={step}
          />
        ) : (
          <>
            <div className="p-4 border-b border-base-300">
              {/* Title row */}
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-lg font-bold flex-1">{t('search.planJourney')}</h2>
                <button
                  aria-label={t('common.close')}
                  className="btn btn-ghost btn-circle btn-sm -mr-2 min-h-[44px] min-w-[44px]"
                  onClick={props.onClose}
                  type="button"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {field('from')}
                  {field('to')}
                </div>
                <button
                  aria-label={t('search.swapStopsAria')}
                  className="btn btn-ghost btn-circle -mr-2 h-11 w-11 shrink-0"
                  disabled={!picked.from && !picked.to}
                  onClick={trip.handleDirSwap}
                  type="button"
                >
                  <ArrowUpDown aria-hidden className="h-5 w-5" />
                </button>
              </div>

              {/* Favourite stops quick-select */}
              {trip.favStops.length > 0 &&
                !(picked.from && picked.to) &&
                !queries.from &&
                !queries.to && (
                  <div className="mt-3">
                    <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1.5">
                      <Star className="w-3 h-3 fill-current text-warning" />
                      <span>{t('search.favourites')}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {trip.favStops.map((point) => (
                        <button
                          className="badge badge-outline badge-lg hover:badge-primary transition-colors cursor-pointer text-xs"
                          key={tripPointKey(point)}
                          onClick={() => trip.pickPoint(picked.from ? 'to' : 'from', point)}
                          type="button"
                        >
                          {point.kind !== 'location' && tripPointName(point)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>

            {trip.ends && (
              <div className="flex-1 overflow-y-auto overscroll-contain">
                <TripResults
                  ends={trip.ends}
                  loading={trip.loading}
                  onOpenTrip={(opened) => {
                    const { from, to } = picked;
                    if (from && to) props.onOpenTrip({ ...opened, ends: { from, to } });
                  }}
                  stopsById={props.stopsById}
                  trips={trip.trips}
                  vehicles={props.vehicles}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});

/** A chosen end, in the shape of the field it came from; a tap goes back to typing. */
function PickedEnd({ label, name, onClear }: { label: string; name: string; onClear: () => void }) {
  return (
    <button
      className="flex h-12 w-full items-center rounded-full border border-transparent bg-base-200 pl-4 pr-0.5 text-left transition-colors hover:bg-base-300 active:bg-base-300"
      onClick={onClear}
      type="button"
    >
      <MapPin aria-hidden className="h-5 w-5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col px-3">
        <span className="text-[11px] leading-tight text-base-content/60">{label}</span>
        <span className="truncate text-sm font-semibold leading-tight">{name}</span>
      </span>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center text-base-content/60">
        <X aria-hidden className="h-4 w-4" />
      </span>
    </button>
  );
}
