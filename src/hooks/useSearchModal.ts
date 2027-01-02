import { useEffect, useMemo, useRef, useState } from 'react';

import type { Route, Stop } from '../utils/gtfs';

import { useGTFSMode } from '../contexts/GTFSModeContext';
import { useSettingsStore } from '../stores/settingsStore';
import { trackEvent } from '../utils/analytics';
import { isRouteTypeBus, isRouteTypeTram } from '../utils/gtfs';
import { searchLinesAndStops, type SearchRow } from '../utils/lineStopSearch';
import { savedAndRecent } from '../utils/searchUtils';
import { sharedNames } from '../utils/tripPoints';
import { useLineStopIndex } from './useLineStopIndex';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRoute: (routeId: string, routeType: number, directionFilter?: 'A' | 'B') => void;
  onSelectStop: (stopId: string) => void;
  routes: Route[];
  stops: Stop[];
  stopsById: Map<string, Stop>;
}

const NO_PLATFORMS: Stop[] = [];

export function useSearchModal({
  isOpen,
  onClose,
  onSelectRoute,
  onSelectStop,
  routes,
  stops,
  stopsById,
}: SearchModalProps) {
  const config = useGTFSMode();
  const [searchQuery, setSearchQuery] = useState('');
  const [bikesOpen, setBikesOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const favouriteRouteIds = useSettingsStore((s) => s.favouriteRouteIds);
  const favouriteStopIds = useSettingsStore((s) => s.favouriteStopIds);
  const recentRoutes = useSettingsStore((s) => s.recentRoutes);
  const recentStops = useSettingsStore((s) => s.recentStops);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    } else {
      setSearchQuery('');
      setBikesOpen(false);
    }
  }, [isOpen]);

  const routesById = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);
  const parentStops = useMemo(() => stops.filter((s) => s.locationType === 1), [stops]);

  const platformsByStation = useMemo(() => {
    const byStation = new Map<string, Stop[]>();
    for (const stop of stops) {
      if (stop.locationType !== 0 || !stop.parentStation) continue;
      const platforms = byStation.get(stop.parentStation);
      if (platforms) platforms.push(stop);
      else byStation.set(stop.parentStation, [stop]);
    }
    for (const platforms of byStation.values()) {
      platforms.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    }
    return byStation;
  }, [stops]);
  const platformsOf = (stationId: string) => platformsByStation.get(stationId) ?? NO_PLATFORMS;

  const index = useLineStopIndex(isOpen, parentStops, routes, routesById, config.dataDir);
  const results = useMemo(() => searchLinesAndStops(index, searchQuery), [index, searchQuery]);

  /** Stations that share their name with another one in the list. */
  const sharedNameRows = useMemo(() => {
    const stopRows = results.rows.filter((row) => row.kind === 'stop');
    const alike = sharedNames(stopRows.map((row) => row.stop));
    return new Set<SearchRow>(stopRows.filter((row) => alike.has(row.stop)));
  }, [results]);

  const shortcuts = useMemo(
    () =>
      savedAndRecent(
        { routeIds: favouriteRouteIds, stopIds: favouriteStopIds },
        { routes: recentRoutes, stops: recentStops },
        routesById,
        stopsById
      ),
    [favouriteRouteIds, favouriteStopIds, recentRoutes, recentStops, routesById, stopsById]
  );

  const handleSelectRoute = (route: Route) => {
    const routeType = isRouteTypeTram(route.type)
      ? 'tram'
      : isRouteTypeBus(route.type)
        ? 'bus'
        : 'other';
    trackEvent('route_selected', {
      route_id: route.id,
      route_name: route.shortName,
      route_type: routeType,
    });
    onSelectRoute(route.id, route.type, 'A');
    onClose();
  };

  const handleSelectStop = (stop: Stop) => {
    trackEvent('stop_selected', { stop_id: stop.id, stop_name: stop.name });
    onSelectStop(stop.id);
    onClose();
  };

  return {
    bikesOpen,
    config,
    handleSelectRoute,
    handleSelectStop,
    platformsOf,
    results,
    routesById,
    searchInputRef,
    searchQuery,
    setBikesOpen,
    setSearchQuery,
    sharedNameRows,
    shortcuts,
  };
}
