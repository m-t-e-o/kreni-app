import { Bike, MapPin } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Route, Stop } from '../../../utils/gtfs';
import type { SearchShortcut } from '../../../utils/searchUtils';

import { RouteBadge } from '../RouteBadge';
import { TramMap } from './TramMap';

interface SearchStartProps {
  /** Offers the Bajs stations; only where the bike layer is on. */
  onOpenBikes?: () => void;
  onSelectRoute: (route: Route) => void;
  onSelectStop: (stop: Stop) => void;
  shortcuts: SearchShortcut[];
}

/** Below the shortcuts, and between them and the last of the picture. */
const EDGE_SPACE = 16;

/** The search screen before anything is typed: the tram map and a few shortcuts. */
export function SearchStart({
  onOpenBikes,
  onSelectRoute,
  onSelectStop,
  shortcuts,
}: SearchStartProps) {
  const { t } = useTranslation();
  const hasShortcuts = shortcuts.length > 0 || !!onOpenBikes;
  // The picture fades out above the shortcuts, however many rows they take.
  const shortcutsRef = useRef<HTMLDivElement>(null);
  const [shortcutsHeight, setShortcutsHeight] = useState(0);
  useLayoutEffect(() => {
    const group = shortcutsRef.current;
    if (!group) return setShortcutsHeight(0);
    const measure = () => setShortcutsHeight(group.offsetHeight);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(group);
    return () => resize.disconnect();
  }, [hasShortcuts]);
  const chip =
    'inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-base-200 pl-3 pr-4 text-[15px] font-semibold active:bg-base-300';

  return (
    <div className="relative flex h-[min(22rem,42dvh)] min-h-56 flex-col justify-end overflow-hidden px-4 pb-4">
      <TramMap bottomSpace={shortcutsHeight ? shortcutsHeight + 2 * EDGE_SPACE : EDGE_SPACE} />
      {hasShortcuts && (
        <div
          aria-label={t('search.shortcuts')}
          className="relative flex max-h-[6.25rem] flex-wrap justify-center gap-2 overflow-hidden"
          ref={shortcutsRef}
          role="group"
        >
          {shortcuts.map((shortcut) =>
            shortcut.type === 'route' ? (
              <button
                aria-label={t('search.openLine', { line: shortcut.data.shortName })}
                className="inline-flex h-11 items-center"
                key={`route:${shortcut.data.id}`}
                onClick={() => onSelectRoute(shortcut.data)}
                type="button"
              >
                <RouteBadge
                  className="h-9 rounded-full px-3 text-[15px]"
                  icon
                  route={shortcut.data}
                />
              </button>
            ) : (
              <button
                className={chip}
                key={`stop:${shortcut.data.id}`}
                onClick={() => onSelectStop(shortcut.data)}
                type="button"
              >
                <MapPin aria-hidden className="h-4 w-4 shrink-0 text-base-content/50" />
                <span className="truncate">{shortcut.data.name}</span>
              </button>
            )
          )}
          {onOpenBikes && (
            <button className={chip} onClick={onOpenBikes} type="button">
              <Bike aria-hidden className="h-4 w-4 shrink-0 text-base-content/50" />
              {t('search.tabs.bikes')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
