import { useCallback, useState } from 'react';

import type { GTFSModeConfig } from '../config/modes';
import type { Stop } from '../utils/gtfs';

interface MapPanTarget {
  lat: number;
  lon: number;
  zoom?: number;
}

interface UseMapPanTargetDeps {
  addRecentStop: (stopId: string) => void;
  closeLegendAndDetails: () => void;
  config: GTFSModeConfig;
  selectStop: (stopId: string) => void;
  setNearbyOpen: (open: boolean) => void;
  stops: Stop[];
  stopsById: Map<string, Stop>;
}

/**
 * Manages the map fly-to target and all stop-click routing logic. When the user
 * selects a stop (from map, search, nearby, etc.), sets the target MapView flies
 * to. Where the stop lands on screen — clear of the bar that opens over the top
 * of the map — is the camera's job (`Map/mapCamera.ts`), not decided here.
 */
export function useMapPanTarget(deps: UseMapPanTargetDeps) {
  const {
    addRecentStop,
    closeLegendAndDetails,
    config,
    selectStop,
    setNearbyOpen,
    stops,
    stopsById,
  } = deps;

  const [parentStationZoomTarget, setParentStationZoomTarget] = useState<MapPanTarget | null>(null);

  const handleZoomComplete = useCallback(() => setParentStationZoomTarget(null), []);

  const handleStopClickFromMap = useCallback(
    (stopId: string) => {
      closeLegendAndDetails();
      setNearbyOpen(false);
      const stop = stopsById.get(stopId);
      if (stop && stop.locationType === 1) {
        setParentStationZoomTarget({
          lat: stop.lat,
          lon: stop.lon,
          zoom: config.stopZoom,
        });
        const childPlatform = stops.find((s) => s.parentStation === stopId && s.locationType === 0);
        selectStop(childPlatform ? childPlatform.id : stopId);
      } else {
        selectStop(stopId);
        addRecentStop(stopId);
      }
    },
    [
      stops,
      stopsById,
      config.stopZoom,
      selectStop,
      addRecentStop,
      closeLegendAndDetails,
      setNearbyOpen,
    ]
  );

  const handleSelectStop = useCallback(
    (stopId: string) => {
      setNearbyOpen(false);
      closeLegendAndDetails();
      const stop = stopsById.get(stopId);
      selectStop(stopId);
      addRecentStop(stopId);
      if (stop) {
        setParentStationZoomTarget({
          lat: stop.lat,
          lon: stop.lon,
          zoom: config.stopZoom,
        });
      }
    },
    [selectStop, stopsById, addRecentStop, config.stopZoom, closeLegendAndDetails, setNearbyOpen]
  );

  /**
   * Same as handleSelectStop, for a stop picked from the nearby-stops list. The
   * list stays open underneath the stop, so closing the stop returns to it.
   */
  const handleSelectStopFromNearby = useCallback(
    (stopId: string) => {
      closeLegendAndDetails();
      const stop = stopsById.get(stopId);
      selectStop(stopId);
      addRecentStop(stopId);
      if (stop) {
        setParentStationZoomTarget({ lat: stop.lat, lon: stop.lon, zoom: config.stopZoom });
      }
    },
    [selectStop, stopsById, addRecentStop, config.stopZoom, closeLegendAndDetails]
  );

  return {
    handleSelectStop,
    handleSelectStopFromNearby,
    handleStopClickFromMap,
    handleZoomComplete,
    parentStationZoomTarget,
    setParentStationZoomTarget,
  };
}
