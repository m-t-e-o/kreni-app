import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LineHabitsView } from '../../../utils/lineHabits';

import { LineHabitsCard } from './LineHabitsCard';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: object) => [key, ...Object.values(opts ?? {})].join(' '),
  }),
}));

/** Line 268 on a working day at 16:20: usually 10 minutes late, 27 on a bad day. */
const late: LineHabitsView = {
  kind: 'work',
  now: { bad: 27, band: 3, usual: 10 },
  rows: [
    { bad: 0, from: 4, now: false, to: 7, usual: 0 },
    { bad: 12, from: 7, now: false, to: 9, usual: 0 },
    { bad: 27, from: 15, now: true, to: 18, usual: 10 },
    { bad: 3, from: 23, now: false, to: 28, usual: 1 },
  ],
};
const quiet: LineHabitsView = {
  kind: 'sat',
  now: { bad: 9, band: 2, usual: 0 },
  rows: [{ bad: 9, from: 9, now: true, to: 15, usual: 0 }],
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (view: LineHabitsView) =>
  act(() => root.render(<LineHabitsCard color="#c94700" softColor="#e9b08f" view={view} />));
const toggle = () => host.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
const rows = () => [...host.querySelectorAll('tbody tr')].map((row) => row.textContent);

describe("a line's usual delays", () => {
  it('says how late the line usually is right now, and on a bad day', () => {
    render(late);
    expect(toggle().textContent).toContain('lineHabits.nowLate 10');
    expect(toggle().textContent).toContain('lineHabits.nowLateBad 27');
  });

  it('keeps the parts of the day folded until asked for', () => {
    render(late);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toEqual([]);
    act(() => toggle().click());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(host.textContent).toContain('lineHabits.headingWork');
    expect(rows()).toEqual([
      'lineHabits.bandUntil 7lineHabits.rowOnTime',
      'lineHabits.bandBetween 7 9lineHabits.rowOnTimelineHabits.rowBad 12',
      'lineHabits.bandBetween 15 18lineHabits.rowUsual 10lineHabits.rowBad 27',
      'lineHabits.bandFrom 23lineHabits.rowOnTimelineHabits.rowBad 3',
    ]);
  });

  it('marks the part of the day it is now', () => {
    render(late);
    act(() => toggle().click());
    const current = [...host.querySelectorAll('tbody tr')].filter((row) =>
      row.querySelector('[aria-current="time"]')
    );
    expect(current.map((row) => row.textContent)).toEqual([
      'lineHabits.bandBetween 15 18lineHabits.rowUsual 10lineHabits.rowBad 27',
    ]);
  });

  it('offers the chart under a plain heading when the line is on time right now', () => {
    render(quiet);
    expect(toggle().textContent).toBe('lineHabits.headingSat');
    expect(host.textContent).not.toContain('lineHabits.nowLate');
    act(() => toggle().click());
    expect(rows()).toEqual(['lineHabits.bandBetween 9 15lineHabits.rowOnTimelineHabits.rowBad 9']);
  });
});
