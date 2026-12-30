import { ArrowUpDown, MapPin, Star, X } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../utils/gtfs';
import type { AllVehiclePosition } from '../../utils/vehicles';
import type { JourneyStopFilter } from './search/DirectionsContent';

import { useDirectionsModal } from '../../hooks/useDirectionsModal';
import { DirectionsContent } from './search/DirectionsContent';
import { SearchField } from './search/SearchField';
import { StopDropdown } from './search/StopDropdown';

interface DirectionsModalProps {
  initialFromStop?: null | Stop;
  initialToStop?: null | Stop;
  isOpen: boolean;
  onClose: () => void;
  /** Transit results hand off to the boarding stop view, filtered to the journey. */
  onSelectJourneyStop: (childStopId: string, filter: JourneyStopFilter) => void;
  onSelectRoute: (
    routeId: string,
    routeType: number,
    directionFilter?: 'A' | 'B',
    tripId?: null | string,
    fromParentId?: null | string,
    toParentId?: null | string
  ) => void;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
  vehicles: AllVehiclePosition[];
}

export const DirectionsModal = memo(function DirectionsModal(props: DirectionsModalProps) {
  const { t } = useTranslation();
  const {
    dirFromStop,
    dirLoading,
    dirResultLabel,
    dirResults,
    dirToQuery,
    dirToStop,
    favStops,
    filteredDirStops,
    fromInputRef,
    fromQuery,
    handleDirStopSelect,
    handleDirSwap,
    handleSelectDirectionsRoute,
    setDirActiveField,
    setDirFromStop,
    setDirToQuery,
    setDirToStop,
    setFromQuery,
    toInputRef,
    vehicles,
  } = useDirectionsModal(props);

  const [fromFocused, setFromFocused] = useState(false);
  const [toFocused, setToFocused] = useState(false);

  if (!props.isOpen) return null;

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
        {/* Header */}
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
              {dirFromStop ? (
                <PickedStop
                  label={t('search.dirFromLabel')}
                  onClear={() => {
                    setDirFromStop(null);
                    setDirActiveField('from');
                    setTimeout(() => fromInputRef.current?.focus(), 50);
                  }}
                  stop={dirFromStop}
                />
              ) : (
                <SearchField
                  inputRef={fromInputRef}
                  onBlur={() => setTimeout(() => setFromFocused(false), 150)}
                  onChange={(value) => {
                    setFromQuery(value);
                    setDirActiveField('from');
                  }}
                  onFocus={() => {
                    setDirActiveField('from');
                    setFromFocused(true);
                  }}
                  placeholder={t('search.placeholder.fromWhere')}
                  value={fromQuery}
                />
              )}
              {dirToStop ? (
                <PickedStop
                  label={t('search.dirToLabel')}
                  onClear={() => {
                    setDirToStop(null);
                    setDirToQuery('');
                    setDirActiveField('to');
                    setTimeout(() => toInputRef.current?.focus(), 50);
                  }}
                  stop={dirToStop}
                />
              ) : (
                <SearchField
                  inputRef={toInputRef}
                  onBlur={() => setTimeout(() => setToFocused(false), 150)}
                  onChange={(value) => {
                    setDirToQuery(value);
                    setDirActiveField('to');
                  }}
                  onFocus={() => {
                    setDirActiveField('to');
                    setToFocused(true);
                  }}
                  placeholder={t('search.placeholder.toWhere')}
                  value={dirToQuery}
                />
              )}
            </div>
            <button
              aria-label={t('search.swapStopsAria')}
              className="btn btn-ghost btn-circle -mr-2 h-11 w-11 shrink-0"
              disabled={!dirFromStop && !dirToStop}
              onClick={handleDirSwap}
              type="button"
            >
              <ArrowUpDown aria-hidden className="h-5 w-5" />
            </button>
          </div>

          {/* Favourite stops quick-select */}
          {favStops.length > 0 && !fromQuery && !dirToQuery && (
            <div className="mt-3">
              <div className="flex items-center gap-1 text-xs text-base-content/60 mb-1.5">
                <Star className="w-3 h-3 fill-current text-warning" />
                <span>{t('search.favourites')}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {favStops.map((stop) => (
                  <button
                    className="badge badge-outline badge-lg hover:badge-primary transition-colors cursor-pointer text-xs"
                    key={stop.id}
                    onClick={() => handleDirStopSelect(stop)}
                    type="button"
                  >
                    {stop.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <StopDropdown
          hasMore={filteredDirStops.hasMore}
          inputRef={fromInputRef}
          isOpen={fromFocused && !dirFromStop}
          onSelect={handleDirStopSelect}
          stops={filteredDirStops.stops}
        />
        <StopDropdown
          hasMore={filteredDirStops.hasMore}
          inputRef={toInputRef}
          isOpen={toFocused && !dirToStop}
          onSelect={handleDirStopSelect}
          stops={filteredDirStops.stops}
        />

        {/* Route results — only visible once both stops are selected */}
        {dirFromStop && dirToStop && (
          <div className="flex-1 overflow-y-auto overscroll-contain">
            <DirectionsContent
              dirFromStop={dirFromStop}
              dirLoading={dirLoading}
              dirResultLabel={dirResultLabel}
              dirResults={dirResults}
              dirToStop={dirToStop}
              onSelectDirectionsRoute={handleSelectDirectionsRoute}
              onSelectJourneyStop={props.onSelectJourneyStop}
              stopsById={props.stopsById}
              vehicles={vehicles}
            />
          </div>
        )}
      </div>
    </div>
  );
});

/** A chosen stop, in the shape of the field it came from; a tap goes back to typing. */
function PickedStop({ label, onClear, stop }: { label: string; onClear: () => void; stop: Stop }) {
  return (
    <button
      className="flex h-12 w-full items-center rounded-full border border-transparent bg-base-200 pl-4 pr-0.5 text-left transition-colors hover:bg-base-300 active:bg-base-300"
      onClick={onClear}
      type="button"
    >
      <MapPin aria-hidden className="h-5 w-5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col px-3">
        <span className="text-[11px] leading-tight text-base-content/60">{label}</span>
        <span className="truncate text-sm font-semibold leading-tight">{stop.name}</span>
      </span>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center text-base-content/60">
        <X aria-hidden className="h-4 w-4" />
      </span>
    </button>
  );
}
