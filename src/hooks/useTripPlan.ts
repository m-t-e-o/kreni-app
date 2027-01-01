import { useEffect, useMemo, useState } from 'react';

import type { Route, Stop } from '../utils/gtfs';
import type { PlannedTrip, TripEnd } from '../utils/tripPlan';
import type { TripDay } from '../utils/tripSearch';

import { fetchTripPlan } from '../utils/gtfs';
import { buildTripNetwork, findTrips } from '../utils/tripSearch';
import { useInitialData } from './useInitialData';

/** Until this hour the last trips of the day before may still be on the road. */
const NIGHT_ENDS_HOUR = 7;

const NO_TRIPS: PlannedTrip[] = [];

/**
 * Plans the trip on the phone, from one file per kind of day. They are loaded
 * when the planner opens, so they are usually there before both ends are picked.
 */
export function useTripPlan(
  active: boolean,
  from: null | TripEnd,
  to: null | TripEnd,
  routesById: Map<string, Route>,
  stopsById: Map<string, Stop>,
  dataDir: string
): { failed: boolean; loading: boolean; trips: PlannedTrip[] } {
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [active]);

  const { calendar, loading: calendarLoading } = useInitialData({ dataDir });
  const dates = datesAround(nowMs).join();
  const [loaded, setLoaded] = useState<{ dates: string; days: TripDay[] }>();
  useEffect(() => {
    if (!active || calendarLoading) return;
    let cancelled = false;
    void Promise.all(
      dates.split(',').map(async (date): Promise<TripDay[]> => {
        const midnightMs = Number(date);
        // Never guess across weekday and weekend timetables.
        const serviceId = calendar[dateKey(midnightMs)];
        if (!serviceId) return [];
        try {
          return [{ midnightMs, plan: await fetchTripPlan(serviceId, dataDir), serviceId }];
        } catch {
          return [];
        }
      })
    ).then((days) => {
      if (!cancelled) setLoaded({ dates, days: days.flat() });
    });
    return () => {
      cancelled = true;
    };
  }, [active, calendar, calendarLoading, dataDir, dates]);

  const days = loaded?.dates === dates ? loaded.days : null;
  const network = useMemo(
    () => (days?.length ? buildTripNetwork(days, routesById, stopsById) : null),
    [days, routesById, stopsById]
  );
  const trips = useMemo(
    () => (active && network && from && to ? findTrips(network, from, to, nowMs) : NO_TRIPS),
    [active, from, network, nowMs, to]
  );
  return { failed: !!days && !network, loading: !days, trips };
}

function dateKey(ms: number): string {
  const date = new Date(ms);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('');
}

/** The midnights of today and tomorrow, and of yesterday while its night lasts. */
function datesAround(nowMs: number): number[] {
  const offsets = new Date(nowMs).getHours() < NIGHT_ENDS_HOUR ? [-1, 0, 1] : [0, 1];
  return offsets.map((offset) => {
    const day = new Date(nowMs);
    day.setDate(day.getDate() + offset);
    return day.setHours(0, 0, 0, 0);
  });
}
