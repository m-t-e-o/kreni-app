import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { RouteTimetable, Stop } from '../utils/gtfs';
import type { RideVehicle } from '../utils/openTrip';
import type { ParsedTripUpdate, ParsedVehiclePosition } from '../utils/realtime';
import type { VehiclePosition } from '../utils/vehicles';

import { useGTFSMode } from '../contexts/GTFSModeContext';
import { useRealtimeStore } from '../stores/realtimeStore';
import { formatDelay, formatMinutes, haversineMeters } from '../utils/format';
import { VehicleStopStatus } from '../utils/realtime';
import { computeVehicleStopProgress, getRouteVehicleStopPreview } from '../utils/vehicles';
import { vehicleServiceState, type VehicleServiceState } from '../utils/vehicleServiceState';
import { type TerminusPhase, vehicleTerminusPhase } from '../utils/vehicleTerminus';
import { useStaticTripResolver } from './useStaticTripResolver';

export interface VehicleStopPreview {
  /** The vehicle is standing at the primary stop rather than heading for it. */
  atStop: boolean;
  delayInfo: null | { positive: boolean; text: string };
  distanceMeters: null | number;
  /** GTFS id of the primary stop; null when it is not a stop the app can open. */
  primaryStopId: null | string;
  /**
   * Identity of the primary stop within this trip. Stable while the vehicle
   * heads for the same stop, so the timeline can tell "the same stop, updated"
   * from "the itinerary moved on" and animate the latter.
   */
  primaryStopKey: null | string;
  primaryStopTime: null | string;
  /** The whole trip and the vehicle's place on it; null without a timetable match. */
  ride: null | RideVehicle;
  /**
   * How far the vehicle is along the stretch from the previous stop to the
   * primary one, 0–1. Null when that stretch is unknown (first stop, no
   * timetable match).
   */
  segmentProgress: null | number;
  serviceState?: VehicleServiceState;
  stopDetail: string;
  stopLabel: string;
  /**
   * Set when the vehicle is at, leaving or reaching an end of its trip — see
   * `vehicleTerminusPhase`. Null on the open line and whenever the position
   * cannot be vouched for.
   */
  terminus: null | VehicleTerminus;
  upcomingStops: UpcomingStop[];
}

export interface VehicleTerminus {
  /** Waiting phases: seconds to the scheduled departure, negative once overdue. */
  departsInSeconds: null | number;
  phase: TerminusPhase;
  /** GTFS id of the stop `stopName` names. */
  stopId: string;
  /** The end this is about: the trip's first stop while starting, its last while finishing. */
  stopName: string;
}

/** Closer than this to the primary stop counts as standing at it (GPS jitter included). */
const AT_STOP_METERS = 20;

interface UpcomingStop {
  /** The trip ends at this stop. */
  final: boolean;
  /** Identity within the trip — see `primaryStopKey`. */
  key: string;
  name: string;
  /** GTFS id; null when it is not a stop the app can open. */
  stopId: null | string;
  time: string;
}

interface UseVehicleStopPreviewArgs {
  /** tripId of the focused vehicle; hook returns null when absent. */
  activeTripId: null | string;
  clickedTripUpdate?: null | ParsedTripUpdate;
  clickedVehicle?: null | VehiclePosition;
  clickedVehiclePos?: null | ParsedVehiclePosition;
  routeTimetable?: null | RouteTimetable;
  stopsById?: Map<string, Stop>;
  /** How many upcoming stops to resolve for the timeline. */
  upcomingCount?: number;
}

/**
 * Resolves the display-ready stop preview (next stop, delay pill, distance and
 * upcoming stops) for a focused vehicle. Wraps `getRouteVehicleStopPreview` and
 * keeps the panels presentational. Returns null when no vehicle is focused.
 */
export function useVehicleStopPreview({
  activeTripId,
  clickedTripUpdate,
  clickedVehicle,
  clickedVehiclePos,
  routeTimetable,
  stopsById,
  upcomingCount = 4,
}: UseVehicleStopPreviewArgs): null | VehicleStopPreview {
  const { t } = useTranslation();
  const { dataDir } = useGTFSMode();
  const lastFeedUpdate = useRealtimeStore((s) => s.lastUpdate);
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // `routeTimetable` is keyed by static trip IDs; `activeTripId` is a realtime
  // one. Without this the itinerary is empty on every focused vehicle.
  const timetableTripIds = useMemo(() => Object.keys(routeTimetable ?? {}), [routeTimetable]);
  const resolver = useStaticTripResolver(timetableTripIds, { dataDir });

  // A terminal is every platform of one station; see `vehicleTerminusPhase`.
  const platformsByStation = useMemo(() => {
    const byStation = new Map<string, Stop[]>();
    for (const stop of stopsById?.values() ?? []) {
      if (!stop.parentStation) continue;
      const platforms = byStation.get(stop.parentStation);
      if (platforms) platforms.push(stop);
      else byStation.set(stop.parentStation, [stop]);
    }
    return byStation;
  }, [stopsById]);

  return useMemo(() => {
    if (!activeTripId || !stopsById) return null;

    const previewLat = clickedVehiclePos?.latitude ?? clickedVehicle?.lat ?? 0;
    const previewLon = clickedVehiclePos?.longitude ?? clickedVehicle?.lon ?? 0;

    const preview = getRouteVehicleStopPreview({
      resolver,
      routeTimetable: routeTimetable ?? undefined,
      stopsById,
      tripId: activeTripId,
      tripUpdate: clickedTripUpdate ?? undefined,
      vehicleLat: previewLat,
      vehicleLon: previewLon,
      vehiclePos: clickedVehiclePos ?? undefined,
    });

    const delaySeconds = clickedTripUpdate?.delay ?? clickedVehicle?.delay ?? null;
    const stopLabel = preview.labelKind != null ? t(`routeBar.${preview.labelKind}`) : '';
    let stopDetail = preview.stopDetail ?? '';

    const first = preview.tripStops?.[0];
    const origin = first ? stopsById.get(first[0]) : undefined;
    const coords = (preview.tripStops ?? [])
      .map(([id]) => stopsById.get(id))
      .filter((s): s is Stop => !!s);
    const midnight = new Date(nowMs);
    midnight.setHours(0, 0, 0, 0);
    // The *end* anchors the service day: an overnight run can start at 23:00
    // yesterday and reach this stop after 24:00 today.
    const lastMinutes = preview.tripStops?.[preview.tripStops.length - 1]?.[2];
    if (lastMinutes !== undefined && lastMinutes >= 1440) {
      const todayEnd = midnight.getTime() + lastMinutes * 60_000;
      if (Math.abs(todayEnd - 86_400_000 - nowMs) < Math.abs(todayEnd - nowMs)) {
        midnight.setDate(midnight.getDate() - 1);
      }
    }
    const startMs = first ? midnight.getTime() + first[2] * 60_000 : undefined;
    const tripProgress =
      coords.length > 1 ? computeVehicleStopProgress(previewLat, previewLon, coords) : undefined;
    let serviceState = clickedVehiclePos
      ? vehicleServiceState({
          feedAgeSeconds: lastFeedUpdate == null ? undefined : (nowMs - lastFeedUpdate) / 1000,
          originDistance: origin
            ? haversineMeters(previewLat, previewLon, origin.lat, origin.lon)
            : undefined,
          originProgress: tripProgress,
          speed: clickedVehiclePos.speed,
          startInSeconds: startMs === undefined ? undefined : (startMs - nowMs) / 1000,
          stationarySeconds: clickedVehiclePos.stationarySeconds,
        })
      : undefined;

    // ── Ends of the trip ────────────────────────────────────────────────────
    const tripStopCount = preview.tripStops?.length ?? 0;
    let terminusPhase: null | TerminusPhase = null;
    if (
      clickedVehiclePos &&
      tripProgress !== undefined &&
      startMs !== undefined &&
      lastMinutes !== undefined &&
      coords.length === tripStopCount &&
      serviceState !== 'stale' &&
      serviceState !== 'pending'
    ) {
      const phase = vehicleTerminusPhase({
        endInSeconds: (midnight.getTime() + lastMinutes * 60_000 - nowMs) / 1000,
        lat: previewLat,
        lon: previewLon,
        platformsOf: (stop) =>
          (stop.parentStation ? platformsByStation.get(stop.parentStation) : undefined) ?? [stop],
        progress: tripProgress,
        startInSeconds: (startMs - nowMs) / 1000,
        stationarySeconds: clickedVehiclePos.stationarySeconds,
        stops: coords,
      });
      if (phase === 'departed' || phase === 'finalApproach') {
        // On the move: only worth saying while the position itself is trusted.
        if (serviceState === 'approaching') terminusPhase = phase;
      } else if (phase) {
        // Standing at an end of the line is what a vehicle is meant to do there,
        // so an unchanged position is no longer a warning sign.
        terminusPhase = phase;
        if (serviceState === 'stationary') serviceState = 'approaching';
      }
    }
    const waitingToDepart = terminusPhase === 'boarding' || terminusPhase === 'layover';
    const tripOver = terminusPhase === 'arrived' || terminusPhase === 'ended';

    // ── Primary stop time + upcoming stops ──────────────────────────────────
    // The stop `stopDetail` names, in the order the preview resolves it.
    let primaryStopId =
      (preview.gpsNextStop ?? preview.currentStop ?? preview.derivedNextStop)?.id ?? null;
    let primaryStopKey: null | string = null;
    let primaryStopTime: null | string = null;
    let segmentProgress: null | number = null;
    let standingAtPrimary = false;
    let stopIndex: null | number = null;
    let upcomingStops: UpcomingStop[] = [];

    if (preview.tripStops && preview.primaryIdx !== -1) {
      const { tripStops } = preview;
      // GPS projection puts a vehicle waiting beside its first stop anywhere on
      // the first stretch, and one past its last stop nowhere in particular.
      const primaryIdx = waitingToDepart
        ? 0
        : tripOver || terminusPhase === 'finalApproach'
          ? tripStops.length - 1
          : preview.primaryIdx;
      stopIndex = primaryIdx;
      const primaryStop = stopsById.get(tripStops[primaryIdx][0]);
      if (primaryStop) {
        primaryStopId = primaryStop.id;
        stopDetail = primaryStop.name;
      }
      // Keyed by position in the trip, not stop id alone: a loop line calls at
      // the same stop twice.
      primaryStopKey = `${primaryIdx}:${tripStops[primaryIdx][0]}`;
      primaryStopTime = formatMinutes(tripStops[primaryIdx][2], delaySeconds ?? 0);
      upcomingStops = tripStops
        .slice(primaryIdx + 1, primaryIdx + 1 + upcomingCount)
        .map(([stopId, , timeMinutes], offset) => ({
          final: primaryIdx + 1 + offset === tripStops.length - 1,
          key: `${primaryIdx + 1 + offset}:${stopId}`,
          name: stopsById.get(stopId)?.name ?? stopId,
          stopId: stopsById.get(stopId)?.id ?? null,
          time: formatMinutes(timeMinutes, delaySeconds ?? 0),
        }))
        .filter((s) => s.name);

      const previousStop = primaryIdx > 0 ? stopsById.get(tripStops[primaryIdx - 1][0]) : undefined;
      if (previousStop && primaryStop && clickedVehiclePos && !tripOver) {
        const stretch = haversineMeters(
          previousStop.lat,
          previousStop.lon,
          primaryStop.lat,
          primaryStop.lon
        );
        const remaining = haversineMeters(previewLat, previewLon, primaryStop.lat, primaryStop.lon);
        if (stretch > 1) segmentProgress = Math.min(1, Math.max(0, 1 - remaining / stretch));
        standingAtPrimary = remaining < AT_STOP_METERS;
      }
    } else if (clickedTripUpdate?.stopTimeUpdates && clickedTripUpdate.stopTimeUpdates.length > 0) {
      const updates = clickedTripUpdate.stopTimeUpdates;
      const currentStopId = preview.currentStopId || preview.derivedNextStopId;
      let startIndex = 0;
      if (currentStopId) {
        const idx = updates.findIndex((u) => u.stopId === currentStopId);
        if (idx !== -1) startIndex = idx;
      }

      const formatPosix = (posix?: number) => {
        if (!posix) return '—';
        const d = new Date(posix * 1000);
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      };

      const primaryUpdate = updates[startIndex];
      primaryStopKey = primaryUpdate ? `rt:${primaryUpdate.stopId}` : null;
      const primaryTime = primaryUpdate
        ? formatPosix(primaryUpdate.arrivalTime || primaryUpdate.departureTime)
        : null;
      primaryStopTime = primaryTime === '—' ? null : primaryTime;

      upcomingStops = updates
        .slice(startIndex + 1, startIndex + 1 + upcomingCount)
        .map((u) => ({
          final: false,
          key: `rt:${u.stopId}`,
          name: stopsById.get(u.stopId)?.name ?? u.stopId,
          stopId: stopsById.get(u.stopId)?.id ?? null,
          time: formatPosix(u.arrivalTime || u.departureTime),
        }))
        .filter((s) => s.name);
    }

    const delayInfo =
      delaySeconds !== null &&
      (!serviceState || serviceState === 'approaching') &&
      !waitingToDepart &&
      !tripOver
        ? formatDelay(delaySeconds, t)
        : null;

    // ── Distance to the next stop ───────────────────────────────────────────
    const distanceTargetStop: null | Stop = (() => {
      const { currentStop, currentStopId, derivedNextStop, gpsNextStop, stopStatus, tripStops } =
        preview;
      if (gpsNextStop) return gpsNextStop;
      if (stopStatus === VehicleStopStatus.STOPPED_AT && upcomingStops.length > 0) {
        if (tripStops && currentStopId) {
          const idx = tripStops.findIndex(([id]) => id === currentStopId);
          if (idx !== -1 && idx + 1 < tripStops.length) {
            return stopsById.get(tripStops[idx + 1][0]) ?? null;
          }
        }
      }
      return currentStop ?? derivedNextStop;
    })();

    const distanceMeters =
      distanceTargetStop && previewLat && previewLon && !waitingToDepart && !tripOver
        ? Math.round(
            haversineMeters(previewLat, previewLon, distanceTargetStop.lat, distanceTargetStop.lon)
          )
        : null;

    const terminusStop =
      terminusPhase && preview.tripStops
        ? stopsById.get(
            preview.tripStops[
              waitingToDepart || terminusPhase === 'departed' ? 0 : preview.tripStops.length - 1
            ][0]
          )
        : undefined;
    const terminus: null | VehicleTerminus =
      terminusPhase && terminusStop
        ? {
            departsInSeconds:
              waitingToDepart && startMs !== undefined
                ? Math.round((startMs - nowMs) / 1000)
                : null,
            phase: terminusPhase,
            stopId: terminusStop.id,
            stopName: terminusStop.name,
          }
        : null;

    const atStop = preview.labelKind === 'atStop' || standingAtPrimary;
    // Before its own departure a vehicle may still be finishing another trip,
    // and an old position says nothing about now.
    const placeKnown =
      !!clickedVehiclePos && serviceState !== 'pending' && serviceState !== 'stale';

    return {
      atStop,
      delayInfo,
      distanceMeters,
      primaryStopId,
      primaryStopKey,
      primaryStopTime,
      ride: preview.tripStops && {
        position:
          placeKnown && stopIndex !== null
            ? {
                atStop: atStop || terminusPhase === 'boarding' || terminusPhase === 'arrived',
                stopIndex,
              }
            : null,
        tripStops: preview.tripStops,
      },
      segmentProgress,
      serviceState,
      stopDetail,
      stopLabel,
      terminus,
      upcomingStops,
    };
  }, [
    activeTripId,
    nowMs,
    lastFeedUpdate,
    clickedTripUpdate,
    clickedVehicle,
    clickedVehiclePos,
    platformsByStation,
    resolver,
    routeTimetable,
    stopsById,
    upcomingCount,
    t,
  ]);
}
