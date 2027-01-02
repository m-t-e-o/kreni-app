import { useEffect, useState } from 'react';

import type { Route, Stop } from '../utils/gtfs';

import { fetchRouteStops, fetchStopTimetable } from '../utils/gtfs';
import {
  type ArrivalPlatform,
  type PlatformChoice,
  platformChoices,
} from '../utils/platformDirections';

interface StationDirections {
  arriving: ArrivalPlatform[];
  departing: PlatformChoice[];
  /** Platforms only runs off a line's usual way call at: the lines are known, where they go is not. */
  others: ArrivalPlatform[];
}

const NOTHING: StationDirections = { arriving: [], departing: [], others: [] };

/**
 * Where the lines of a station leave from and where they go, platform by
 * platform. One file per line of the station, which the line's own screen
 * reads too, so most are already on the device.
 */
export function useStationDirections(
  stationId: string,
  platforms: Stop[],
  routes: Route[],
  stopsById: Map<string, Stop>,
  routesById: Map<string, Route>,
  dataDir: string
): StationDirections & { loading: boolean } {
  const [resolved, setResolved] = useState<null | { directions: StationDirections; key: string }>(
    null
  );
  const key = `${stationId}|${dataDir}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const lines = await Promise.all(
        routes.map((route) =>
          fetchRouteStops(route.id, dataDir).then(
            ({ orderedStops }) => ({ orderedStops, route }),
            () => ({ route })
          )
        )
      );
      const { arriving, departing, unlisted } = platformChoices(platforms, lines, stopsById);
      const looked = await Promise.all(
        unlisted.map((stop) =>
          fetchStopTimetable(stop.id, dataDir).then(
            (timetable) => ({
              routes: Object.keys(timetable)
                .map((id) => routesById.get(id))
                .filter((route) => route !== undefined)
                .sort((a, b) =>
                  a.shortName.localeCompare(b.shortName, undefined, { numeric: true })
                ),
              stop,
            }),
            () => ({ routes: [], stop })
          )
        )
      );
      if (cancelled) return;
      const others = looked.filter((platform) => platform.routes.length > 0);
      setResolved({ directions: { arriving, departing, others }, key });
    })();
    return () => {
      cancelled = true;
    };
  }, [dataDir, key, platforms, routes, routesById, stopsById]);

  const loading = resolved?.key !== key;
  return { ...(loading ? NOTHING : resolved.directions), loading };
}
