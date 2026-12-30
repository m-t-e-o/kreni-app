/**
 * A made-up GPS position for trying out location features at a desk. Used only
 * in development: a right click (long press) on the map sets it, a reload clears it.
 */

type Listener = (place: Place) => void;
interface Place {
  latitude: number;
  longitude: number;
}

let current: null | Place = null;
const listeners = new Set<Listener>();

export function getDevLocation(): null | Place {
  return current;
}

export function setDevLocation(place: Place): void {
  current = place;
  listeners.forEach((listener) => listener(place));
}

export function subscribeDevLocation(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
