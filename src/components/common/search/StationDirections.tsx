import { ChevronDown, ChevronRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../../utils/gtfs';

import { useStationDirections } from '../../../hooks/useStationDirections';
import { isNightRoute } from '../../../utils/nightLines';
import { routeBadgeColor } from '../../../utils/routeStyle';
import { getStopTypeIcons } from '../../../utils/searchUtils';
import { NightMoon } from '../NightMoon';

interface StationDirectionsProps {
  dataDir: string;
  onSelect: (platform: Stop) => void;
  platforms: Stop[];
  /** Every line of the station. */
  routes: Route[];
  routesById: Map<string, Route>;
  stationId: string;
  stopsById: Map<string, Stop>;
}

/** One platform: a card of its own, so a long list of destinations stays in one piece. */
const CARD =
  'mx-2 mb-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-xl bg-base-100 px-3 py-2.5 text-left';

/**
 * A station with several platforms: which way do you want to go? Every
 * platform lists the lines that leave from it, each beside the end of its run.
 */
export function StationDirections({
  dataDir,
  onSelect,
  platforms,
  routes,
  routesById,
  stationId,
  stopsById,
}: StationDirectionsProps) {
  const { t } = useTranslation();
  const [arrivalsOpen, setArrivalsOpen] = useState(false);
  const { arriving, departing, loading, others } = useStationDirections(
    stationId,
    platforms,
    routes,
    stopsById,
    routesById,
    dataDir
  );
  const count = departing.length + others.length;
  const bothKinds = departing.some((c) => c.tram) && departing.some((c) => !c.tram);

  return (
    <div
      aria-label={t('search.pickDirection')}
      className="mx-3 mb-3 overflow-hidden rounded-b-2xl bg-base-200 pb-1"
      role="group"
    >
      <div className="flex items-baseline gap-2 px-3.5 pb-2.5 pt-3">
        <h3 className="flex-1 text-[15px] font-bold">{t('search.pickDirection')}</h3>
        {!loading && count > 0 && (
          <span className="text-[13px] text-base-content/60">
            {t('search.platformCount', { count })}
          </span>
        )}
      </div>

      {loading &&
        [0, 1].map((k) => (
          <div className={CARD} key={k}>
            <div className="h-7 w-7 animate-pulse rounded-lg bg-base-300 motion-reduce:animate-none" />
            <div className="h-5 w-40 animate-pulse rounded bg-base-300 motion-reduce:animate-none" />
          </div>
        ))}

      {departing.map((choice, k) => (
        <div key={choice.stop.id}>
          {bothKinds && choice.tram !== departing[k - 1]?.tram && (
            <h4 className="px-3.5 pb-1.5 pt-1 text-[13px] font-semibold text-base-content/60">
              {t(choice.tram ? 'search.modeTram' : 'search.modeBus')}
            </h4>
          )}
          <PlatformButton onSelect={onSelect} stop={choice.stop} tram={choice.tram}>
            {/* A destination to a line, its lines at the end: the names form one column to read down. */}
            <span className="flex flex-col gap-1.5">
              {choice.directions.map((direction) => (
                <span
                  className="flex items-center gap-2"
                  key={`${direction.place}|${direction.loopVia ?? ''}`}
                >
                  <span className="min-w-0 flex-1 text-[15px] leading-tight">
                    {direction.loopVia
                      ? t('search.loopVia', { stop: direction.loopVia })
                      : direction.place}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <LineBadges routes={direction.routes} />
                  </span>
                </span>
              ))}
            </span>
          </PlatformButton>
        </div>
      ))}

      {others.map(({ routes: served, stop }) => (
        <PlatformButton key={stop.id} onSelect={onSelect} stop={stop} tram={stop.routeType !== 3}>
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[15px] leading-tight text-base-content/70">
              {t('search.platformCode', { code: stop.code })}
            </span>
            <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
              <LineBadges routes={served} />
            </span>
          </span>
        </PlatformButton>
      ))}

      {!loading && count === 0 && arriving.length === 0 && (
        <p className="px-3.5 pb-3 text-sm text-base-content/60">{t('search.noLinesForStop')}</p>
      )}

      {arriving.length > 0 && (
        <>
          <button
            aria-expanded={arrivalsOpen}
            className="flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left text-sm leading-snug text-base-content/60 hover:bg-base-300 active:bg-base-300"
            onClick={() => setArrivalsOpen(!arrivalsOpen)}
            type="button"
          >
            <span className="min-w-0 flex-1">
              {t('search.arrivalPlatforms', { count: arriving.length })}
            </span>
            <ChevronDown
              aria-hidden
              className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${arrivalsOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {arrivalsOpen &&
            arriving.map(({ routes: ending, stop }) => (
              <PlatformButton
                key={stop.id}
                onSelect={onSelect}
                stop={stop}
                tram={stop.routeType !== 3}
              >
                <span className="flex flex-wrap items-center gap-1">
                  <LineBadges routes={ending} />
                </span>
              </PlatformButton>
            ))}
        </>
      )}
    </div>
  );
}

function LineBadges({ routes }: { routes: Route[] }) {
  return routes.map((route) => (
    <span
      className="badge badge-sm shrink-0 font-bold text-mode-ink"
      key={route.id}
      style={{ backgroundColor: routeBadgeColor(route) }}
    >
      {route.shortName}
      {isNightRoute(route) && <NightMoon className="h-2.5 w-2.5" />}
    </span>
  ));
}

function PlatformButton({
  children,
  onSelect,
  stop,
  tram,
}: {
  children: ReactNode;
  onSelect: (platform: Stop) => void;
  stop: Stop;
  tram: boolean;
}) {
  const { color, Icon } = getStopTypeIcons(tram ? 0 : 3);
  return (
    <button
      className={`${CARD} min-h-12 hover:bg-base-300 active:bg-base-300`}
      onClick={() => onSelect(stop)}
      type="button"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-base-200">
        <Icon aria-hidden className="h-4 w-4" style={{ color }} />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-base-content/40" />
    </button>
  );
}
