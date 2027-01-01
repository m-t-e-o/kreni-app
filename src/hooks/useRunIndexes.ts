import { useEffect, useState } from 'react';

import { indexRuns, type RunIndex } from '../utils/arrivalEstimate';
import { fetchTripPlan } from '../utils/gtfs';

/** One unpacking per day's file, shared by every stop board. */
const loaded = new Map<string, Promise<RunIndex>>();

/**
 * The runs of the given days, by service id, as they arrive. A day whose file
 * does not load is left out, and asked for again by the next board.
 */
export function useRunIndexes(serviceIds: string[], dataDir: string): Map<string, RunIndex> {
  const [indexes, setIndexes] = useState<Map<string, RunIndex>>(new Map());
  const wanted = serviceIds.join(',');

  useEffect(() => {
    let cancelled = false;
    for (const serviceId of wanted ? wanted.split(',') : []) {
      const key = `${dataDir}|${serviceId}`;
      let index = loaded.get(key);
      if (!index) {
        index = fetchTripPlan(serviceId, dataDir).then(indexRuns);
        loaded.set(key, index);
        index.catch(() => loaded.delete(key));
      }
      index.then(
        (runs) => {
          if (!cancelled) setIndexes((known) => new Map(known).set(key, runs));
        },
        () => undefined
      );
    }
    return () => {
      cancelled = true;
    };
  }, [dataDir, wanted]);

  return indexes;
}
