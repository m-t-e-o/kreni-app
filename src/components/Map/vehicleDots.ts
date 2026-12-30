import L from 'leaflet';

import type { AllVehiclePosition } from '../../utils/vehicles';

import { VEHICLE_EASE_MS, VEHICLE_SNAP_GAP_MS } from '../../hooks/vehicleAnimationTicker';

/** What a dot needs from Leaflet's canvas renderer; the types leave it out. */
interface DrawnCircle {
  _empty: () => boolean;
  _point: L.Point;
  _radius: number;
  _renderer: { _ctx: CanvasRenderingContext2D; _drawing: boolean };
}

interface Entry {
  dot: VehicleDot;
  /** Where the current move starts; the dot is on its way from here to `to`. */
  from: LatLon;
  movedAt: number;
  to: LatLon;
  vehicle: AllVehiclePosition;
}

type LatLon = [number, number];

/** Canvas cannot read CSS variables, so these are resolved values. */
interface VehicleDotColors {
  ink: string;
  ofVehicle: (vehicle: AllVehiclePosition) => string;
  outline: string;
}

const OUTLINE_PX = 1.5;
/** Below this zoom a vehicle moves about a pixel per poll, so it just jumps there. */
const EASE_MIN_ZOOM = 13;
/** Vehicles crawl at these zooms: ten steps a second look smooth and cost little. */
const EASE_STEP_MS = 100;
/** From this zoom a dot is large enough to carry its line number. */
const LABEL_MIN_ZOOM = 14;
const CAN_HOVER = window.matchMedia?.('(hover: hover)').matches ?? false;
/** How far outside a dot a tap still counts: a fingertip is far wider than a dot. */
const TAP_SLACK_PX = window.matchMedia?.('(pointer: coarse)').matches ? 16 : 3;

/** A vehicle as a solid disc on the map's shared canvas. */
class VehicleDot extends L.CircleMarker {
  color = '';
  ink = '';
  label = '';
  outline = '';

  /** Room for the outline, so a redraw covers all of the dot. */
  _clickTolerance(): number {
    return OUTLINE_PX + 1;
  }

  _updatePath(): void {
    const { _point: point, _radius: radius, _renderer } = this as unknown as DrawnCircle;
    if (!_renderer._drawing || (this as unknown as DrawnCircle)._empty()) return;
    const ctx = _renderer._ctx;
    const disc = (r: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    disc(radius + OUTLINE_PX, this.outline);
    disc(radius, this.color);
    if (!this.label) return;
    ctx.fillStyle = this.ink;
    ctx.font = `bold ${this.label.length > 2 ? 9 : 11}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(this.label, point.x, point.y + (this.label.length > 2 ? 3.2 : 4));
  }
}

/**
 * The whole fleet on the map's canvas, for zooms where it is all in view.
 *
 * One drawing instead of an HTML element per vehicle, so showing every vehicle
 * costs about the same as showing a few.
 */
export class VehicleDots {
  private colors: VehicleDotColors;
  private entries = new Map<string, Entry>();
  private map: L.Map;
  private onTap: (hit: AllVehiclePosition[], at: L.LatLng) => void;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    map: L.Map,
    colors: VehicleDotColors,
    onTap: (hit: AllVehiclePosition[], at: L.LatLng) => void
  ) {
    this.map = map;
    this.colors = colors;
    this.onTap = onTap;
    // Taps are read from the map, not from the dots: other layers' canvases lie
    // over the one the dots are on, and would swallow them.
    map.on('click', this.handleClick);
    map.on('zoomend', this.restyle);
    if (CAN_HOVER) map.on('mousemove', this.handleHover);
  }

  destroy(): void {
    clearInterval(this.timer);
    this.map.off('click', this.handleClick);
    this.map.off('zoomend', this.restyle);
    this.map.off('mousemove', this.handleHover);
    this.map.getContainer().style.cursor = '';
    for (const { dot } of this.entries.values()) dot.remove();
    this.entries.clear();
  }

  update(vehicles: AllVehiclePosition[]): void {
    const now = performance.now();
    const eases = this.map.getZoom() >= EASE_MIN_ZOOM;
    const gone = new Set(this.entries.keys());

    for (const vehicle of vehicles) {
      gone.delete(vehicle.tripId);
      const to: LatLon = [vehicle.lat, vehicle.lon];
      const entry = this.entries.get(vehicle.tripId);
      if (!entry) {
        const dot = new VehicleDot(to, { interactive: false });
        const added = { dot, from: to, movedAt: now, to, vehicle };
        this.entries.set(vehicle.tripId, added);
        this.style(added);
        dot.addTo(this.map);
        continue;
      }
      entry.vehicle = vehicle;
      if (entry.to[0] === to[0] && entry.to[1] === to[1]) continue;
      // A long gap (a tab left in the background) is too far to glide across.
      const snaps = !eases || now - entry.movedAt > VEHICLE_SNAP_GAP_MS;
      const { lat, lng } = entry.dot.getLatLng();
      entry.from = snaps ? to : [lat, lng];
      entry.to = to;
      entry.movedAt = now;
      if (snaps) entry.dot.setLatLng(to);
    }

    for (const tripId of gone) {
      this.entries.get(tripId)?.dot.remove();
      this.entries.delete(tripId);
    }
    if (eases) this.timer ??= setInterval(this.step, EASE_STEP_MS);
  }

  private handleClick = (e: L.LeafletMouseEvent): void => {
    // Markers and controls above the map keep their own taps.
    if (!(e.originalEvent.target instanceof HTMLElement)) return;
    if (e.originalEvent.target.closest('.leaflet-marker-icon, .leaflet-control')) return;
    const hit = this.vehiclesAt(e.containerPoint);
    if (hit.length > 0) this.onTap(hit, e.latlng);
  };

  private handleHover = (e: L.LeafletMouseEvent): void => {
    this.map.getContainer().style.cursor = this.vehiclesAt(e.containerPoint).length
      ? 'pointer'
      : '';
  };

  private restyle = (): void => {
    for (const entry of this.entries.values()) this.style(entry);
  };

  private step = (): void => {
    const now = performance.now();
    let moving = false;
    for (const { dot, from, movedAt, to } of this.entries.values()) {
      const at = dot.getLatLng();
      if (at.lat === to[0] && at.lng === to[1]) continue;
      const t = Math.min(1, (now - movedAt) / VEHICLE_EASE_MS);
      dot.setLatLng(
        t === 1 ? to : [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
      );
      moving ||= t < 1;
    }
    if (moving) return;
    clearInterval(this.timer);
    this.timer = undefined;
  };

  private style({ dot, vehicle }: Entry): void {
    const zoom = this.map.getZoom();
    dot.color = this.colors.ofVehicle(vehicle);
    dot.ink = this.colors.ink;
    dot.outline = this.colors.outline;
    dot.label = zoom >= LABEL_MIN_ZOOM ? vehicle.routeShortName : '';
    dot.setRadius(dotRadius(zoom));
  }

  /** Vehicles within reach of a point; just the touched one when it stands clear. */
  private vehiclesAt(point: L.Point): AllVehiclePosition[] {
    const radius = dotRadius(this.map.getZoom());
    const near = [...this.entries.values()]
      .map(({ dot, vehicle }) => ({
        distance: this.map.latLngToContainerPoint(dot.getLatLng()).distanceTo(point),
        vehicle,
      }))
      .filter(({ distance }) => distance <= radius + TAP_SLACK_PX)
      .sort((a, b) => a.distance - b.distance);
    // A finger on one dot often grazes the next; only near ties are ambiguous.
    return near
      .filter(({ distance }) => distance - near[0].distance < radius)
      .map(({ vehicle }) => vehicle);
  }
}

function dotRadius(zoom: number): number {
  if (zoom >= LABEL_MIN_ZOOM) return 10;
  if (zoom >= EASE_MIN_ZOOM) return 6;
  return zoom >= 12 ? 4.5 : 3.5;
}
