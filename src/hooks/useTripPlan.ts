import { useEffect, useMemo, useState } from 'react';

import type { Route, RouteParentStopsIndex, RouteTimetable, Stop } from '../utils/gtfs';
import type { TripEnd, TripOption, TripTime } from '../utils/tripPlan';

import { fetchRouteTimetable } from '../utils/gtfs';
import { isNightTime } from '../utils/nightLines';
import {
  directOptions,
  isNightOption,
  nextTripTime,
  transferOptions,
  tripRank,
  tripWays,
} from '../utils/tripPlan';
import { useInitialData } from './useInitialData';

export interface PlannedTrip {
  option: TripOption;
  time: null | TripTime;
}

/** Each option needs whole timetables, so only the likeliest are timed. */
const MAX_DIRECT = 6;
const MAX_TRANSFERS = 4;
/** With a direct ride this soon, changes are not worth looking up. */
const SOON_MS = 45 * 60_000;

const MAX_LATER_MINUTES = 90;

const NO_OPTIONS: TripOption[] = [];

export function useTripPlan(
  from: null | TripEnd,
  to: null | TripEnd,
  lines: RouteParentStopsIndex,
  routesById: Map<string, Route>,
  stopsById: Map<string, Stop>,
  dataDir: string
): { loading: boolean; trips: PlannedTrip[] } {
  const [nowMs, setNowMs] = useState(Date.now);
  const active = !!from && !!to;
  useEffect(() => {
    if (!active) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [active]);
  const now = new Date(nowMs);
  const night = isNightTime(now.getHours() * 60 + now.getMinutes());

  const ways = useMemo(() => tripWays(lines, routesById), [lines, routesById]);
  const direct = useMemo(
    () => (from && to ? directOptions(ways, from, to, stopsById).slice(0, MAX_DIRECT) : NO_OPTIONS),
    [from, stopsById, to, ways]
  );
  const { calendar, loading: calendarLoading } = useInitialData({ dataDir });
  const directTables = useTimetables(direct, dataDir);
  const timed = (options: TripOption[], tables: Map<string, RouteTimetable>): PlannedTrip[] =>
    options.map((option) => ({
      option,
      time: from ? nextTripTime(option, tables, from, stopsById, calendar, nowMs) : null,
    }));

  const directTrips = timed(direct, directTables.tables);
  const directLoading = !ways.length || calendarLoading || directTables.loading;
  const needsTransfers =
    active &&
    !directLoading &&
    !directTrips.some(({ time }) => time && time.departureMs - nowMs <= SOON_MS);

  const transfers = useMemo(() => {
    if (!needsTransfers || !from || !to) return NO_OPTIONS;
    const all = transferOptions(ways, from, to, stopsById);
    const daytime = all.filter((o) => !isNightOption(o)).slice(0, MAX_TRANSFERS);
    // Around midnight either kind may be the one that still runs.
    return night ? [...daytime, ...all.filter(isNightOption).slice(0, MAX_TRANSFERS)] : daytime;
  }, [from, needsTransfers, night, stopsById, to, ways]);
  const transferTables = useTimetables(transfers, dataDir);

  const changes = timed(transfers, transferTables.tables);
  // A pair of lines that never meet is no trip, unless nothing else is known.
  const usable = [...directTrips, ...changes.filter(({ time }) => time)];
  const trips = (usable.length ? usable : changes).sort((a, b) => {
    const rankA = tripRank(a.option, a.time);
    const rankB = tripRank(b.option, b.time);
    return rankA === rankB ? a.option.cost - b.option.cost : rankA - rankB;
  });
  // Next to a trip you can make now, one that gets there hours later is noise.
  const best = trips.length ? tripRank(trips[0].option, trips[0].time) : Infinity;
  return {
    loading: active && (directLoading || transferTables.loading),
    trips:
      best === Infinity
        ? trips
        : trips.filter(({ option, time }) => tripRank(option, time) <= best + MAX_LATER_MINUTES),
  };
}

function useTimetables(options: TripOption[], dataDir: string) {
  const [loaded, setLoaded] = useState({ key: '', tables: new Map<string, RouteTimetable>() });
  const key = [...new Set(options.flatMap((o) => o.legs.map((leg) => leg.route.id)))]
    .sort()
    .join(',');
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void Promise.all(
      key.split(',').map(async (id) => {
        try {
          return [[id, await fetchRouteTimetable(id, dataDir)] as const];
        } catch {
          return [];
        }
      })
    ).then((entries) => {
      if (!cancelled) setLoaded({ key, tables: new Map(entries.flat()) });
    });
    return () => {
      cancelled = true;
    };
  }, [dataDir, key]);
  return { loading: loaded.key !== key && key !== '', tables: loaded.tables };
}
