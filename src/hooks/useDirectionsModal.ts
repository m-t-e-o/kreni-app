import { useEffect, useMemo, useRef, useState } from 'react';

import type { Route, Stop } from '../utils/gtfs';
import type { Position } from '../utils/nearbyStops';
import type { TripEndPoint } from '../utils/tripPlan';
import type { TripDistrict, TripPoint } from '../utils/tripPoints';

import { useGTFSMode } from '../contexts/GTFSModeContext';
import { useNavigationStore } from '../stores/navigationStore';
import { useSettingsStore } from '../stores/settingsStore';
import { findPoint, tripEnd, tripPointKey } from '../utils/tripPlan';
import { locationArea, searchTripPoints } from '../utils/tripPoints';
import { useTripPlan } from './useTripPlan';
import { useTripPointIndex } from './useTripPointIndex';

export type TripField = 'from' | 'to';

/** A screen between the search and a chosen end. */
export interface TripStep {
  /** A district lists its neighbourhoods; 'locating' waits for the position. */
  area: 'locating' | TripDistrict;
  field: TripField;
}

interface DirectionsModalProps {
  /** When opening, pre-fill the "from" field (e.g. returning from a route detail). */
  initialFromStop?: null | Stop;
  /** When opening, pre-fill the "to" field. */
  initialToStop?: null | Stop;
  isOpen: boolean;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
  userLocation: null | Position;
}

const stopPoint = (stop: null | Stop | undefined): null | TripEndPoint =>
  stop ? { kind: 'stop', routes: [], stop } : null;

export function useDirectionsModal({
  initialFromStop,
  initialToStop,
  isOpen,
  routes,
  stops,
  stopsById,
  userLocation,
}: DirectionsModalProps) {
  const { dataDir } = useGTFSMode();

  const [picked, setPicked] = useState<Record<TripField, null | TripEndPoint>>({
    from: null,
    to: null,
  });
  const [queries, setQueries] = useState<Record<TripField, string>>({ from: '', to: '' });
  const [step, setStep] = useState<null | TripStep>(null);
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  const favouriteStopIds = useSettingsStore((s) => s.favouriteStopIds);
  const recentTripPoints = useSettingsStore((s) => s.recentTripPoints);
  const addRecentTripPoint = useSettingsStore((s) => s.addRecentTripPoint);

  // Read initial stops through a ref so the open effect (keyed only on isOpen)
  // always sees the latest values without re-running on every prop change.
  const initialStopsRef = useRef({ from: initialFromStop, to: initialToStop });
  useEffect(() => {
    initialStopsRef.current = { from: initialFromStop, to: initialToStop };
  });

  const focus = (field: TripField, delay = 50) =>
    setTimeout(() => (field === 'from' ? fromInputRef : toInputRef).current?.focus(), delay);

  useEffect(() => {
    if (isOpen) {
      const { from, to } = initialStopsRef.current;
      if (from || to) setPicked({ from: stopPoint(from), to: stopPoint(to) });
      else focus('from', 100);
    } else {
      setPicked({ from: null, to: null });
      setQueries({ from: '', to: '' });
      setStep(null);
    }
  }, [isOpen]);

  const routesById = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);

  const parentStops = useMemo(() => {
    const canonicalParentIds = new Set(
      stops.filter((s) => s.locationType === 0).map((s) => s.parentStation)
    );
    return stops.filter((s) => s.locationType === 1 && canonicalParentIds.has(s.id));
  }, [stops]);

  const { index, lines } = useTripPointIndex(isOpen, parentStops, routesById, dataDir);

  // Favourites are saved as platforms; a trip runs between whole stations.
  const favStops = useMemo(() => {
    const ids = favouriteStopIds.map((id) => stopsById.get(id)?.parentStation ?? id);
    return [...new Set(ids)].flatMap((id) => findPoint(index, `stop:${id}`) ?? []);
  }, [favouriteStopIds, index, stopsById]);

  const recentPoints = useMemo(
    () => recentTripPoints.flatMap((key) => findPoint(index, key) ?? []),
    [index, recentTripPoints]
  );

  const pickEnd = (field: TripField, point: TripEndPoint) => {
    setPicked((p) => ({ ...p, [field]: point }));
    setQueries((q) => ({ ...q, [field]: '' }));
    setStep(null);
    if (point.kind !== 'location') addRecentTripPoint(tripPointKey(point));
    const other = field === 'from' ? 'to' : 'from';
    if (!picked[other]) focus(other);
  };

  // The first position is kept while the planner is open: results that change
  // places as the user walks are easy to mistap.
  const [here, setHere] = useState<null | Position>(null);
  if (isOpen && userLocation && !here) setHere(userLocation);
  if (!isOpen && here) setHere(null);
  const nearUser = useMemo(() => (here ? locationArea(here, index) : null), [here, index]);
  if (step?.area === 'locating' && nearUser) {
    setPicked({ ...picked, [step.field]: nearUser });
    setQueries({ ...queries, [step.field]: '' });
    setStep(null);
  }

  const pickLocation = (field: TripField) => {
    if (nearUser) {
      pickEnd(field, nearUser);
      return;
    }
    setStep({ area: 'locating', field });
    const { isTracking, locating, onLocateClick } = useNavigationStore.getState();
    // While tracking, the same action would turn the tracking off.
    if (!here && !isTracking && !locating) onLocateClick?.();
  };

  const from = useMemo(
    () => (picked.from ? tripEnd(picked.from, stopsById, here) : null),
    [here, picked.from, stopsById]
  );
  const to = useMemo(
    () => (picked.to ? tripEnd(picked.to, stopsById, null) : null),
    [picked.to, stopsById]
  );
  const { loading, trips } = useTripPlan(from, to, lines, routesById, stopsById, dataDir);

  return {
    clear: (field: TripField) => {
      setPicked((p) => ({ ...p, [field]: null }));
      focus(field);
    },
    districts: index.districts,
    ends: from && to ? { from, to } : null,
    favStops,
    fromInputRef,
    handleDirSwap: () => {
      setPicked({ from: picked.to, to: picked.from });
      setQueries({ from: queries.to, to: queries.from });
    },
    loading,
    /** Position known, but no stop around it. */
    nothingNearUser: !!here && !nearUser,
    picked,
    pickLocation,
    pickPoint: (field: TripField, point: TripPoint) => {
      if (point.kind === 'district') setStep({ area: point, field });
      else pickEnd(field, point);
    },
    queries,
    recentPoints,
    results: {
      from: useMemo(() => searchTripPoints(index, queries.from), [index, queries.from]),
      to: useMemo(() => searchTripPoints(index, queries.to), [index, queries.to]),
    },
    setQuery: (field: TripField, value: string) => setQueries((q) => ({ ...q, [field]: value })),
    step,
    stepBack: () => {
      setStep(null);
      if (step && !picked[step.field]) focus(step.field);
    },
    toInputRef,
    trips,
  };
}
