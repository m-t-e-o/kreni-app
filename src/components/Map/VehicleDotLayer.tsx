import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';

import type { AllVehiclePosition } from '../../utils/vehicles';

import { useMapViewport } from '../../hooks/useMapBounds';
import { useSettingsStore } from '../../stores/settingsStore';
import { MODE_INK, MODE_OUTLINE, resolveColor, routeBadgeColor } from '../../utils/routeStyle';
import { MAP_ZOOM_VEHICLE_DOTS_MAX, MAP_ZOOM_VEHICLES_FADE_MAX } from './mapZoomConstants';
import { VehicleDots } from './vehicleDots';

interface VehicleDotLayerProps {
  onVehicleClick?: (routeId: string, routeType: number, tripId: string) => void;
  vehicles: AllVehiclePosition[];
}

/**
 * Low-zoom half of the all-vehicles layer: every vehicle as a dot on one canvas.
 *
 * `AllVehicleMarkers` takes over above {@link MAP_ZOOM_VEHICLE_DOTS_MAX} (`<=`
 * here, `>` there), so a vehicle is never drawn twice.
 */
export const VehicleDotLayer = memo(function VehicleDotLayer({
  onVehicleClick,
  vehicles,
}: VehicleDotLayerProps) {
  const map = useMap();
  const { zoom } = useMapViewport();
  const theme = useSettingsStore((s) => s.theme);
  const shown = zoom <= MAP_ZOOM_VEHICLE_DOTS_MAX;

  const dotsRef = useRef<null | VehicleDots>(null);
  const vehiclesRef = useRef(vehicles);
  const onVehicleClickRef = useRef(onVehicleClick);
  useLayoutEffect(() => {
    vehiclesRef.current = vehicles;
    onVehicleClickRef.current = onVehicleClick;
  });

  useEffect(() => {
    if (!shown) return;
    const resolved = new Map<string, string>();
    const color = (reference: string) => {
      const known = resolved.get(reference) ?? resolveColor(reference);
      resolved.set(reference, known);
      return known;
    };
    const dots = new VehicleDots(
      map,
      {
        ink: color(MODE_INK),
        ofVehicle: (v) =>
          color(routeBadgeColor({ shortName: v.routeShortName, type: v.routeType })),
        outline: color(MODE_OUTLINE),
      },
      (hit, at) => {
        // One vehicle opens; several on the same spot are told apart closer in.
        if (hit.length === 1) {
          onVehicleClickRef.current?.(hit[0].routeId, hit[0].routeType, hit[0].tripId);
          return;
        }
        map.setView(at, Math.min(map.getZoom() + 2, MAP_ZOOM_VEHICLES_FADE_MAX), { animate: true });
      }
    );
    dots.update(vehiclesRef.current);
    dotsRef.current = dots;
    return () => {
      dots.destroy();
      dotsRef.current = null;
    };
  }, [map, shown, theme]);

  useEffect(() => {
    dotsRef.current?.update(vehicles);
  }, [vehicles]);

  return null;
});
