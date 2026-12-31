import { describe, expect, it } from 'vitest';

import { formatWeekdays } from './weekdays';

const say = (...days: number[]) => formatWeekdays(days, (day) => day);

describe('formatWeekdays', () => {
  it('says three or more days in a row as a range', () => {
    expect(say(1, 2, 3, 4, 5)).toBe('mon – fri');
    expect(say(5, 6, 0)).toBe('fri – sun');
    expect(say(0, 1, 2, 3, 4, 5, 6)).toBe('mon – sun');
  });

  it('names the days one by one otherwise', () => {
    expect(say(6)).toBe('sat');
    expect(say(0, 6)).toBe('sat, sun');
    expect(say(1, 3, 5)).toBe('mon, wed, fri');
  });

  it('mixes both, Monday first whatever the order', () => {
    expect(say(0, 3, 2, 1)).toBe('mon – wed, sun');
  });
});
