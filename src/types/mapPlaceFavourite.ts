/**
 * A starred place on the map. Only Bajs stations are starred today; places other
 * layers of the former cycling map saved stay in the settings and are left alone.
 */
export interface MapPlaceFavourite {
  id: string;
  lat: number;
  layerId: string;
  lng: number;
  scope: 'cycling';
  sourceId?: string;
  title: string;
}
