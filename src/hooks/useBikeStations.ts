import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { Stop } from '../utils/gtfs';
import type { NearbyBikes } from '../utils/nearbyBikes';

import { queryKeys } from '../api/queryKeys';
import { useGTFSMode } from '../contexts/GTFSModeContext';
import { useSettingsStore } from '../stores/settingsStore';
import {
  BIKES_AT_STOP_METERS,
  BIKES_NEAR_STOP_METERS,
  isBikeStationInService,
  nearestBikes,
} from '../utils/nearbyBikes';
import {
  type BajsStation,
  fetchNextbikeFromNetwork,
  NEXTBIKE_CACHE_TTL_MS,
} from './useNextbikeData';

const NO_STATIONS: BajsStation[] = [];

const inService = (stations: BajsStation[]) => stations.filter(isBikeStationInService);

/**
 * Bikes to rent at each of the given stops, for the stops that have any.
 * Pass a stable `stopsById`; the ids may be a fresh array every render.
 */
export function useBikesAtStops(
  stopIds: string[],
  stopsById: Map<string, Stop> | undefined
): Map<string, number> {
  const { stations } = useBikeStations(true);
  const idKey = stopIds.join('|');

  return useMemo(() => {
    const bikes = new Map<string, number>();
    if (stations.length === 0 || !stopsById) return bikes;
    for (const id of idKey.split('|')) {
      const stop = stopsById.get(id);
      if (!stop) continue;
      const [nearest] = nearestBikes(stations, stop, {
        limit: 1,
        radiusMeters: BIKES_AT_STOP_METERS,
      });
      if (nearest) bikes.set(id, nearest.station.bikes_available_to_rent);
    }
    return bikes;
  }, [idKey, stations, stopsById]);
}

/** Whether Bajs belongs on this screen at all: transit mode, and not switched off. */
export function useBikesEnabled(): boolean {
  const isTransit = useGTFSMode().id === 'transit';
  return useSettingsStore((s) => s.showBikesOnTransitMap) && isTransit;
}

/** The closest stations with bikes around a stop. */
export function useBikesNearStop(stop: Stop, limit: number, enabled = true): NearbyBikes[] {
  const { stations } = useBikeStations(enabled);
  return useMemo(
    () => nearestBikes(stations, stop, { limit, radiusMeters: BIKES_NEAR_STOP_METERS }),
    [limit, stations, stop]
  );
}

/**
 * Bajs stations on the transit map. Polls only while something that shows them
 * is on screen (`enabled`); everything that does shares one request.
 */
export function useBikeStations(enabled: boolean): {
  loading: boolean;
  stations: BajsStation[];
} {
  const wanted = useBikesEnabled();
  const { data, isPending } = useQuery({
    enabled: enabled && wanted,
    queryFn: fetchNextbikeFromNetwork,
    queryKey: queryKeys.nextbike.all,
    refetchInterval: NEXTBIKE_CACHE_TTL_MS,
    select: inService,
    staleTime: NEXTBIKE_CACHE_TTL_MS,
  });
  return { loading: wanted && isPending, stations: wanted ? (data ?? NO_STATIONS) : NO_STATIONS };
}
