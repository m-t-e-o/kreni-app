/**
 * Shared animation ticker for vehicle markers.
 *
 * Replaces the previous one-rAF-loop-per-marker design. With ~220 vehicles that
 * meant ~220 independent rAF callbacks each doing two map.project() calls every
 * frame (~26k projections per ease cycle). Here a single rAF loop iterates every
 * active ease, and each ease's from/to pixel positions are projected ONCE when
 * it starts (reprojected only when the map zoom changes), so per-frame work is
 * cheap arithmetic + one transform write. Motion is identical to before: linear
 * interpolation from the marker's current on-screen position to the new GPS fix
 * over VEHICLE_EASE_MS, never extrapolating past a known fix.
 *
 * One ticker instance per Leaflet map, cached in a WeakMap.
 */

import type { Map as LeafletMap, Marker as LeafletMarker, Point } from 'leaflet';

import { REALTIME_POLL_INTERVAL } from '../config';

// Ease over slightly less than the poll interval so the marker arrives at the
// GPS fix just before the next one comes in, keeping motion continuous.
// Exported so the follow camera can glide in step with the marker it tracks.
export const VEHICLE_EASE_MS = REALTIME_POLL_INTERVAL * 0.9;

// Below this zoom a vehicle's per-poll movement is only a few pixels, so easing
// it is per-frame work for motion hardly anyone can perceive — and at those
// zooms the whole fleet (100s of markers) is visible. Snap instead.
// Zoom 15 stays eased: a tram covers ~10 px per poll there, which reads as a
// jump when snapped, and the follow camera glides from that zoom upwards.
export const VEHICLE_ANIMATE_MIN_ZOOM = 15;

// Markers are kept mounted well beyond the viewport so panning reveals them
// instantly; only those within this many pixels of it are worth easing.
const EASE_VIEWPORT_MARGIN_PX = 32;

// A fix arriving after a longer gap than this (a backgrounded tab, a dropped
// poll) is too far from the last one to ease to: snap instead.
export const VEHICLE_SNAP_GAP_MS = REALTIME_POLL_INTERVAL * 2.5;

interface AnimEntry {
  animPos: Vec2;
  ease: Ease | null;
  /** Names the vehicle for `motionOf`. */
  key?: string;
  markerRef: React.RefObject<LeafletMarker | null>;
  mounted: boolean;
  prevGps: { lat: number; lon: number; time: number };
}

interface Ease {
  from: Vec2;
  fromPx: Point;
  projZoom: number;
  startTime: number;
  to: Vec2;
  toPx: Point;
  wcSet: boolean;
}

interface Vec2 {
  lat: number;
  lon: number;
}

/** The move a marker is making; `from` and `to` are the same object at rest. */
interface VehicleMotion {
  from: Vec2;
  /** 0–1 of the way there. */
  progress: number;
  to: Vec2;
}

class VehicleAnimationTicker {
  private entries = new Map<number, AnimEntry>();
  private listeners = new Set<() => void>();
  private map: LeafletMap;
  private nextId = 1;
  private rafId = -1;

  constructor(map: LeafletMap) {
    this.map = map;
  }

  /**
   * Where the marker currently easing towards the fix at (`lat`, `lon`) will
   * be `afterMs` from now, and how much of its ease is left at that point.
   * Null when no marker is in flight to that fix (or it lands before then).
   *
   * Lets a camera that joins mid-ease meet the marker where it will be, rather
   * than at the fix it has not reached yet.
   */
  easeTowards(
    lat: number,
    lon: number,
    afterMs: number
  ): null | { lat: number; lon: number; remainingMs: number } {
    const at = performance.now() + afterMs;
    for (const e of this.entries.values()) {
      const ease = e.ease;
      if (!ease || ease.to.lat !== lat || ease.to.lon !== lon) continue;
      const t = (at - ease.startTime) / VEHICLE_EASE_MS;
      if (t >= 1) return null;
      return {
        lat: ease.from.lat + (ease.to.lat - ease.from.lat) * t,
        lon: ease.from.lon + (ease.to.lon - ease.from.lon) * t,
        remainingMs: ease.startTime + VEHICLE_EASE_MS - at,
      };
    }
    return null;
  }

  /**
   * The move the marker registered under `key` is making right now, for things
   * drawn attached to it. Its `from` and `to` keep their identity for as long
   * as the move lasts. Null when no such marker is on the map.
   */
  motionOf(key: string): null | VehicleMotion {
    for (const { ease, key: entryKey, prevGps } of this.entries.values()) {
      if (entryKey !== key) continue;
      if (!ease) return { from: prevGps, progress: 1, to: prevGps };
      const progress = (performance.now() - ease.startTime) / VEHICLE_EASE_MS;
      return { from: ease.from, progress: Math.min(1, Math.max(0, progress)), to: ease.to };
    }
    return null;
  }

  /** Calls back whenever markers have moved, each frame while any is easing. */
  onMove(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  register(
    markerRef: React.RefObject<LeafletMarker | null>,
    lat: number,
    lon: number,
    key?: string
  ): number {
    const id = this.nextId++;
    this.entries.set(id, {
      animPos: { lat, lon },
      ease: null,
      key,
      markerRef,
      mounted: false,
      prevGps: { lat, lon, time: 0 },
    });
    return id;
  }

  unregister(id: number): void {
    this.entries.delete(id);
    if (this.entries.size === 0 && this.rafId !== -1) {
      cancelAnimationFrame(this.rafId);
      this.rafId = -1;
    }
  }

  /** Called when a new GPS fix arrives for this marker. */
  update(id: number, lat: number, lon: number): void {
    const e = this.entries.get(id);
    if (!e) return;

    // First fix after mount: just record it, no animation.
    if (!e.mounted) {
      e.mounted = true;
      e.animPos = { lat, lon };
      e.prevGps = { lat, lon, time: performance.now() };
      this.notify();
      return;
    }

    if (lat === e.prevGps.lat && lon === e.prevGps.lon) return;

    const now = performance.now();
    const timeSinceLastUpdate = now - e.prevGps.time;
    e.prevGps = { lat, lon, time: now };
    const marker = e.markerRef.current;

    // Snap instantly (no ease) when a large gap has passed, when zoomed out too
    // far for the motion to matter (see VEHICLE_ANIMATE_MIN_ZOOM), or when the
    // whole move happens off screen.
    if (
      timeSinceLastUpdate > VEHICLE_SNAP_GAP_MS ||
      this.map.getZoom() < VEHICLE_ANIMATE_MIN_ZOOM ||
      !(this.isNearViewport(e.animPos) || this.isNearViewport({ lat, lon }))
    ) {
      e.animPos = { lat, lon };
      if (marker) {
        marker.setLatLng([lat, lon]);
        resetInner(marker);
      }
      e.ease = null;
      this.notify();
      return;
    }

    // Lock the outer Leaflet marker to the current animated position — this is
    // the stable origin the inner sub-pixel translation is measured against.
    if (marker) {
      marker.setLatLng([e.animPos.lat, e.animPos.lon]);
    }

    const from: Vec2 = { ...e.animPos };
    const to: Vec2 = { lat, lon };
    const zoom = this.map.getZoom();
    e.ease = {
      from,
      fromPx: this.map.project([from.lat, from.lon], zoom),
      projZoom: zoom,
      startTime: now,
      to,
      toPx: this.map.project([to.lat, to.lon], zoom),
      wcSet: false,
    };

    if (this.rafId === -1) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private isNearViewport({ lat, lon }: Vec2): boolean {
    const { x, y } = this.map.latLngToContainerPoint([lat, lon]);
    const size = this.map.getSize();
    const m = EASE_VIEWPORT_MARGIN_PX;
    return x >= -m && y >= -m && x <= size.x + m && y <= size.y + m;
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private tick = (now: number): void => {
    this.rafId = -1;
    // Read zoom once for the whole batch; endpoints are reprojected only when it
    // actually changes, so the per-frame per-marker cost is plain arithmetic.
    const zoom = this.map.getZoom();
    let anyActive = false;

    for (const e of this.entries.values()) {
      const ease = e.ease;
      if (!ease) continue;

      const marker = e.markerRef.current;
      if (!marker) {
        anyActive = true;
        continue;
      }

      const t = Math.min(1, (now - ease.startTime) / VEHICLE_EASE_MS);

      // Reproject endpoints only if the zoom changed since this ease last ran.
      if (zoom !== ease.projZoom) {
        ease.fromPx = this.map.project([ease.from.lat, ease.from.lon], zoom);
        ease.toPx = this.map.project([ease.to.lat, ease.to.lon], zoom);
        ease.projZoom = zoom;
      }

      // Track the animated lat/lon (linear) so the next ease starts from here.
      e.animPos = {
        lat: ease.from.lat + (ease.to.lat - ease.from.lat) * t,
        lon: ease.from.lon + (ease.to.lon - ease.from.lon) * t,
      };

      const dx = (ease.toPx.x - ease.fromPx.x) * t;
      const dy = (ease.toPx.y - ease.fromPx.y) * t;

      const el = marker.getElement();
      const inner = el?.firstElementChild as HTMLElement | null | undefined;
      if (inner) {
        if (!ease.wcSet) {
          inner.style.willChange = 'transform';
          ease.wcSet = true;
        }
        inner.style.transform = `translate(${dx}px, ${dy}px)`;
      }

      if (t >= 1) {
        // Ease finished: snap the outer marker to the final position, clear the
        // inner sub-pixel translation.
        marker.setLatLng([ease.to.lat, ease.to.lon]);
        e.animPos = { lat: ease.to.lat, lon: ease.to.lon };
        e.ease = null;
        if (inner) {
          inner.style.transform = '';
          inner.style.willChange = 'auto';
        }
      } else {
        anyActive = true;
      }
    }

    if (anyActive) {
      this.rafId = requestAnimationFrame(this.tick);
    }
    this.notify();
  };
}

function resetInner(marker: LeafletMarker): void {
  const el = marker.getElement();
  if (!el) return;
  const inner = el.firstElementChild as HTMLElement | null;
  if (inner) {
    inner.style.transform = '';
    inner.style.willChange = 'auto';
  }
}

const tickers = new WeakMap<LeafletMap, VehicleAnimationTicker>();

export function getVehicleAnimationTicker(map: LeafletMap): VehicleAnimationTicker {
  let ticker = tickers.get(map);
  if (!ticker) {
    ticker = new VehicleAnimationTicker(map);
    tickers.set(map, ticker);
  }
  return ticker;
}

export type { VehicleAnimationTicker };
