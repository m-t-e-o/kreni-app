import { describe, expect, it } from 'vitest';

import { REALTIME_POLL_INTERVAL } from '../config';
import { getPollDelayMs } from './useRealtimeData';

describe('time to the next vehicle poll', () => {
  it('repeats a failed poll soon, then settles at the normal interval', () => {
    expect([1, 2, 3, 4, 50].map((failures) => getPollDelayMs(null, failures))).toEqual([
      2000,
      4000,
      8000,
      REALTIME_POLL_INTERVAL,
      REALTIME_POLL_INTERVAL,
    ]);
  });

  it('follows the age of the server cache when polls succeed', () => {
    expect(getPollDelayMs(null, 0)).toBe(REALTIME_POLL_INTERVAL);
    expect(getPollDelayMs(4, 0)).toBe(REALTIME_POLL_INTERVAL - 4000 + 1500);
  });
});
