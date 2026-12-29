import { useCallback, useRef, useState } from 'react';

import { type Position, settlePosition } from '../utils/nearbyStops';

export interface NearbyList {
  /** Show every platform of a station. */
  openStation: (key: string) => void;
  /** Group keys of the stations showing every platform. */
  openStations: string[];
  /** Where the list is ordered from; null while there is no location. */
  position: null | Position;
  recallScroll: () => number;
  rememberScroll: (top: number) => void;
  /** Fold everything back up. */
  reset: () => void;
  showAll: boolean;
  /** List every nearby stop instead of the first few. */
  showAllStops: () => void;
}

const FOLDED: Pick<NearbyList, 'openStations' | 'showAll'> = { openStations: [], showAll: false };

/**
 * What the user has unfolded in the nearby-stops card, and where they were in
 * it. Kept outside the card, which unmounts while a stop or line is open over
 * it, so that closing those returns to the same list.
 *
 * If the user has meanwhile walked far enough for the list to be re-sorted, it
 * is a different list and starts folded. Walking while reading it (`visible`)
 * re-sorts it but does not fold it up under their finger.
 */
export function useNearbyList(userLocation: null | Position, visible: boolean): NearbyList {
  const [list, setList] = useState({ ...FOLDED, position: userLocation });
  const scrollRef = useRef<null | { position: null | Position; top: number }>(null);

  const position =
    list.position && userLocation ? settlePosition(list.position, userLocation) : userLocation;
  if (position !== list.position) {
    setList(visible ? { ...list, position } : { ...FOLDED, position });
  }

  const openStation = useCallback(
    (key: string) => setList((prev) => ({ ...prev, openStations: [...prev.openStations, key] })),
    []
  );
  const showAllStops = useCallback(() => setList((prev) => ({ ...prev, showAll: true })), []);
  const reset = useCallback(() => {
    scrollRef.current = null;
    setList((prev) => ({ ...prev, ...FOLDED }));
  }, []);

  const rememberScroll = useCallback(
    (top: number) => {
      scrollRef.current = { position, top };
    },
    [position]
  );
  const recallScroll = useCallback(
    () => (scrollRef.current?.position === position ? scrollRef.current.top : 0),
    [position]
  );

  return {
    openStation,
    openStations: list.openStations,
    position,
    recallScroll,
    rememberScroll,
    reset,
    showAll: list.showAll,
    showAllStops,
  };
}
