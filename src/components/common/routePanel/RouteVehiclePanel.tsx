/**
 * Unified route + vehicle panel (the fixed top-left card in GTFS mode).
 *
 * A single reactive card whose content is a pure function of one fact passed in:
 * `activeTripId` — is a vehicle focused?
 *
 * States:
 *  1. Browse (no `activeTripId`)          — the whole line of stops (same metro
 *     diagram as `RouteViewLarge`) with every vehicle on it, plus a direction
 *     toggle and the no-vehicles banner
 *  2. Focused (`activeTripId`)            — the vehicle's itinerary (next stops)
 *
 * Whether the map is currently locked to the focused vehicle is not this card's
 * concern: focusing follows, and the re-centre control lives on the map.
 */

import { ArrowRight, Bus, CalendarOff, ChevronLeft, Maximize2, Star, Train, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, RouteTimetable, Stop } from '../../../utils/gtfs';
import type {
  ParsedServiceAlert,
  ParsedTripUpdate,
  ParsedVehiclePosition,
} from '../../../utils/realtime';
import type { VehiclePosition } from '../../../utils/vehicles';
import type { TripStripProps } from '../TripStrip';

import { useGTFSMode } from '../../../contexts/GTFSModeContext';
import { loadedCalendar } from '../../../hooks/useInitialData';
import { useLineHabits } from '../../../hooks/useLineHabits';
import { useMapTopOverlay } from '../../../hooks/useMapTopOverlay';
import { useStaticTripResolver } from '../../../hooks/useStaticTripResolver';
import { useSettingsStore } from '../../../stores/settingsStore';
import { exceptionalJourneyEnd } from '../../../utils/journeyDestination';
import { lineHabitsView, usualLateMinutes } from '../../../utils/lineHabits';
import { isNightRoute } from '../../../utils/nightLines';
import { getRouteSuspension, parseFeedDate } from '../../../utils/routeService';
import { MARK_AMBER, routeBadgeColor, routeSoftColor } from '../../../utils/routeStyle';
import { NightMoon } from '../NightMoon';
import { RouteDirectionHeader } from '../RouteDirectionHeader';
import { RouteStopList } from '../RouteStopList';
import { ServiceAlertBanner } from '../ServiceAlertBanner';
import { TripStrip } from '../TripStrip';
import { FocusedVehicleCard } from './FocusedVehicleCard';
import { LineHabitsCard } from './LineHabitsCard';

const DATE_FMT = new Intl.DateTimeFormat('hr-HR', { day: 'numeric', month: 'short' });

interface RouteVehiclePanelProps {
  activeTripId: null | string;
  clickedTripUpdate?: null | ParsedTripUpdate;
  clickedVehicle?: null | VehiclePosition;
  clickedVehiclePos?: null | ParsedVehiclePosition;
  loading?: boolean;
  onClose: () => void;
  onExpand: () => void;
  /** Leave the focused vehicle and go back to the whole line. */
  onShowLine: () => void;
  /** Open the stop view for a stop picked off the line or a vehicle's itinerary. */
  onStopClick: (stopId: string) => void;
  /** Focus a vehicle picked off the line, switching the card to its itinerary. */
  onVehicleClick: (tripId: string) => void;
  orderedStops?: Record<string, string[]>;
  route: Route;
  /** ZET alerts naming this route — shown once a vehicle is focused. */
  routeAlerts?: ParsedServiceAlert[];
  routesById?: Map<string, Route>;
  routeTimetable?: null | RouteTimetable;
  stopsById?: Map<string, Stop>;
  timetableLoading?: boolean;
  /** The planned trip this line is part of; it also sets the direction shown. */
  trip?: null | TripStripProps;
  vehicles: VehiclePosition[];
}

export function RouteVehiclePanel({
  activeTripId,
  clickedTripUpdate,
  clickedVehicle,
  clickedVehiclePos,
  loading = false,
  onClose,
  onExpand,
  onShowLine,
  onStopClick,
  onVehicleClick,
  orderedStops,
  route,
  routeAlerts,
  routesById,
  routeTimetable,
  stopsById,
  timetableLoading = false,
  trip,
  vehicles,
}: RouteVehiclePanelProps) {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();
  // The map aims below this card, so it needs to know how tall it currently is.
  const panelRef = useMapTopOverlay();
  const tripIds = useMemo(() => Object.keys(routeTimetable ?? {}), [routeTimetable]);
  const tripResolver = useStaticTripResolver(tripIds, { dataDir });
  const staticTripId = activeTripId ? tripResolver.resolve(activeTripId) : undefined;
  const exceptionalEnd = exceptionalJourneyEnd(
    staticTripId ? routeTimetable?.[staticTripId] : undefined,
    orderedStops,
    stopsById,
    clickedVehicle?.headsign
  );
  const color = routeBadgeColor(route);
  const leg = trip?.trip.option.legs[trip.legIndex];
  const journeyDirectionKey = leg?.directionKey;
  const journeyFromParentId = leg?.parentStopIds[leg.fromIndex];
  const journeyToParentId = leg?.parentStopIds[leg.toIndex];
  const RouteIcon = route.type === 3 ? Bus : Train;
  const { favouriteRouteIds, toggleFavouriteRoute } = useSettingsStore();
  const isFav = favouriteRouteIds.includes(route.id);
  // Why the line looks dead: it is out of service for a stretch, not just idle.
  const suspension = getRouteSuspension(route, new Date());

  // What the line usually does on a day like today. With the banners while it
  // is usually late right now, below the stops otherwise.
  const lineHabits = useLineHabits(dataDir);
  const [openedAtMs] = useState(Date.now);
  const habitsView = useMemo(
    () => lineHabitsView(lineHabits, loadedCalendar(dataDir), route.id, openedAtMs),
    [lineHabits, dataDir, route.id, openedAtMs]
  );
  const usuallyLateNow = usualLateMinutes(habitsView?.now ?? null) !== null;
  const habitsCard = habitsView && !activeTripId && (
    <LineHabitsCard color={color} softColor={routeSoftColor(route)} view={habitsView} />
  );

  const [compactListDirectionKey, setCompactListDirectionKey] = useState('');

  const directionKeysSorted = useMemo(
    () => (orderedStops ? Object.keys(orderedStops).sort((a, b) => Number(a) - Number(b)) : []),
    [orderedStops]
  );

  useEffect(() => {
    if (directionKeysSorted.length === 0) return;
    setCompactListDirectionKey(() => {
      if (journeyDirectionKey && directionKeysSorted.includes(journeyDirectionKey)) {
        return journeyDirectionKey;
      }
      return directionKeysSorted[0];
    });
  }, [directionKeysSorted, journeyDirectionKey, route.id]);

  /** Vehicles in the active direction; if none match, fall back to all of them. */
  const vehiclesInDirection = useMemo(() => {
    if (vehicles.length === 0) return [];
    if (!orderedStops || directionKeysSorted.length === 0 || !stopsById) return vehicles;
    const directionIndex =
      compactListDirectionKey && directionKeysSorted.includes(compactListDirectionKey)
        ? directionKeysSorted.indexOf(compactListDirectionKey)
        : 0;
    const dirVehicles = vehicles.filter((v) => v.direction === directionIndex);
    return dirVehicles.length > 0 ? dirVehicles : vehicles;
  }, [compactListDirectionKey, directionKeysSorted, orderedStops, vehicles, stopsById]);

  const journeySegment = useMemo(() => {
    if (!journeyFromParentId || !journeyToParentId || !stopsById) return null;
    const ids = orderedStops?.[compactListDirectionKey] ?? [];
    const fromIdx = ids.findIndex((id) => stopsById.get(id)?.parentStation === journeyFromParentId);
    let toIdx = -1;
    for (let i = ids.length - 1; i >= 0; i--) {
      if (stopsById.get(ids[i])?.parentStation === journeyToParentId) {
        toIdx = i;
        break;
      }
    }
    if (fromIdx === -1 || toIdx === -1 || toIdx <= fromIdx) return null;
    return { fromIdx, toIdx };
  }, [journeyFromParentId, journeyToParentId, compactListDirectionKey, orderedStops, stopsById]);

  const showHeadsignInsteadOfRouteName =
    !!activeTripId && !!clickedVehicle?.headsign && clickedVehicle.headsign !== route.longName;

  const activeKey = compactListDirectionKey || directionKeysSorted[0] || '';
  const directionStopIds = orderedStops?.[activeKey] ?? [];
  const hasDirections = !!orderedStops && !!stopsById && directionKeysSorted.length > 0;

  /** Terminus name per direction — drives the compact direction toggle. */
  const directionLabels = useMemo(
    () =>
      directionKeysSorted.map((key) => {
        const ids = orderedStops?.[key] ?? [];
        const endId = ids[ids.length - 1] ?? ids[0] ?? null;
        return {
          key,
          label: (endId ? stopsById?.get(endId)?.name : null) ?? key,
        };
      }),
    [directionKeysSorted, orderedStops, stopsById]
  );
  const activeDirection = directionLabels[directionKeysSorted.indexOf(activeKey)];

  /** Step to the next direction of the line (two on ZET lines, but cycle anyway). */
  const switchDirection = () => {
    if (directionKeysSorted.length < 2) return;
    const idx = directionKeysSorted.indexOf(activeKey);
    setCompactListDirectionKey(directionKeysSorted[(idx + 1) % directionKeysSorted.length]);
  };

  // Anchored exactly like StopInfoBar: a flat `top-16` ignores the status-bar
  // inset, so on Android the card rode up into the search / journey / locate /
  // spider buttons instead of starting below them.
  return (
    <div
      className="fixed top-[calc(4rem+env(safe-area-inset-top))] sm:top-[calc(5rem+env(safe-area-inset-top))] left-2 right-2 sm:left-4 sm:right-auto sm:max-w-md z-[1150] map-card flex flex-col overflow-hidden max-h-[calc(100dvh-5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] sm:max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]"
      ref={panelRef}
      style={{ animation: 'modal-fade-in 0.2s ease-out' }}
    >
      <div className="flex flex-1 min-h-0 flex-col overflow-y-auto overscroll-contain p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <span
              className="badge font-bold text-mode-ink shrink-0 min-w-[2.5rem] justify-center"
              style={{ backgroundColor: color, borderColor: color }}
            >
              {route.shortName}
              {isNightRoute(route) && <NightMoon />}
            </span>
            <h3 className="font-bold text-base leading-tight text-base-content truncate flex items-center gap-1 min-w-0">
              {showHeadsignInsteadOfRouteName ? (
                <>
                  <ArrowRight
                    aria-hidden
                    className="w-4 h-4 shrink-0 text-base-content/60 self-center"
                    strokeWidth={2.5}
                  />
                  <span className="truncate">{clickedVehicle?.headsign}</span>
                </>
              ) : (
                route.longName
              )}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              className="btn btn-ghost btn-circle btn-xs min-h-[32px] min-w-[32px]"
              onClick={() => toggleFavouriteRoute(route.id)}
              title={isFav ? t('search.favouriteRemove') : t('search.favouriteAdd')}
            >
              <Star
                className="w-4 h-4"
                color={isFav ? MARK_AMBER : 'currentColor'}
                fill={isFav ? MARK_AMBER : 'none'}
              />
            </button>
            <button
              className="btn btn-ghost btn-circle btn-xs min-h-[32px] min-w-[32px]"
              onClick={onExpand}
              title={t('common.showRouteDetails')}
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              className="btn btn-ghost btn-circle btn-xs min-h-[32px] min-w-[32px]"
              onClick={onClose}
              title={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {suspension && (
          <div className="flex items-center gap-2.5 px-3 py-2.5 mb-3 rounded-lg border border-warning/30 bg-warning/10">
            <CalendarOff className="w-4 h-4 shrink-0 text-warning" />
            <span className="text-xs font-medium text-base-content/70">
              {t('routeBar.suspendedBanner', {
                date: DATE_FMT.format(parseFeedDate(suspension.until)),
              })}
            </span>
          </div>
        )}

        {/* Alerts sit above the body so they read the same whether you are
            browsing the line or watching one vehicle on it. */}
        {routesById && (
          <ServiceAlertBanner
            alerts={routeAlerts ?? []}
            className="mb-3"
            compact
            routesById={routesById}
          />
        )}

        {usuallyLateNow && habitsCard && <div className="mb-3">{habitsCard}</div>}

        {/* Body */}
        {hasDirections ? (
          <div className="space-y-2">
            {trip && !activeTripId && <TripStrip {...trip} />}

            {activeTripId ? (
              <>
                {exceptionalEnd && (
                  <p className="px-3 py-2 text-xs text-base-content/70">
                    {t('routeBar.endsAt', { name: exceptionalEnd })}
                  </p>
                )}
                {/* Keyed by trip: another vehicle is a new itinerary, not this
                    one advancing, so it mounts fresh instead of sliding over. */}
                <FocusedVehicleCard
                  activeTripId={activeTripId}
                  clickedTripUpdate={clickedTripUpdate}
                  clickedVehicle={clickedVehicle}
                  clickedVehiclePos={clickedVehiclePos}
                  color={color}
                  key={activeTripId}
                  onStopClick={onStopClick}
                  routeTimetable={routeTimetable}
                  stopsById={stopsById}
                  timetableLoading={timetableLoading}
                  trip={trip}
                />
                <button
                  className="-mb-1 flex items-center gap-1 py-1 text-xs text-base-content/50 transition-colors hover:text-base-content/80"
                  onClick={onShowLine}
                  type="button"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  {t('routeBar.backToRouteOverview')}
                </button>
              </>
            ) : (
              <>
                {vehiclesInDirection.length === 0 && (
                  <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-warning/30 bg-warning/10">
                    <RouteIcon className="w-4 h-4 shrink-0 text-warning" />
                    <span className="text-xs font-medium text-base-content/70">
                      {t('routeBar.noActiveVehiclesBanner')}
                    </span>
                  </div>
                )}

                {/* Direction header — the journey context pins the direction */}
                {!journeySegment && activeDirection && (
                  <RouteDirectionHeader
                    caption={t('routeBar.directionTowards')}
                    color={color}
                    label={activeDirection.label}
                    onSwitch={directionLabels.length > 1 ? switchDirection : undefined}
                  />
                )}

                {/* The line of stops — same diagram as the expanded route view */}
                {/* Capped well under the panel's own height so the banners, the
                    direction header and the departures below stay reachable
                    without the panel itself having to scroll. */}
                <div className="max-h-[32svh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-lg border border-base-300">
                  <RouteStopList
                    color={color}
                    journeySegment={journeySegment}
                    onStopClick={onStopClick}
                    onVehicleClick={onVehicleClick}
                    orderedStopIds={directionStopIds}
                    routeType={route.type}
                    stopsById={stopsById}
                    vehicles={vehiclesInDirection}
                  />
                </div>

                {vehiclesInDirection.length > 0 && (
                  <p className="text-[10px] text-base-content/35 text-center">
                    {t('routeBar.tapVehiclesHint')}
                  </p>
                )}

                {!usuallyLateNow && habitsCard}
              </>
            )}
          </div>
        ) : loading ? (
          <div className="space-y-2">
            <div className="skeleton h-3 w-3/4 rounded" />
            <div className="skeleton h-3 w-1/2 rounded" />
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-base-content/60">
            <RouteIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{t('routeBar.noActiveVehicles')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
