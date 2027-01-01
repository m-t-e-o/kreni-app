import { useEffect, useState } from 'react';

import type { LineHabitsFile } from '../utils/lineHabits';

import { fetchLineHabits } from '../utils/gtfs';

/** One load per data directory, shared by every board, panel and planned trip. */
const loaded = new Map<string, Promise<LineHabitsFile>>();

/**
 * What each line usually does, or null until the file arrives. The file is an
 * extra: when it is missing or does not load, callers get null and show what
 * they showed before it existed. The next caller asks for it again.
 */
export function useLineHabits(dataDir = 'data'): LineHabitsFile | null {
  const [habits, setHabits] = useState<null | { dataDir: string; file: LineHabitsFile }>(null);

  useEffect(() => {
    let cancelled = false;
    let file = loaded.get(dataDir);
    if (!file) {
      file = fetchLineHabits(dataDir);
      loaded.set(dataDir, file);
      file.catch(() => loaded.delete(dataDir));
    }
    file.then(
      (value) => {
        if (!cancelled) setHabits({ dataDir, file: value });
      },
      () => undefined
    );
    return () => {
      cancelled = true;
    };
  }, [dataDir]);

  return habits?.dataDir === dataDir ? habits.file : null;
}
