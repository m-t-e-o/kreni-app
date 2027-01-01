/**
 * How late a line usually runs, on its own panel.
 *
 * Folded, it is one line: an amber note when the line is usually late right
 * now, otherwise a plain heading. Unfolded, it charts the kind of day it is
 * today: per part of the day, the usual delay and how far a bad day goes.
 * The figures come from the delay history, never from the vehicles on the map.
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

/** The longest bar stands for at least this many minutes, so small delays stay small. */
const FULL_BAR_MIN_MINUTES = 10;

interface LineHabitsCardProps {
  /** The line's colour: the usual delay. */
  color: string;
  /** Its softer tint: how far a bad day goes. */
  softColor: string;
  view: LineHabitsView;
}

export function LineHabitsCard({ color, softColor, view }: LineHabitsCardProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const chartId = useId();
  const lateNow = usualLateMinutes(view.now);
  const heading = t(HEADING[view.kind]);
  const fullBar = Math.max(FULL_BAR_MIN_MINUTES, ...view.rows.map((row) => row.bad));

  const label = ({ from, to }: { from: number; to: number }) =>
    to > 24
      ? t('lineHabits.bandFrom', { from })
      : from === view.rows[0].from && from < 6
        ? t('lineHabits.bandUntil', { to })
        : t('lineHabits.bandBetween', { from, to });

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
        <div className="px-1 pt-3" id={chartId}>
          {lateNow !== null && <h4 className="text-sm font-semibold">{heading}</h4>}
          <div className="mb-1 mt-1.5 flex gap-4">
            <Swatch fill={color}>{t('lineHabits.legendUsual')}</Swatch>
            <Swatch fill={softColor}>{t('lineHabits.legendBad')}</Swatch>
          </div>
          <table className="w-full">
            <tbody>
              {view.rows.map((row) => {
                const usual = usualLateMinutes({ ...row, band: 0 }) ?? 0;
                const beyond = row.bad - usual;
                return (
                  <tr className="h-8" key={row.from}>
                    <th
                      aria-current={row.now ? 'time' : undefined}
                      className={`whitespace-nowrap pr-2.5 text-left text-[13px] tabular-nums ${
                        row.now ? 'font-bold' : 'font-normal text-quiet'
                      }`}
                      scope="row"
                    >
                      {label(row)}
                    </th>
                    <td aria-hidden className="w-28">
                      <span className="flex gap-0.5">
                        <span
                          className="h-2.5"
                          style={{
                            background: color,
                            borderRadius: beyond > 0 ? 0 : '0 4px 4px 0',
                            width: usual > 0 ? `${(usual / fullBar) * 100}%` : 2,
                          }}
                        />
                        {beyond > 0 && (
                          <span
                            className="h-2.5 rounded-r"
                            style={{ background: softColor, width: `${(beyond / fullBar) * 100}%` }}
                          />
                        )}
                      </span>
                    </td>
                    <td className="whitespace-nowrap pl-2.5 text-right text-[13px] tabular-nums">
                      <strong className="font-bold">
                        {usual > 0
                          ? t('lineHabits.rowUsual', { count: usual })
                          : t('lineHabits.rowOnTime')}
                      </strong>
                      {beyond > 0 && (
                        <span className="text-quiet">
                          {t('lineHabits.rowBad', { count: row.bad })}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[13px] leading-snug text-quiet">{t('lineHabits.footnote')}</p>
        </div>
      )}
    </div>
  );
}

function Swatch({ children, fill }: { children: string; fill: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-quiet">
      <span aria-hidden className="h-2.5 w-3 rounded-[3px]" style={{ background: fill }} />
      {children}
    </span>
  );
}
