/** Parameters of the transit map, in one place. */

export interface GTFSModeConfig {
  /** Public data directory served by Vite (e.g. 'data' → /data/…). */
  dataDir: 'data';
  /** How far from the user a stop still counts as nearby. */
  nearbyRadiusKm: number;
  /** Map zoom level used when flying to a single stop. */
  stopZoom: number;
  /** How many minutes to look ahead when showing the timetable. */
  timetableLookaheadMinutes: number;
}

/** ZET bus / tram public transport. */
export const TRANSIT_MODE: GTFSModeConfig = {
  dataDir: 'data',
  nearbyRadiusKm: 3,
  stopZoom: 17,
  timetableLookaheadMinutes: 60,
};
