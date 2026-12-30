/**
 * Leaflet marker zIndexOffset values. Stops stay below vehicles at the same location.
 */
export const MARKER_Z_VEHICLE = 800;
/** The vehicle the route panel is showing, above the others on its line. */
export const MARKER_Z_VEHICLE_TRACKED = 1000;
export const MARKER_Z_STOP_DEFAULT = -400;
export const MARKER_Z_STOP_HIGHLIGHTED = -300;
export const MARKER_Z_STOP_SELECTED = -200;
/** Parent name labels sit slightly under platform stop pins when stacked */
export const MARKER_Z_STOP_PARENT_LABEL = MARKER_Z_STOP_DEFAULT - 50;
/** Bajs stations stay under everything of the transit network... */
export const MARKER_Z_BIKE_STATION = MARKER_Z_STOP_DEFAULT - 1000;
/** ...except the one that is open. */
export const MARKER_Z_BIKE_STATION_SELECTED = MARKER_Z_VEHICLE_TRACKED + 100;
