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

/** Line 268 on a working day at 16:20: usually 15 minutes late, 27 on a bad day. */
const late: LineHabitsView = {
  kind: 'work',
  now: { bad: 27, usual: 15 },
  rows: [
    { bad: 16, hour: 14, now: false, usual: 1 },
    { bad: 22, hour: 15, now: false, usual: 6 },
    { bad: 27, hour: 16, now: true, usual: 15 },
    { bad: 0, hour: 24, now: false, usual: 0 },
  ],
};
/** A Saturday at 10:20: on time now, and no figure for this hour. */
const quiet: LineHabitsView = {
  kind: 'sat',
  now: null,
  rows: [
    { bad: 4, hour: 9, now: false, usual: 0 },
    { bad: 9, hour: 12, now: false, usual: 3 },
  ],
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
const bars = () => [...host.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')];
const labels = () => bars().map((bar) => bar.getAttribute('aria-label'));
const picked = () => bars().filter((bar) => bar.getAttribute('aria-pressed') === 'true');
const readout = () => host.querySelector('[aria-live]')?.textContent;

describe("a line's usual delays", () => {
  it('says how late the line usually is right now, and on a bad day', () => {
    render(late);
    expect(toggle().textContent).toContain('lineHabits.nowLate 15');
    expect(toggle().textContent).toContain('lineHabits.nowLateBad 27');
  });

  it('keeps the chart folded until asked for', () => {
    render(late);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(bars()).toEqual([]);
    act(() => toggle().click());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(host.textContent).toContain('lineHabits.headingWork');
  });

  it('draws one bar for every hour with a figure, named for those who cannot see it', () => {
    render(late);
    act(() => toggle().click());
    expect(labels()).toEqual([
      'lineHabits.hourSpan 14 15: lineHabits.readOnTimelineHabits.readBad 16',
      'lineHabits.hourSpan 15 16: timetableCard.usuallyLate 6lineHabits.readBad 22',
      'lineHabits.hourSpan 16 17: timetableCard.usuallyLate 15lineHabits.readBad 27',
      'lineHabits.hourSpan 0 1: lineHabits.readOnTime',
    ]);
  });

  it('starts on the hour it is now', () => {
    render(late);
    act(() => toggle().click());
    expect(picked().map((bar) => bar.getAttribute('aria-current'))).toEqual(['time']);
    expect(readout()).toBe(
      'lineHabits.hourSpan 16 17timetableCard.usuallyLate 15lineHabits.readBad 27'
    );
  });

  it('reads out another hour when its bar is tapped', () => {
    render(late);
    act(() => toggle().click());
    act(() => bars()[1].click());
    expect(picked()).toEqual([bars()[1]]);
    expect(readout()).toBe(
      'lineHabits.hourSpan 15 16timetableCard.usuallyLate 6lineHabits.readBad 22'
    );
  });

  it('keeps this hour marked on the axis while another one is picked', () => {
    render(late);
    act(() => toggle().click());
    act(() => bars()[0].click());
    const axis = [...host.querySelectorAll('[data-axis] > span')].map((tick) => tick.textContent);
    expect(axis.filter(Boolean)).toEqual(['14', '16lineHabits.now', '18', '21', '0']);
    expect(host.querySelector('[data-axis] .font-bold')?.textContent).toBe('14');
  });

  it('offers the chart under a plain heading when the line is on time right now', () => {
    render(quiet);
    expect(toggle().textContent).toBe('lineHabits.headingSat');
    expect(host.textContent).not.toContain('lineHabits.nowLate');
  });

  it('starts on the worst hour when this hour has no figure', () => {
    render(quiet);
    act(() => toggle().click());
    expect(readout()).toBe(
      'lineHabits.hourSpan 12 13timetableCard.usuallyLate 3lineHabits.readBad 9'
    );
  });
});
