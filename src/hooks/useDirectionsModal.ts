import { useEffect, useMemo, useRef, useState } from 'react';

import type { Route, Stop } from '../utils/gtfs';
import type { Position } from '../utils/nearbyStops';
import type { OpenTrip } from '../utils/openTrip';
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

/** One of each kind of name people do not expect to work, for a planner never used before. */
const EXAMPLES = [
  'neighbourhood:Jarun',
  'place:Katedrala',
  'place:KBC Zagreb Rebro',
  'place:Avenue Mall',
];

interface DirectionsModalProps {
  /** When opening, start from these ends (returning to a trip's results). */
  initialEnds?: null | OpenTrip['ends'];
  isOpen: boolean;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
  userLocation: null | Position;
}

export function useDirectionsModal({
  initialEnds,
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
  /** Opened with the position known: the trip starts there unless the user says otherwise. */
  const [startHere, setStartHere] = useState(false);
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  const favouriteStopIds = useSettingsStore((s) => s.favouriteStopIds);
  const recentTripPoints = useSettingsStore((s) => s.recentTripPoints);
  const addRecentTripPoint = useSettingsStore((s) => s.addRecentTripPoint);

  // Read the initial values through a ref so the open effect (keyed only on isOpen)
  // always sees the latest values without re-running on every prop change.
  const initialRef = useRef({ initialEnds, userLocation });
  useEffect(() => {
    initialRef.current = { initialEnds, userLocation };
  });

  const focus = (field: TripField) =>
    setTimeout(() => (field === 'from' ? fromInputRef : toInputRef).current?.focus(), 50);

  useEffect(() => {
    if (isOpen) {
      const { initialEnds, userLocation } = initialRef.current;
      if (initialEnds) setPicked(initialEnds);
      else setStartHere(!!userLocation);
    } else {
      setStartHere(false);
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

  const index = useTripPointIndex(isOpen, parentStops, routesById, dataDir);

  // Favourites are saved as platforms; a trip runs between whole stations.
  const favStops = useMemo(() => {
    const ids = favouriteStopIds.map((id) => stopsById.get(id)?.parentStation ?? id);
    return [...new Set(ids)].flatMap((id) => findPoint(index, `stop:${id}`) ?? []);
  }, [favouriteStopIds, index, stopsById]);

  const recentPoints = useMemo(
    () => recentTripPoints.flatMap((key) => findPoint(index, key) ?? []),
    [index, recentTripPoints]
  );

  const examples = useMemo(() => EXAMPLES.flatMap((key) => findPoint(index, key) ?? []), [index]);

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
  if (startHere && (nearUser || picked.from || queries.from)) {
    setStartHere(false);
    if (nearUser && !picked.from && !queries.from) setPicked({ ...picked, from: nearUser });
  }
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
  const { failed, loading, trips } = useTripPlan(isOpen, from, to, routesById, stopsById, dataDir);

  return {
    clear: (field: TripField) => {
      setPicked((p) => ({ ...p, [field]: null }));
      focus(field);
    },
    districts: index.districts,
    ends: from && to ? { from, to } : null,
    examples,
    failed,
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
