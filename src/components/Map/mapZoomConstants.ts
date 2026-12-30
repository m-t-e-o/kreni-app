/**
 * Hard cap for Leaflet zoom in {@link BaseMap}; city clustering uses maxZoom − 1 so at this level only points show.
 */
export const MAP_LEAFLET_MAX_ZOOM = 18;

/**
 * Transit (realtime) map: the low-zoom hint badge is shown when zoom is at or
 * below this value; platform stops are hidden in the same range (train mode
 * ignores this via alwaysShowStops).
 */
export const MAP_ZOOM_TRANSIT_STOPS_HINT_THRESHOLD = 15;

/**
 * Reference zoom for transit stop hints and other UI aligned with “zoom 15” behaviour.
 * City/driving static detail uses {@link MAP_ZOOM_CITY_STATIC_LAYERS_MIN} (derived from this value).
 */
const MAP_ZOOM_STATIC_LAYERS_MIN = MAP_ZOOM_TRANSIT_STOPS_HINT_THRESHOLD;

/**
 * City and driving map overlays (points, polygons, clusters, road closures): detail when
 * zoom is strictly greater than this value — wider view than transit’s zoom-15 hint range.
 */
export const MAP_ZOOM_CITY_STATIC_LAYERS_MIN = MAP_ZOOM_STATIC_LAYERS_MIN - 4;

/**
 * Vehicles are dots on one canvas ({@link VehicleDotLayer}) at or below this zoom
 * and full markers ({@link AllVehicleMarkers}), an HTML element each, above it.
 *
 * Lowering this is not free: one zoom step out roughly quadruples the viewport
 * area, and with the whole fleet inside it the DOM work of the markers is what
 * makes low zoom levels stutter.
 */
export const MAP_ZOOM_VEHICLE_DOTS_MAX = MAP_ZOOM_TRANSIT_STOPS_HINT_THRESHOLD - 1;

/** All-vehicles layer: fully opaque at or above this zoom. */
export const MAP_ZOOM_VEHICLES_FADE_MAX = MAP_ZOOM_VEHICLE_DOTS_MAX + 1;

/** Bajs stations on the transit map appear together with the stops. */
export const MAP_ZOOM_BIKE_STATIONS_MIN = MAP_ZOOM_TRANSIT_STOPS_HINT_THRESHOLD + 1;

/** From here the number of bikes stands next to the bike. */
export const MAP_ZOOM_BIKE_COUNTS_MIN = MAP_ZOOM_BIKE_STATIONS_MIN + 1;
