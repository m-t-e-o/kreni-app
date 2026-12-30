import L from 'leaflet';
import { memo, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker, useMap } from 'react-leaflet';

import type { BajsStation } from '../../hooks/useNextbikeData';

import { useBikeStations } from '../../hooks/useBikeStations';
import { useMapViewport } from '../../hooks/useMapBounds';
import { bikeStationName } from '../../utils/nearbyBikes';
import { MARKER_Z_BIKE_STATION, MARKER_Z_BIKE_STATION_SELECTED } from './mapMarkerZIndex';
import { MAP_ZOOM_BIKE_COUNTS_MIN, MAP_ZOOM_BIKE_STATIONS_MIN } from './mapZoomConstants';
import { useSpiderfierContext } from './SpiderfierContext';

interface BikeStationLayerProps {
  /** Off while a line is open; the selected station is drawn regardless. */
  browsable: boolean;
  onBikeStationClick?: (station: BajsStation) => void;
  selectedUid: null | number;
}

/** Room for a finger around the mark. */
const HIT_WIDTH = 48;
const HIT_HEIGHT = 36;

/** With its number the mark is a tag, wider than the round marks it can lie against. */
const COUNT_WIDE_BY = 12;

/** lucide's `bike` and `bike` crossed out: a DivIcon takes markup, not a component. */
const BIKE_PATHS =
  '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>';
const STRIKE_PATH = '<path d="m3 3 18 18"/>';

/**
 * Bajs stations as part of the transit map: quiet marks in the panel colour,
 * under the stops and vehicles. A bike on its own first, the number of bikes
 * from one zoom level closer; a station with none is faded and crossed out.
 */
export const BikeStationLayer = memo(function BikeStationLayer({
  browsable,
  onBikeStationClick,
  selectedUid,
}: BikeStationLayerProps) {
  const { bounds, zoom } = useMapViewport();
  const browsing = browsable && zoom >= MAP_ZOOM_BIKE_STATIONS_MIN;
  const { stations } = useBikeStations(browsing || selectedUid !== null);

  return stations
    .filter((s) => s.uid === selectedUid || (browsing && bounds.contains([s.lat, s.lng])))
    .map((station) => (
      <BikeStationMarker
        key={station.uid}
        onClick={onBikeStationClick}
        selected={station.uid === selectedUid}
        showCount={zoom >= MAP_ZOOM_BIKE_COUNTS_MIN}
        station={station}
      />
    ));
});

const BikeStationMarker = memo(function BikeStationMarker({
  onClick,
  selected,
  showCount,
  station,
}: {
  onClick?: (station: BajsStation) => void;
  selected: boolean;
  showCount: boolean;
  station: BajsStation;
}) {
  const { t } = useTranslation();
  const bikes = station.bikes_available_to_rent;
  const icon = useMemo(() => bikeIcon(bikes, selected, showCount), [bikes, selected, showCount]);
  const name = bikeStationName(station.name);
  const title = `${name}, ${t('cyclingMode.favouriteNextbikeRentableBikes', { count: bikes })}`;

  // Takes part in the fan that spreads marks lying on each other. The open
  // station does not: a tap on it does nothing, so it must not join a choice.
  const ctx = useSpiderfierContext();
  const map = useMap();
  const id = `bajs-${station.uid}`;
  useEffect(() => {
    if (!ctx || selected) return;
    ctx.register({
      getIcon: () => bikeIcon(bikes, false, true),
      id,
      // Station names are too long for the edge of a phone; the card has the full one.
      label: 'Bajs',
      lat: station.lat,
      lon: station.lng,
      onClick: () => onClick?.(station),
      wideBy: showCount && bikes > 0 ? COUNT_WIDE_BY : 0,
    });
    return () => ctx.unregister(id);
  }, [bikes, ctx, id, onClick, selected, showCount, station]);

  if (ctx?.isHidden(id)) return null;

  return (
    <Marker
      eventHandlers={{
        click: (e) => {
          e.originalEvent.stopPropagation();
          if (selected) return;
          if (ctx) ctx.triggerSpiderfy(id, map);
          else onClick?.(station);
        },
      }}
      icon={icon}
      position={[station.lat, station.lng]}
      title={title}
      zIndexOffset={selected ? MARKER_Z_BIKE_STATION_SELECTED : MARKER_Z_BIKE_STATION}
    />
  );
});

function bikeIcon(bikes: number, selected: boolean, showCount: boolean): L.DivIcon {
  const state = `${bikes > 0 ? '' : ' is-empty'}${selected ? ' is-selected' : ''}`;
  const count = bikes > 0 && (showCount || selected) ? `<b>${bikes}</b>` : '';
  return L.divIcon({
    className: '',
    html: `<span class="bike-mark-hit"><span class="bike-mark${state}"><svg viewBox="0 0 24 24" aria-hidden="true">${BIKE_PATHS}${bikes > 0 ? '' : STRIKE_PATH}</svg>${count}</span></span>`,
    iconAnchor: [HIT_WIDTH / 2, HIT_HEIGHT / 2],
    iconSize: [HIT_WIDTH, HIT_HEIGHT],
  });
}
