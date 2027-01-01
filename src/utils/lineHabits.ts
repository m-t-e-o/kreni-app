/**
 * What a line usually does, from ZET's own delay reports collected since July
 * 2026 and baked into `line_habits.json` at deploy time (kreni-core,
 * `scripts/bake-line-habits.mjs`).
 *
 * Whole minutes per line, kind of day and part of the day: the usual (median)
 * delay, and the delay nine runs in ten stay under. The app uses them where it
 * has nothing better: for a departure with no vehicle position, on a line's own
 * panel, and for a change in a planned trip. A vehicle with a position is never
 * corrected by them.
 */

export type DayKind = 'sat' | 'sun' | 'work';

export interface LineHabit {
  /** Nine runs in ten are no later than this, minutes. */
  bad: number;
  /** Index of the part of the day in the file's `bands`. */
  band: number;
  /** The usual delay, minutes; negative is early. */
  usual: number;
}

export interface LineHabitsFile {
  /** Parts of the service day as [from hour, to hour); the last runs past midnight. */
  bands: [number, number][];
  built: string;
  /** Kind of day -> route id -> [usual, bad] per band, null where history is thin. */
  days: Record<DayKind, Record<string, ([number, number] | null)[]>>;
}

/** What a line's panel shows: one row per part of the day that has a figure. */
export interface LineHabitsView {
  kind: DayKind;
  /** The habit right now; null when this part of the day has no figure. */
  now: LineHabit | null;
  rows: { bad: number; from: number; now: boolean; to: number; usual: number }[];
}

/** A bad-day delay shorter than this does not make a line worth a chart. */
const CHART_FROM_BAD_MINUTES = 5;

/** A usual delay shorter than this is not worth a note. */
const NOTE_FROM_MINUTES = 2;

/** The service day starts at this hour; earlier hours are the night before. */
const DAY_STARTS_AT_HOUR = 4;

const kindsByCalendar = new WeakMap<Record<string, string>, Map<string, DayKind>>();

/**
 * Which kind of day's history fits this service day. The timetable in force
 * decides, not the date: a public holiday runs the Sunday timetable, and so
 * does everything that shares a service id with a Sunday.
 */
export function dayKindOf(calendar: Record<string, string>, date: Date): DayKind {
  const key = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const serviceId = calendar[key];
  if (!serviceId) return kindOfWeekday(date.getDay());

  let kinds = kindsByCalendar.get(calendar);
  if (!kinds) {
    kinds = new Map();
    for (const [day, id] of Object.entries(calendar)) {
      const kind = kindOfWeekday(
        new Date(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)).getDay()
      );
      const known = kinds.get(id);
      if (!known || RANK[kind] > RANK[known]) kinds.set(id, kind);
    }
    kindsByCalendar.set(calendar, kinds);
  }
  return kinds.get(serviceId) ?? kindOfWeekday(date.getDay());
}

/** The line's habit at a time given in minutes from the service day's midnight. */
export function habitAt(
  file: LineHabitsFile | null,
  routeId: string,
  kind: DayKind,
  serviceMinutes: number
): LineHabit | null {
  if (!file) return null;
  const hour = Math.floor(serviceMinutes / 60);
  const band = bandOf(file, hour < DAY_STARTS_AT_HOUR ? hour + 24 : hour);
  const cell = file.days[kind]?.[routeId]?.[band];
  return cell ? { bad: cell[1], band, usual: cell[0] } : null;
}

/**
 * The line's delays through the kind of day it is now, or null when there is
 * nothing to tell: no history, or a line that keeps to its timetable all day.
 */
export function lineHabitsView(
  file: LineHabitsFile | null,
  calendar: Record<string, string>,
  routeId: string,
  nowMs: number
): LineHabitsView | null {
  if (!file) return null;
  const { date, minutes } = serviceMoment(nowMs);
  const kind = dayKindOf(calendar, date);
  const cells = file.days[kind]?.[routeId];
  if (!cells) return null;
  const now = habitAt(file, routeId, kind, minutes);
  const nowBand = bandOf(file, Math.floor(minutes / 60));
  const rows = file.bands.flatMap(([from, to], band) => {
    const cell = cells[band];
    return cell ? [{ bad: cell[1], from, now: band === nowBand, to, usual: cell[0] }] : [];
  });
  const worthIt = rows.some(
    (row) => row.usual >= NOTE_FROM_MINUTES || row.bad >= CHART_FROM_BAD_MINUTES
  );
  return worthIt ? { kind, now, rows } : null;
}

/** The service day a wall-clock moment belongs to, and the minutes into it. */
export function serviceMoment(ms: number): { date: Date; minutes: number } {
  const at = new Date(ms);
  const date = new Date(ms);
  if (at.getHours() < DAY_STARTS_AT_HOUR) date.setDate(date.getDate() - 1);
  date.setHours(0, 0, 0, 0);
  const minutes = at.getHours() * 60 + at.getMinutes();
  return { date, minutes: at.getHours() < DAY_STARTS_AT_HOUR ? minutes + 24 * 60 : minutes };
}

/**
 * A change whose wait the arriving line's usual delay eats up: its usual delay
 * and the minutes there are to change. Null when the change is not at risk.
 */
export function tightChange(
  file: LineHabitsFile | null,
  calendar: Record<string, string>,
  arriving: { arrivalMs: number; routeId: string; waitMinutes: number }
): null | { usual: number; wait: number } {
  const { date, minutes } = serviceMoment(arriving.arrivalMs);
  const usual = usualLateMinutes(
    habitAt(file, arriving.routeId, dayKindOf(calendar, date), minutes)
  );
  return usual !== null && usual >= arriving.waitMinutes
    ? { usual, wait: arriving.waitMinutes }
    : null;
}

/** The minutes to name in a "usually late" note, or null when there is nothing to say. */
export function usualLateMinutes(habit: LineHabit | null): null | number {
  return habit && habit.usual >= NOTE_FROM_MINUTES ? habit.usual : null;
}

const RANK: Record<DayKind, number> = { sat: 1, sun: 2, work: 0 };

function bandOf(file: LineHabitsFile, hour: number): number {
  return file.bands.findIndex(([from, to]) => hour >= from && hour < to);
}

function kindOfWeekday(day: number): DayKind {
  return day === 0 ? 'sun' : day === 6 ? 'sat' : 'work';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
