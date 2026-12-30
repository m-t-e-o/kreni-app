/**
 * Main Leaflet map component
 */

import { memo } from 'react';

import type { CongestionPoint } from '../../hooks/useCongestionData';
import type { BajsStation } from '../../hooks/useNextbikeData';
import type { RoadClosure } from '../../hooks/useRoadClosures';
import type { Route, RouteTimetable, Stop } from '../../utils/gtfs';
import type { AllVehiclePosition, VehiclePosition } from '../../utils/vehicles';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { routeBadgeColor } from '../../utils/routeStyle';
import { AllVehicleMarkers } from './AllVehicleMarkers';
import { BaseMap } from './BaseMap';
import { BikeStationLayer } from './BikeStationLayer';
import { CongestionHeatmap } from './CongestionHeatmap';
import { DevLocationPicker } from './DevLocationPicker';
import { RoadClosures } from './modes/driving/RoadClosures';
import { OffScreenStopIndicator } from './OffScreenStopIndicator';
import { ParentStationZoomController } from './ParentStationZoomController';
import { RouteShape } from './RouteShape';
import { RouteZoomController } from './RouteZoomController';
import { SpiderfierProvider } from './SpiderfierContext';
import { SpiderfierManager } from './SpiderfierManager';
import { TrackedRouteAhead } from './TrackedRouteAhead';
import { VehicleDotLayer } from './VehicleDotLayer';
import { VehicleFollower } from './VehicleFollower';
import { VehicleMarkers } from './VehicleMarkers';
import { ZoomBasedStops } from './ZoomBasedStops';

/** Stable empty fallback so the memo isn't defeated before closures load. */
const EMPTY_CLOSURES: RoadClosure[] = [];

/** Stable empty fallback for the alert-stop set. */
const EMPTY_ALERT_STOP_IDS: Set<string> = new Set();

interface MapViewProps {
  /** Stop ids (platform + parent) with an active ZET service alert — badged on the map. */
  alertStopIds?: Set<string>;
  allVehicles?: AllVehiclePosition[];
  autoZoomToRoute?: boolean;
  /** Live congestion data points to render */
  congestionPoints?: CongestionPoint[];
  /** Trip of the followed vehicle; with `followedVehiclePos`, enables the follow camera. */
  followedTripId?: null | string;
  /** GPS position of the currently followed vehicle (enables auto-pan) */
  followedVehiclePos?: null | { lat: number; lon: number };
  highlightStopIds?: string[];
  /** Shape of the direction being shown; the selected route's other lines are drawn softer. */
  mainShapeId?: string;
  /** A Bajs station tapped on the map. */
  onBikeStationClick?: (station: BajsStation) => void;
  onFlyToStop?: () => void;
  /** Called when user drags the map while following — parent should clear follow state */
  onFollowDisengage?: () => void;
  onStopClick: (stopId: string) => void;
  onVehicleClick?: (routeId: string, routeType: number, tripId: string) => void;
  /** Called when a vehicle in the selected-route view is clicked (selects the trip for follow mode) */
  onVehicleSelect?: (tripId: string) => void;
  onZoomComplete: () => void;
  parentChildCounts: Map<string, number>;
  parentStations: Stop[];
  parentStationZoomTarget: null | { lat: number; lon: number; zoom?: number };
  platformStops: Stop[];
  /** Road-closure overlay (transit view). Omitted/undefined when not applicable. */
  roadClosures?: RoadClosure[];
  routesById: Map<string, Route>;
  routeShapes: Record<string, [number, number][]>;
  routeShortName?: string;
  routeStops: string[];
  /** Per-trip stop sequences of the selected route. */
  routeTimetable?: null | RouteTimetable;
  routeType: null | number;
  /** Uid of the open Bajs station. */
  selectedBikeUid?: null | number;
  selectedRouteId: null | string;
  /** Stop object for off-screen directional indicator */
  selectedStop?: null | Stop;
  selectedStopId: null | string;
  serviceId: null | string;
  /** Whether to show the congestion heatmap overlay */
  showCongestionHeatmap?: boolean;
  stopsById?: Map<string, Stop>;
  /** Whether the tracked vehicle runs along `mainShapeId`. */
  trackedOnMainShape?: boolean;
  /** Trip the route panel is showing, followed by the camera or not: its way ahead is lit. */
  trackedTripId?: null | string;
  userLocation?: null | { lat: number; lon: number };
  vehicles: VehiclePosition[];
  zoomTrigger?: number;
}

function MapViewImpl({
  alertStopIds = EMPTY_ALERT_STOP_IDS,
  allVehicles = [],
  autoZoomToRoute = false,
  congestionPoints = [],
  followedTripId,
  followedVehiclePos,
  highlightStopIds,
  mainShapeId,
  onBikeStationClick,
  onFlyToStop,
  onFollowDisengage,
  onStopClick,
  onVehicleClick,
  onVehicleSelect,
  onZoomComplete,
  parentChildCounts,
  parentStations,
  // serviceId is declared in the interface for future use
  // but is not consumed by the map component directly
  parentStationZoomTarget,
  platformStops,
  roadClosures,
  routesById,
  routeShapes,
  routeShortName,
  routeStops,
  routeTimetable,
  routeType,
  selectedBikeUid = null,
  selectedRouteId,
  selectedStop,
  selectedStopId,
  showCongestionHeatmap = false,
  stopsById,
  trackedOnMainShape,
  trackedTripId,
  userLocation,
  vehicles,
  zoomTrigger,
}: MapViewProps) {
  const { initialZoom, minZoom } = useGTFSMode();

  return (
    <SpiderfierProvider>
      <BaseMap
        userLocation={userLocation}
        {...(initialZoom !== undefined ? { zoom: initialZoom } : {})}
        {...(minZoom !== undefined ? { minZoom } : {})}
      >
        <SpiderfierManager />
        {import.meta.env.DEV && <DevLocationPicker />}

        <ParentStationZoomController
          onZoomComplete={onZoomComplete}
          zoomTarget={parentStationZoomTarget}
        />

        {autoZoomToRoute && (
          <RouteZoomController
            platformStops={platformStops}
            routeStops={routeStops}
            selectedRouteId={selectedRouteId}
            zoomTrigger={zoomTrigger}
          />
        )}

        {selectedStop && onFlyToStop && (
          <OffScreenStopIndicator onFlyTo={onFlyToStop} stop={selectedStop} />
        )}

        <BikeStationLayer
          browsable={!selectedRouteId}
          onBikeStationClick={onBikeStationClick}
          selectedUid={selectedBikeUid}
        />

        <ZoomBasedStops
          alertStopIds={alertStopIds}
          highlightColor={
            selectedRouteId && routeType !== null
              ? routeBadgeColor({ shortName: routeShortName ?? '', type: routeType })
              : undefined
          }
          highlightStopIds={highlightStopIds ?? (selectedRouteId ? routeStops : [])}
          onStopClick={onStopClick}
          parentChildCounts={parentChildCounts}
          parentStations={parentStations}
          platformStops={platformStops}
          routesById={routesById}
          selectedStopId={selectedStopId}
        />

        <AllVehicleMarkers
          onVehicleClick={onVehicleClick}
          vehicles={selectedRouteId ? [] : allVehicles}
        />

        {/* Takes over below the zoom where AllVehicleMarkers fades out. Same
            gating on selectedRouteId so the two never disagree. */}
        <VehicleDotLayer
          onVehicleClick={onVehicleClick}
          vehicles={selectedRouteId ? [] : allVehicles}
        />

        <CongestionHeatmap points={congestionPoints} show={showCongestionHeatmap} />

        <RoadClosures
          closures={roadClosures ?? EMPTY_CLOSURES}
          show={(roadClosures?.length ?? 0) > 0}
        />

        {selectedRouteId && (
          <>
            <RouteShape
              mainShapeId={mainShapeId}
              routeShortName={routeShortName}
              routeType={routeType}
              shapes={routeShapes}
              tracked={trackedOnMainShape}
            />
            <VehicleMarkers
              onVehicleSelect={onVehicleSelect}
              routeShortName={routeShortName}
              routeType={routeType}
              trackedTripId={trackedTripId}
              vehicles={vehicles}
            />
            {/* After the markers: it reads the move they have just started. */}
            {trackedTripId && stopsById && (
              <TrackedRouteAhead
                key={trackedTripId}
                routeId={selectedRouteId}
                routeShortName={routeShortName}
                routeTimetable={routeTimetable ?? null}
                routeType={routeType}
                stopsById={stopsById}
                tripId={trackedTripId}
              />
            )}
          </>
        )}

        {followedTripId && followedVehiclePos && onFollowDisengage && (
          <VehicleFollower
            onDisengage={onFollowDisengage}
            position={followedVehiclePos}
            tripId={followedTripId}
          />
        )}
      </BaseMap>
    </SpiderfierProvider>
  );
}

// Memoized: with the map fed stable prop identities (static GTFS data + stable
// handlers), this now re-renders only when live data actually changes (~1×/poll)
// instead of on every GTFSMode render.
export const MapView = memo(MapViewImpl);
