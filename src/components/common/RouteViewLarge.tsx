/**
 * Route details panel — redesigned with metro-diagram sidebar.
 *
 * Desktop  : fixed left side panel (380 px wide, full height),
 *            no backdrop so the map stays interactive.
 * Mobile   : full-screen overlay with backdrop.
 *
 * Stop list + vertical metro diagram share the same scrollable flex row so
 * the dots on the line always align with the corresponding stop rows.
 */

import { ArrowLeft, Bus, Train, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../utils/gtfs';
import type { VehiclePosition } from '../../utils/vehicles';

import { isNightRoute } from '../../utils/nightLines';
import { routeBadgeColor } from '../../utils/routeStyle';
import { NightMoon } from './NightMoon';
import { RouteDirectionHeader } from './RouteDirectionHeader';
import { RouteStopList } from './RouteStopList';

type DirectionFilter = 'A' | 'B';

interface RouteViewLargeProps {
  /** Trip id of the currently focused vehicle, drawn with a heavier ring. */
  focusedTripId?: null | string;
  /** Default direction — 'A' or 'B'. */
  initialDirectionFilter?: DirectionFilter;
  isOpen: boolean;
  /** Parent station ID of the journey destination stop (from Plan Journey). */
  journeyFromParentId?: null | string;
  /** Parent station ID of the journey origin stop (from Plan Journey). */
  journeyToParentId?: null | string;
  onClose: () => void;
  onStopClick: (stopId: string) => void;
  /** Focus a vehicle picked off the line; the panel closes onto its itinerary. */
  onVehicleClick: (tripId: string) => void;
  orderedStops?: Record<string, string[]>;
  route: Route;
  routeStops: string[];
  stopsById: Map<string, Stop>;
  vehicles: VehiclePosition[];
}

export const RouteViewLarge = memo(function RouteViewLarge({
  focusedTripId,
  initialDirectionFilter = 'A',
  isOpen,
  journeyFromParentId,
  journeyToParentId,
  onClose,
  onStopClick,
  onVehicleClick,
  orderedStops,
  route,
  routeStops,
  stopsById,
  vehicles,
}: RouteViewLargeProps) {
  const { t } = useTranslation();

  // Compute direction keys and labels from orderedStops
  const directionKeys = orderedStops
    ? Object.keys(orderedStops).sort((a, b) => Number(a) - Number(b))
    : ['0', '1'];

  // For each direction, get the ending stop name
  const directionLabels = directionKeys.map((key) => {
    const ids = orderedStops?.[key] || [];
    const endId = ids[ids.length - 1] || ids[0] || null;
    const stopName = endId ? stopsById.get(endId)?.name || endId : key;
    return {
      key,
      label: stopName,
    };
  });

  // Map 'A'→directionKeys[0], 'B'→directionKeys[1]
  const initialKey =
    initialDirectionFilter === 'B' ? (directionKeys[1] ?? '1') : (directionKeys[0] ?? '0');

  // Track selected direction by key (default based on initialDirectionFilter)
  const [directionKey, setDirectionKey] = useState<string>(initialKey);

  /** Step to the next direction of the line (two on ZET lines, but cycle anyway). */
  const switchDirection = () => {
    if (directionKeys.length < 2) return;
    const idx = directionKeys.indexOf(directionKey);
    setDirectionKey(directionKeys[(idx + 1) % directionKeys.length]);
  };

  // Ordered stop IDs for the active direction
  const orderedStopIds: string[] = orderedStops?.[directionKey]?.length
    ? orderedStops[directionKey]
    : routeStops;

  // Vehicles for this direction (direction 0 = A, 1 = B, fallback to all)
  const directionIndex = directionKeys.indexOf(directionKey);
  const dirVehicles = vehicles.filter((v) => v.direction === directionIndex);
  const filteredVehicles: VehiclePosition[] = dirVehicles.length > 0 ? dirVehicles : vehicles;

  const color = routeBadgeColor(route);
  const RouteIcon = route.type === 3 ? Bus : Train;

  // Compute journey segment indices from parent station IDs
  const journeySegment = useMemo(() => {
    if (!journeyFromParentId || !journeyToParentId) return null;
    const fromIdx = orderedStopIds.findIndex(
      (id) => stopsById.get(id)?.parentStation === journeyFromParentId
    );
    // Find last occurrence of the toParentId (in case there are multiple platforms)
    let toIdx = -1;
    for (let i = orderedStopIds.length - 1; i >= 0; i--) {
      if (stopsById.get(orderedStopIds[i])?.parentStation === journeyToParentId) {
        toIdx = i;
        break;
      }
    }
    if (fromIdx === -1 || toIdx === -1 || toIdx <= fromIdx) return null;
    return { fromIdx, toIdx };
  }, [journeyFromParentId, journeyToParentId, orderedStopIds, stopsById]);

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile-only backdrop */}
      <div
        className="fixed inset-0 z-[3000] bg-black/50 backdrop-blur-sm sm:hidden"
        onClick={onClose}
        style={{ animation: 'backdrop-fade-in 0.15s ease-out' }}
      />

      {/* Panel */}
      <div
        className="fixed inset-0 z-[3100] flex flex-col bg-base-100 overflow-hidden sm:inset-auto sm:left-0 sm:top-0 sm:bottom-0 sm:w-[380px] sm:shadow-2xl sm:border-r sm:border-base-300"
        style={{ animation: 'modal-fade-in 0.2s ease-out' }}
      >
        {/* Header */}
        <div className="flex-shrink-0 px-3 pt-3 pb-2 border-b border-base-300">
          {/* Row 1: back / badge / name / close */}
          <div className="flex items-center gap-2 mb-2">
            <button
              aria-label={t('common.close')}
              className="btn btn-ghost btn-sm p-1.5 min-h-[36px] min-w-[36px]"
              onClick={onClose}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <span
              className="badge badge-lg font-bold text-mode-ink shrink-0"
              style={{ backgroundColor: color }}
            >
              {route.shortName}
              {isNightRoute(route) && <NightMoon className="w-3.5 h-3.5" />}
            </span>

            <RouteIcon className="w-3.5 h-3.5 opacity-40 shrink-0" />

            <h2 className="font-bold text-sm leading-snug flex-1 min-w-0 line-clamp-2">
              {route.longName}
            </h2>

            <button
              aria-label={t('common.close')}
              className="btn btn-ghost btn-circle btn-sm p-1.5 min-h-[36px] min-w-[36px]"
              onClick={onClose}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Row 2: active direction — switchable unless a journey pins it */}
          <RouteDirectionHeader
            caption={
              journeySegment ? t('routeModal.journeyDirection') : t('routeBar.directionTowards')
            }
            color={color}
            label={directionLabels[directionIndex]?.label ?? ''}
            onSwitch={!journeySegment && directionLabels.length > 1 ? switchDirection : undefined}
          />
        </div>

        {/* Scrollable body: metro diagram + stop list side-by-side */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          <RouteStopList
            color={color}
            focusedTripId={focusedTripId}
            journeySegment={journeySegment}
            onStopClick={onStopClick}
            onVehicleClick={onVehicleClick}
            orderedStopIds={orderedStopIds}
            routeType={route.type}
            stopsById={stopsById}
            vehicles={filteredVehicles}
          />
        </div>
      </div>
    </>
  );
});
