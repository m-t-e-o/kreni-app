import { ChevronDown, MapPin } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../../utils/gtfs';
import type { SearchRow } from '../../../utils/lineStopSearch';

import { isNightRoute } from '../../../utils/nightLines';
import { getRouteSuspension, parseFeedDate } from '../../../utils/routeService';
import { routeBadgeColor } from '../../../utils/routeStyle';
import { normalize } from '../../../utils/searchUtils';
import { NightMoon } from '../NightMoon';
import { RouteBadge } from '../RouteBadge';
import { StationDirections } from './StationDirections';

interface SearchResultsProps {
  dataDir: string;
  hasMore: boolean;
  onSelectRoute: (route: Route) => void;
  onSelectStop: (stop: Stop) => void;
  /** A station's platforms, in the order they are offered. */
  platformsOf: (stationId: string) => Stop[];
  query: string;
  routesById: Map<string, Route>;
  rows: SearchRow[];
  /** Stations whose name alone does not say which one is meant. */
  sharedNames: Set<SearchRow>;
  stopsById: Map<string, Stop>;
}

const DATE_FMT = new Intl.DateTimeFormat('hr-HR', { day: 'numeric', month: 'short' });
/** Lines shown beside a station before the rest become "+N". */
const LINES_SHOWN = 3;
/** Rows in sight without scrolling, keyboard up. */
const IN_SIGHT = 8;
/** Milliseconds between one new row coming in and the next. */
const STAGGER_MS = 45;
const STAGGER_ROWS = 8;

const rowId = (row: SearchRow) =>
  row.kind === 'route' ? `route:${row.route.id}` : `stop:${row.stop.stop.id}`;

/** Lines and stations in one list, best match first. */
export function SearchResults({
  dataDir,
  hasMore,
  onSelectRoute,
  onSelectStop,
  platformsOf,
  query,
  routesById,
  rows,
  sharedNames,
  stopsById,
}: SearchResultsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<{ id: null | string; query: string }>({ id: null, query });
  // Each row remembers the list it came in with. A row that was already in sight
  // keeps that, so it stays as it is; a new one, or one that has come up from
  // below, takes the current list and comes in.
  const [listed, setListed] = useState(() => ({
    entered: new Map(rows.map((row) => [rowId(row), 0])),
    list: 0,
    rows,
  }));
  if (listed.rows !== rows) {
    const placeBefore = new Map(listed.rows.map((row, place) => [rowId(row), place]));
    const list = listed.list + 1;
    const entered = new Map(
      rows.map((row, place) => {
        const id = rowId(row);
        const before = placeBefore.get(id);
        const stays = before !== undefined && (before < IN_SIGHT || place >= IN_SIGHT);
        return [id, stays ? (listed.entered.get(id) ?? list) : list];
      })
    );
    setListed({ entered, list, rows });
  }
  // One reading for the whole list, so no two rows disagree about the date.
  const now = new Date();

  if (rows.length === 0) {
    return (
      <div className="px-8 py-10 text-center">
        <p className="font-medium">{t('search.listNoResultsForQuery', { query: query.trim() })}</p>
        <p className="mt-1 text-sm text-base-content/60">{t('search.emptyHint')}</p>
      </div>
    );
  }

  let fresh = 0;
  return (
    <>
      <ul>
        {rows.map((row) => {
          const id = rowId(row);
          const cameIn = listed.entered.get(id);
          const delay =
            cameIn === listed.list ? Math.min(fresh++, STAGGER_ROWS) * STAGGER_MS : null;
          const key = `${id}:${cameIn}`;
          if (row.kind === 'route') {
            const suspension = getRouteSuspension(row.route, now);
            return (
              <ResultRow delay={delay} key={key}>
                <button
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-base-200 active:bg-base-300"
                  onClick={() => onSelectRoute(row.route)}
                  type="button"
                >
                  <RouteBadge
                    className="h-7 min-w-16 justify-center rounded-lg text-[15px]"
                    dimmed={!!suspension}
                    icon
                    route={row.route}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate${suspension ? ' text-base-content/50' : ''}`}>
                      <Highlighted query={query} text={row.route.longName} />
                    </span>
                    {suspension && (
                      <span className="block text-xs text-warning">
                        {t('search.suspendedUntil', {
                          date: DATE_FMT.format(parseFeedDate(suspension.until)),
                        })}
                      </span>
                    )}
                  </span>
                </button>
              </ResultRow>
            );
          }

          const { area, routes, stop } = row.stop;
          const platforms = platformsOf(stop.id);
          const isOpen = open.query === query && open.id === id;
          const note = row.alias ?? (sharedNames.has(row) ? area?.name : undefined);
          return (
            <ResultRow delay={delay} key={key}>
              <button
                aria-expanded={platforms.length > 1 ? isOpen : undefined}
                className={`flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-base-200 active:bg-base-300 ${isOpen ? 'bg-base-200 font-bold' : ''}`}
                onClick={() =>
                  platforms.length === 1
                    ? onSelectStop(platforms[0])
                    : setOpen({ id: isOpen ? null : id, query })
                }
                type="button"
              >
                <span className="flex w-16 shrink-0 justify-center text-base-content/50">
                  <MapPin aria-hidden className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={isOpen ? 'block' : 'block truncate'}>
                    <Highlighted query={query} text={stop.name} />
                  </span>
                  {note && (
                    <span className="block truncate text-xs text-base-content/60">{note}</span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {/* An open station lists its lines below: the row keeps the room for its name. */}
                  {(isOpen ? [] : routes.slice(0, LINES_SHOWN)).map((route) => (
                    <span
                      className="badge badge-sm font-bold text-mode-ink"
                      key={route.id}
                      style={{ backgroundColor: routeBadgeColor(route) }}
                    >
                      {route.shortName}
                      {isNightRoute(route) && <NightMoon className="h-2.5 w-2.5" />}
                    </span>
                  ))}
                  {!isOpen && routes.length > LINES_SHOWN && (
                    <span className="text-xs text-base-content/60">
                      +{routes.length - LINES_SHOWN}
                    </span>
                  )}
                  {platforms.length > 1 && (
                    <ChevronDown
                      aria-hidden
                      className={`h-4 w-4 text-base-content/40 transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
                    />
                  )}
                </span>
              </button>
              {isOpen && (
                <StationDirections
                  dataDir={dataDir}
                  onSelect={onSelectStop}
                  platforms={platforms}
                  routes={routes}
                  routesById={routesById}
                  stationId={stop.id}
                  stopsById={stopsById}
                />
              )}
            </ResultRow>
          );
        })}
      </ul>
      {hasMore && (
        <p className="px-4 py-3 text-center text-xs text-base-content/50">
          {t('search.listMoreHint')}
        </p>
      )}
    </>
  );
}

/** The part of a name that was typed, in bold; the name as it is when that is not one piece of it. */
function Highlighted({ query, text }: { query: string; text: string }) {
  const typed = normalize(query.trim());
  const folded = normalize(text);
  const at = typed && folded.length === text.length ? folded.indexOf(typed) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-bold">{text.slice(at, at + typed.length)}</strong>
      {text.slice(at + typed.length)}
    </>
  );
}

/** One row; `delay` says how long a new one waits its turn, null that it was already there. */
function ResultRow({ children, delay }: { children: ReactNode; delay: null | number }) {
  // Decided when the row first appears: it must not start over while it stays in the list.
  const [enters] = useState(delay);
  return (
    <li
      className={enters === null ? undefined : 'search-row-in'}
      style={enters === null ? undefined : { animationDelay: `${enters}ms` }}
    >
      {children}
    </li>
  );
}
