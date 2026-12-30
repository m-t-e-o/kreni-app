import type { RouteTimetable, Stop } from '../../../utils/gtfs';
import type { ParsedTripUpdate, ParsedVehiclePosition } from '../../../utils/realtime';
import type { VehiclePosition } from '../../../utils/vehicles';

import { useBikesAtStops } from '../../../hooks/useBikeStations';
import { useVehicleStopPreview } from '../../../hooks/useVehicleStopPreview';
import { VehicleStopTimeline } from './VehicleStopTimeline';

interface FocusedVehicleCardProps {
  activeTripId: string;
  clickedTripUpdate?: null | ParsedTripUpdate;
  clickedVehicle?: null | VehiclePosition;
  clickedVehiclePos?: null | ParsedVehiclePosition;
  color: string;
  onStopClick: (stopId: string) => void;
  routeTimetable?: null | RouteTimetable;
  stopsById?: Map<string, Stop>;
  timetableLoading?: boolean;
}

/** The focused vehicle's itinerary (next stops + delay/distance). */
export function FocusedVehicleCard({
  activeTripId,
  clickedTripUpdate,
  clickedVehicle,
  clickedVehiclePos,
  color,
  onStopClick,
  routeTimetable,
  stopsById,
  timetableLoading = false,
}: FocusedVehicleCardProps) {
  const preview = useVehicleStopPreview({
    activeTripId,
    clickedTripUpdate,
    clickedVehicle,
    clickedVehiclePos,
    routeTimetable,
    stopsById,
  });
  const bikesAtStops = useBikesAtStops(
    [preview?.primaryStopId, ...(preview?.upcomingStops ?? []).map((s) => s.stopId)].filter(
      (id): id is string => !!id
    ),
    stopsById
  );

  if (!preview) return null;

  return (
    <div className="animate-in fade-in duration-200">
      <VehicleStopTimeline
        bikesAtStops={bikesAtStops}
        color={color}
        gpsActive={!!clickedVehiclePos}
        onStopClick={onStopClick}
        preview={preview}
        timetableLoading={timetableLoading}
      />
    </div>
  );
}
