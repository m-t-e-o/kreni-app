import { useEffect, useRef, useState } from 'react';

import type { VehicleStopPreview } from './useVehicleStopPreview';

import { VEHICLE_EASE_MS } from './vehicleAnimationTicker';

/**
 * Whether a tracked vehicle is travelling, as far as can be vouched for: not
 * standing at a stop or terminus, not finished, and with a position worth
 * trusting.
 *
 * Mirrors the condition under which `VehicleStopTimeline` runs its light down
 * the stop list — change the two together, or the map and the panel disagree.
 */
export function useVehicleUnderWay(preview: null | VehicleStopPreview): boolean {
  const state = preview?.serviceState;
  const uncertain = !!state && state !== 'approaching';
  const phase = uncertain ? null : (preview?.terminus?.phase ?? null);
  const waiting = phase === 'boarding' || phase === 'layover';
  const atLastStop = phase === 'finalApproach' || phase === 'arrived' || phase === 'ended';
  const atStop = phase === 'arrived' || (!!preview?.atStop && !waiting && phase !== 'ended');
  const arrived = useArrived(atStop, preview?.primaryStopKey ?? null);

  return (
    !!preview?.stopDetail &&
    !uncertain &&
    !arrived &&
    !waiting &&
    phase !== 'ended' &&
    (preview.upcomingStops.length > 0 || phase === 'departed' || atLastStop)
  );
}

/**
 * `atStop`, held back until the marker has finished easing up to the stop. A
 * vehicle already standing when first shown counts as arrived straight away.
 */
function useArrived(atStop: boolean, stopKey: null | string): boolean {
  const [arrived, setArrived] = useState(atStop);
  const stopKeyRef = useRef(stopKey);

  useEffect(() => {
    const approachedThisStop = stopKeyRef.current === stopKey;
    stopKeyRef.current = stopKey;
    const eases =
      atStop &&
      approachedThisStop &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setArrived(atStop), eases ? VEHICLE_EASE_MS : 0);
    return () => clearTimeout(timer);
  }, [atStop, stopKey]);

  return arrived && atStop;
}
