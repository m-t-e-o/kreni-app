import { Geolocation } from '@capacitor/geolocation';

import { getDevLocation, subscribeDevLocation } from './devLocation';
import { isNative } from './platform';

/**
 * Platform-aware geolocation. On the web/PWA this is a thin pass-through to
 * `navigator.geolocation`; inside the Capacitor native shell it routes through
 * `@capacitor/geolocation`, which drives the real Android runtime permission
 * prompt and native location provider. Callers (see GeolocationProvider) get one
 * normalized shape so their body is platform-agnostic.
 */

export type GeoWatchId = number | string;

interface GeoPosition {
  coords: { latitude: number; longitude: number };
}

interface GeoWatchOptions {
  enableHighAccuracy?: boolean;
  maximumAge?: number;
  timeout?: number;
}

type OnError = (error: unknown) => void;
type OnPosition = (position: GeoPosition) => void;

/** Development only: the watches that also listen for a made-up position. */
const devUnsubscribers = new Map<GeoWatchId, () => void>();

/** Stop a watch started by {@link watchPosition}. Safe to call with any id. */
export function clearWatch(id: GeoWatchId): void {
  if (isNative()) {
    if (id !== '') void Geolocation.clearWatch({ id: String(id) });
    return;
  }
  devUnsubscribers.get(id)?.();
  devUnsubscribers.delete(id);
  navigator.geolocation.clearWatch(id as number);
}

/** Whether position tracking is available at all on this platform. */
export function isGeolocationAvailable(): boolean {
  return isNative() || (typeof navigator !== 'undefined' && !!navigator.geolocation);
}

/**
 * Whether the user (or a device policy) refused location access, as opposed to
 * a fix that did not arrive. Only the first needs a trip to the settings.
 */
export function isLocationDenied(error: unknown): boolean {
  const code = (error as null | { code?: unknown })?.code;
  // 1 = GeolocationPositionError.PERMISSION_DENIED; the strings are the native plugin's.
  return code === 1 || code === 'OS-PLUG-GLOC-0003' || code === 'OS-PLUG-GLOC-0008';
}

/**
 * Start watching position. Resolves to a watch id that must be passed to
 * {@link clearWatch}. Native path requests permission first; a hard denial is
 * surfaced through `onError` (and yields an empty id that clears harmlessly).
 */
export async function watchPosition(
  onPosition: OnPosition,
  onError: OnError,
  options: GeoWatchOptions
): Promise<GeoWatchId> {
  if (isNative()) {
    try {
      const status = await Geolocation.requestPermissions();
      if (status.location === 'denied' && status.coarseLocation === 'denied') {
        onError(Object.assign(new Error('Location permission denied'), { code: 1 }));
        return '';
      }
      return await Geolocation.watchPosition(options, (position, err) => {
        if (err || !position) {
          onError(err ?? new Error('No position'));
          return;
        }
        onPosition({
          coords: { latitude: position.coords.latitude, longitude: position.coords.longitude },
        });
      });
    } catch (error) {
      // The plugin throws rather than calling back when location is switched off.
      onError(error);
      return '';
    }
  }

  // A made-up position, once there is one, replaces what the browser reports.
  const isFaked = () => import.meta.env.DEV && getDevLocation() !== null;
  const id = navigator.geolocation.watchPosition(
    (pos) => {
      if (isFaked()) return;
      onPosition({ coords: { latitude: pos.coords.latitude, longitude: pos.coords.longitude } });
    },
    (err) => {
      if (!isFaked()) onError(err);
    },
    options
  );
  if (import.meta.env.DEV) {
    devUnsubscribers.set(
      id,
      subscribeDevLocation((coords) => onPosition({ coords }))
    );
    const coords = getDevLocation();
    if (coords) onPosition({ coords });
  }
  return id;
}
