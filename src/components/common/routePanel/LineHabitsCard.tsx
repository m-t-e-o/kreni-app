/**
 * How late a line usually runs, on its own panel.
 *
 * Folded, it is one line: an amber note when the line is usually late right
 * now, otherwise a plain heading. Unfolded, it charts the kind of day it is
 * today, one bar per hour: the usual delay, and on top of it how far a bad day
 * goes. One hour is picked, this hour to begin with, and read out above the
 * bars; tapping a bar picks its hour. This hour stays marked on the axis. The figures come from the delay history,
 * never from the vehicles on the map.
 */

import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type LineHabitsView, usualLateMinutes } from '../../../utils/lineHabits';

const HEADING = {
  sat: 'lineHabits.headingSat',
  sun: 'lineHabits.headingSun',
  work: 'lineHabits.headingWork',
} as const;

/** The tallest bar stands for at least this many minutes, so small delays stay small. */
const FULL_BAR_MIN_MINUTES = 10;

/** Each bar starts rising this long after the one before it. */
const BAR_STAGGER_MS = 14;

/** The hour axis names every third hour. */
const AXIS_EVERY_HOURS = 3;

interface LineHabitsCardProps {
  /** The line's colour: the usual delay. */
  color: string;
  /** Its softer tint: how far a bad day goes. */
  softColor: string;
  view: LineHabitsView;
}

type Row = LineHabitsView['rows'][number];

export function LineHabitsCard({ color, softColor, view }: LineHabitsCardProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pickedHour, setPickedHour] = useState<null | number>(null);
  const chartId = useId();
  const lateNow = usualLateMinutes(view.now);
  const heading = t(HEADING[view.kind]);

  const { rows } = view;
  // This hour to begin with; without a figure for it, the worst hour of the day.
  const picked =
    rows.find((row) => row.hour === pickedHour) ??
    rows.find((row) => row.now) ??
    rows.reduce((worst, row) =>
      row.usual > worst.usual || (row.usual === worst.usual && row.bad > worst.bad) ? row : worst
    );
  const fullBar = Math.max(FULL_BAR_MIN_MINUTES, ...rows.map((row) => row.bad));
  const firstHour = rows[0].hour;
  const hours = Array.from({ length: rows[rows.length - 1].hour - firstHour + 1 }, (_, i) => ({
    hour: firstHour + i,
    row: rows.find((row) => row.hour === firstHour + i),
  }));

  const span = ({ hour }: Row) =>
    t('lineHabits.hourSpan', { from: hour % 24, to: (hour + 1) % 24 });
  const usually = (row: Row) => {
    const late = usualLateMinutes(row);
    return late === null
      ? t('lineHabits.readOnTime')
      : t('timetableCard.usuallyLate', { count: late });
  };
  const isMarked = (row?: Row) => !!row && (row === picked || row.now);
  const onBadDay = (row: Row) =>
    row.bad > shownUsual(row) ? t('lineHabits.readBad', { count: row.bad }) : '';

  return (
    <div>
      <button
        aria-controls={open ? chartId : undefined}
        aria-expanded={open}
        className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
          lateNow !== null
            ? 'bg-late/15 hover:bg-late/20 active:bg-late/25'
            : 'border border-base-300 hover:bg-base-200 active:bg-base-300'
        }`}
        onClick={() => setOpen((shown) => !shown)}
        type="button"
      >
        {lateNow !== null ? (
          <>
            <TriangleAlert aria-hidden className="h-4 w-4 shrink-0 text-late" />
            <span className="min-w-0 flex-1 text-sm leading-snug">
              <strong className="font-semibold">
                {t('lineHabits.nowLate', { count: lateNow })}
              </strong>
              {view.now && view.now.bad > lateNow
                ? t('lineHabits.nowLateBad', { count: view.now.bad })
                : '.'}
            </span>
          </>
        ) : (
          <span className="min-w-0 flex-1 text-sm font-medium">{heading}</span>
        )}
        <ChevronDown
          aria-hidden
          className={`h-4 w-4 shrink-0 text-base-content/60 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="line-habits-unfold" id={chartId}>
          <div className="min-h-0 overflow-hidden px-1">
            {lateNow !== null && <h4 className="pt-3 text-sm font-semibold">{heading}</h4>}

            <p aria-live="polite" className="pt-2.5 text-sm leading-snug">
              <strong className="mr-2 font-bold tabular-nums">{span(picked)}</strong>
              {usually(picked)}
              <span className="text-quiet">{onBadDay(picked)}</span>
            </p>

            <div aria-label={heading} className="mt-3 flex h-24 items-end gap-0.5" role="group">
              {hours.map(({ hour, row }, i) =>
                row ? (
                  <button
                    aria-current={row.now ? 'time' : undefined}
                    aria-label={`${span(row)}: ${usually(row)}${onBadDay(row)}`}
                    aria-pressed={row === picked}
                    className="group flex h-full min-w-0 flex-1 items-end rounded-t-[4px] outline-offset-2 focus-visible:outline-2 focus-visible:outline-base-content"
                    key={hour}
                    onClick={() => setPickedHour(hour)}
                    type="button"
                  >
                    <Bar
                      color={color}
                      delayMs={i * BAR_STAGGER_MS}
                      fullBar={fullBar}
                      picked={row === picked}
                      row={row}
                      softColor={softColor}
                    />
                  </button>
                ) : (
                  <span className="min-w-0 flex-1" key={hour} />
                )
              )}
            </div>
            <div aria-hidden className="flex gap-0.5 border-t border-base-300 pt-1" data-axis>
              {hours.map(({ hour, row }) => {
                const marked = row === picked || row?.now;
                const named =
                  marked ||
                  (hour % AXIS_EVERY_HOURS === 0 &&
                    !hours.some(
                      (other) => isMarked(other.row) && Math.abs(other.hour - hour) === 1
                    ));
                return (
                  <span
                    className="min-w-0 flex-1 whitespace-nowrap text-center text-[11px] tabular-nums leading-4 text-quiet"
                    key={hour}
                  >
                    {named && (
                      <span className={row === picked ? 'font-bold text-base-content' : ''}>
                        {hour % 24}
                      </span>
                    )}
                    {row?.now && (
                      <span className="-mx-2 block text-[10px] leading-3">
                        {t('lineHabits.now')}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>

            <div className="mt-2.5 flex gap-4">
              <Swatch fill={color}>{t('lineHabits.legendUsual')}</Swatch>
              <Swatch fill={softColor}>{t('lineHabits.legendBad')}</Swatch>
            </div>
            <p className="mt-2 text-[13px] leading-snug text-quiet">{t('lineHabits.footnote')}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** One hour: the usual delay in the line's colour, a bad day's excess in its tint above. */
function Bar({
  color,
  delayMs,
  fullBar,
  picked,
  row,
  softColor,
}: {
  color: string;
  delayMs: number;
  fullBar: number;
  picked: boolean;
  row: Row;
  softColor: string;
}) {
  const usual = shownUsual(row);
  const beyond = Math.max(0, row.bad - usual);
  return (
    <span
      className={`line-habits-bar flex w-full flex-col gap-0.5 transition-opacity ${
        picked ? '' : 'opacity-45 group-hover:opacity-80'
      }`}
      style={{
        animationDelay: `${delayMs}ms`,
        height: `${((usual + beyond) / fullBar) * 100}%`,
        minHeight: 3,
      }}
    >
      {beyond > 0 && (
        <span
          className="min-h-0 rounded-t-[4px]"
          style={{ background: softColor, flexGrow: beyond }}
        />
      )}
      <span
        className={`min-h-[3px] ${beyond > 0 ? '' : 'rounded-t-[4px]'}`}
        style={{ background: color, flexGrow: usual }}
      />
    </span>
  );
}

/** The usual delay as the notes count it: under two minutes is on time. */
function shownUsual(row: Row): number {
  return usualLateMinutes(row) ?? 0;
}

function Swatch({ children, fill }: { children: string; fill: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-quiet">
      <span aria-hidden className="h-2.5 w-3 rounded-[3px]" style={{ background: fill }} />
      {children}
    </span>
  );
}
