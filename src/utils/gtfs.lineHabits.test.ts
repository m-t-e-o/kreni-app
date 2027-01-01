import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearPayloadCache } from '../stores/dataCache';
import { fetchLineHabits } from './gtfs';

const DAY_MS = 24 * 60 * 60 * 1000;
const file = (built: string) => ({ bands: [], built, days: { sat: {}, sun: {}, work: {} } });

describe('the delay history file', () => {
  let served = file('monday');
  const fetched = vi.fn(async () => new Response(JSON.stringify(served)));

  beforeEach(async () => {
    await clearPayloadCache();
    fetched.mockClear();
    vi.stubGlobal('fetch', fetched);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is read once and then kept for the day', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    expect((await fetchLineHabits('habits-a')).built).toBe('monday');

    served = file('tuesday');
    now.mockReturnValue(1_000_000 + DAY_MS / 2);
    expect((await fetchLineHabits('habits-a')).built).toBe('monday');
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('is fetched again after a day: every deploy bakes a new one under the same name', async () => {
    served = file('monday');
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await fetchLineHabits('habits-b');

    served = file('tuesday');
    now.mockReturnValue(1_000_000 + DAY_MS + 1000);
    expect((await fetchLineHabits('habits-b')).built).toBe('tuesday');
  });
});
