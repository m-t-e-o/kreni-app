/**
 * Shows which way the tracked vehicle is going: lights drift along the part of
 * its route still ahead, for as long as it is under way.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useMap } from 'react-leaflet';

import type { RouteTimetable, Stop } from '../../utils/gtfs';

import { useGTFSMode } from '../../contexts/GTFSModeContext';
import { useRouteData } from '../../hooks/useRouteData';
import { useStaticTripResolver } from '../../hooks/useStaticTripResolver';
import { useVehicleStopPreview } from '../../hooks/useVehicleStopPreview';
import { useVehicleUnderWay } from '../../hooks/useVehicleUnderWay';
import { useRealtimeStore } from '../../stores/realtimeStore';
import { buildTripPath } from '../../utils/routeAhead';
import { routeBadgeColor } from '../../utils/routeStyle';
import { getRouteVehicleStopPreview } from '../../utils/vehicles';
import { createRouteAheadLine } from './routeAheadLine';
import { RouteLine } from './RouteLine';

interface TrackedRouteAheadProps {
  routeId: string;
  routeShortName?: string;
  routeTimetable: null | RouteTimetable;
  routeType: null | number;
  stopsById: Map<string, Stop>;
  tripId: string;
}

/** Give it a `key` of the trip: another vehicle is a new line, not this one moving. */
export function TrackedRouteAhead({
  routeId,
  routeShortName = '',
  routeTimetable,
  routeType,
  stopsById,
  tripId,
}: TrackedRouteAheadProps) {
  const map = useMap();
  const { dataDir } = useGTFSMode();
  const { activeTripsData, shapes, tripShapes } = useRouteData(routeId, { dataDir });
  const vehiclePos = useRealtimeStore((s) => s.vehiclePositions.get(tripId) ?? null);
  const tripUpdate = useRealtimeStore((s) => s.tripUpdates.get(tripId) ?? null);

  const preview = useVehicleStopPreview({
    activeTripId: tripId,
    clickedTripUpdate: tripUpdate,
    clickedVehiclePos: vehiclePos,
    routeTimetable,
    stopsById,
  });
  const underWay = useVehicleUnderWay(preview) && !!vehiclePos;
  const finishing = preview?.terminus?.phase === 'finalApproach';

  const timetableTripIds = useMemo(() => Object.keys(routeTimetable ?? {}), [routeTimetable]);
  const resolver = useStaticTripResolver(timetableTripIds, { dataDir });
  const staticTripId = resolver.resolve(tripId);
  const tripStops = staticTripId === undefined ? undefined : routeTimetable?.[staticTripId];

  const shapeId = useMemo(
    () => activeTripsData?.trips.find((trip) => trip.id === staticTripId)?.shapeId,
    [activeTripsData, staticTripId]
  );
  const shape = shapeId === undefined ? undefined : tripShapes[shapeId];
  const path = useMemo(() => {
    const stops = (tripStops ?? []).map(([stopId]) => stopsById.get(stopId));
    // Indexes into the trip's stops have to stay indexes into the path's.
    return stops.every((stop) => stop !== undefined) ? buildTripPath(shape, stops) : null;
  }, [shape, stopsById, tripStops]);

  const nextStopIndex = useMemo(() => {
    if (!vehiclePos || !tripStops) return -1;
    if (finishing) return tripStops.length - 1;
    return getRouteVehicleStopPreview({
      resolver,
      routeTimetable,
      stopsById,
      tripId,
      tripUpdate,
      vehicleLat: vehiclePos.latitude,
      vehicleLon: vehiclePos.longitude,
      vehiclePos,
    }).primaryIdx;
  }, [finishing, resolver, routeTimetable, stopsById, tripId, tripStops, tripUpdate, vehiclePos]);

  const lineRef = useRef<null | ReturnType<typeof createRouteAheadLine>>(null);
  useEffect(() => {
    const line = createRouteAheadLine(map, tripId);
    lineRef.current = line;
    return () => {
      line.remove();
      lineRef.current = null;
    };
  }, [map, tripId]);
  useEffect(() => {
    lineRef.current?.update({ nextStopIndex, path, underWay });
  }, [map, nextStopIndex, path, tripId, underWay]);

  // The map draws each direction's usual shape. A trip that runs differently
  // (to the depot, a short turn) needs its own, or the lights drift over streets.
  if (!shape || shapeId === undefined || shapeId in shapes) return null;
  return (
    <RouteLine
      color={routeBadgeColor({ shortName: routeShortName, type: routeType })}
      positions={shape}
      tracked
    />
  );
}
