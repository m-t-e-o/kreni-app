import { create } from 'zustand';

/**
 * What is lying on top of the map.
 *
 * The stop bar, the route/vehicle panel and the nearby-stops card are all drawn
 * over the top of the map, and on a phone they cover a third to a half of it.
 * Every camera move has to aim at what is left, so the panels report where they
 * end and the map reads it from here — see `useMapTopOverlay` (the writers) and
 * `Map/mapCamera.ts` (the reader).
 */
interface MapOverlayState {
  /** Report an overlay's bottom edge in viewport px, or `null` when it goes away. */
  setTopOverlay: (id: string, bottomPx: null | number) => void;
  /** Bottom edge (viewport px) of each mounted top overlay, keyed by overlay id. */
  topOverlays: Record<string, number>;
}

export const useMapOverlayStore = create<MapOverlayState>((set) => ({
  setTopOverlay: (id, bottomPx) =>
    set((state) => {
      if (bottomPx === null) {
        if (!(id in state.topOverlays)) return state;
        const rest = { ...state.topOverlays };
        delete rest[id];
        return { topOverlays: rest };
      }
      if (state.topOverlays[id] === bottomPx) return state;
      return { topOverlays: { ...state.topOverlays, [id]: bottomPx } };
    }),
  topOverlays: {},
}));

/** Lowest bottom edge among the mounted top overlays; 0 when the map is clear. */
export function selectTopOverlayBottom(state: MapOverlayState): number {
  let bottom = 0;
  for (const value of Object.values(state.topOverlays)) {
    if (value > bottom) bottom = value;
  }
  return bottom;
}
