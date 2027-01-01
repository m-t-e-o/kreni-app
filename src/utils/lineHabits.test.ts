import { describe, expect, it } from 'vitest';

import {
  dayKindOf,
  habitAt,
  type LineHabitsFile,
  lineHabitsView,
  serviceMoment,
  tightChange,
  usualLateMinutes,
} from './lineHabits';

const file: LineHabitsFile = {
  bands: [
    [4, 7],
    [7, 9],
    [9, 15],
    [15, 18],
    [18, 23],
    [23, 28],
  ],
  built: '2027-01-01',
  days: {
    sat: { '268': [null, null, [0, 9], [0, 16], null, null] },
    sun: {},
    work: {
      '6': [null, null, null, [-2, 0], null, null],
      '109': [null, null, [0, 4], [4, 24], null, null],
      '268': [
        [0, 0],
        [0, 12],
        [0, 13],
        [10, 27],
        [0, 10],
        [1, 3],
      ],
    },
  },
};

describe('the moment of the service day', () => {
  it('is the clock time during the day', () => {
    const moment = serviceMoment(new Date(2027, 0, 4, 16, 47).getTime());
    expect(moment.minutes).toBe(16 * 60 + 47);
    expect(moment.date.getDate()).toBe(4);
  });

  it('belongs to the day before in the small hours', () => {
    const moment = serviceMoment(new Date(2027, 0, 4, 1, 30).getTime());
    expect(moment.minutes).toBe(25 * 60 + 30);
    expect(moment.date.getDate()).toBe(3);
  });
});

describe('the kind of day', () => {
  const calendar = {
    '20270101': 'holiday',
    '20270102': 'saturday',
    '20270103': 'holiday',
    '20270104': 'working',
  };

  it('follows the timetable in force, so a holiday on a Friday counts as a Sunday', () => {
    expect(dayKindOf(calendar, new Date(2027, 0, 1))).toBe('sun');
  });

  it('tells Saturday and working days apart', () => {
    expect(dayKindOf(calendar, new Date(2027, 0, 2))).toBe('sat');
    expect(dayKindOf(calendar, new Date(2027, 0, 4))).toBe('work');
  });

  it('falls back on the day of the week when the calendar has no entry', () => {
    expect(dayKindOf({}, new Date(2027, 0, 3))).toBe('sun');
    expect(dayKindOf({}, new Date(2027, 0, 5))).toBe('work');
  });
});

describe('what a line usually does', () => {
  it('is read for the part of the day the time falls in', () => {
    expect(habitAt(file, '268', 'work', 16 * 60 + 47)).toEqual({ bad: 27, usual: 10 });
    expect(habitAt(file, '268', 'work', 18 * 60)).toEqual({ bad: 10, usual: 0 });
  });

  it('counts the hours after midnight as the night before', () => {
    expect(habitAt(file, '268', 'work', 24 * 60 + 30)).toEqual({ bad: 3, usual: 1 });
    expect(habitAt(file, '268', 'work', 30)).toEqual({ bad: 3, usual: 1 });
  });

  it('is unknown without the file, the line, the kind of day or enough history', () => {
    expect(habitAt(null, '268', 'work', 16 * 60)).toBeNull();
    expect(habitAt(file, '999', 'work', 16 * 60)).toBeNull();
    expect(habitAt(file, '268', 'sun', 16 * 60)).toBeNull();
    expect(habitAt(file, '268', 'sat', 8 * 60)).toBeNull();
  });
});

describe('the note under a timetable time', () => {
  it('names a usual delay of two minutes or more', () => {
    expect(usualLateMinutes({ bad: 27, usual: 10 })).toBe(10);
    expect(usualLateMinutes({ bad: 5, usual: 2 })).toBe(2);
  });

  it('stays silent for a line that is usually on time or early, or unknown', () => {
    expect(usualLateMinutes({ bad: 12, usual: 1 })).toBeNull();
    expect(usualLateMinutes({ bad: 0, usual: -2 })).toBeNull();
    expect(usualLateMinutes(null)).toBeNull();
  });
});

describe('a change the first line usually misses', () => {
  const at = (hours: number, minutes: number) => new Date(2027, 0, 4, hours, minutes).getTime();
  const calendar = { '20270104': 'working', '20270110': 'sunday' };

  it('is tight when the usual delay eats the whole wait', () => {
    expect(
      tightChange(file, calendar, { arrivalMs: at(16, 38), routeId: '109', waitMinutes: 3 })
    ).toEqual({ usual: 4, wait: 3 });
  });

  it('is fine when the wait is longer than the usual delay', () => {
    expect(
      tightChange(file, calendar, { arrivalMs: at(16, 38), routeId: '109', waitMinutes: 5 })
    ).toBeNull();
  });

  it('is not judged for a line that is usually on time', () => {
    expect(
      tightChange(file, calendar, { arrivalMs: at(12, 0), routeId: '109', waitMinutes: 0 })
    ).toBeNull();
    expect(
      tightChange(file, calendar, { arrivalMs: at(16, 38), routeId: '6', waitMinutes: 0 })
    ).toBeNull();
  });
});

/** The same file with line 268's working day hour by hour, from 14 to 20 h, 18 h missing. */
const byHour = (cells: Record<number, [number, number]>) =>
  Array.from({ length: 24 }, (_, i) => cells[i + 4] ?? null);
const hourly: LineHabitsFile = {
  ...file,
  hours: {
    days: {
      sat: {},
      sun: {},
      work: {
        '268': byHour({
          14: [1, 16],
          15: [6, 22],
          16: [15, 27],
          17: [15, 28],
          19: [0, 12],
          25: [0, 3],
        }),
      },
    },
    from: 4,
  },
};

describe('a line with hour by hour figures', () => {
  it('is read by the hour, which is closer than the part of the day', () => {
    expect(habitAt(hourly, '268', 'work', 16 * 60 + 47)).toEqual({ bad: 27, usual: 15 });
    expect(habitAt(hourly, '268', 'work', 15 * 60 + 5)).toEqual({ bad: 22, usual: 6 });
    expect(habitAt(hourly, '268', 'work', 25 * 60 + 30)).toEqual({ bad: 3, usual: 0 });
  });

  it('falls back on the part of the day for an hour without a figure', () => {
    expect(habitAt(hourly, '268', 'work', 18 * 60 + 10)).toEqual({ bad: 10, usual: 0 });
    expect(habitAt(hourly, '109', 'work', 16 * 60)).toEqual({ bad: 24, usual: 4 });
  });
});

describe("a line's panel", () => {
  const calendar = { '20270104': 'working', '20270109': 'saturday', '20270110': 'sunday' };
  const at = (day: number, hours: number) => new Date(2027, 0, day, hours, 20).getTime();

  it('lists the hours with a figure, and marks the one it is now', () => {
    const view = lineHabitsView(hourly, calendar, '268', at(4, 16));
    expect(view?.kind).toBe('work');
    expect(view?.now).toEqual({ bad: 27, usual: 15 });
    expect(view?.rows.map((row) => [row.hour, row.usual, row.bad, row.now])).toEqual([
      [14, 1, 16, false],
      [15, 6, 22, false],
      [16, 15, 27, true],
      [17, 15, 28, false],
      [19, 0, 12, false],
      [25, 0, 3, false],
    ]);
  });

  it('marks the hour after midnight on the chart of the day before', () => {
    // Tuesday 01:20 is still Monday's service.
    const view = lineHabitsView(hourly, calendar, '268', at(5, 1));
    expect(view?.rows.filter((row) => row.now).map((row) => row.hour)).toEqual([25]);
  });

  it('is left out for a line without hour by hour figures on this kind of day', () => {
    expect(lineHabitsView(hourly, calendar, '109', at(4, 16))).toBeNull();
    expect(lineHabitsView(hourly, calendar, '268', at(9, 16))).toBeNull();
    expect(lineHabitsView(file, calendar, '268', at(4, 16))).toBeNull();
    expect(lineHabitsView(null, calendar, '268', at(4, 16))).toBeNull();
  });
});
