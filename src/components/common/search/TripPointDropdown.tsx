import { LocateFixed } from 'lucide-react';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import type { TripEndPoint } from '../../../utils/tripPlan';
import type {
  NamedTripPoint,
  TripPoint,
  TripPointIndex,
  TripPointMatch,
} from '../../../utils/tripPoints';

import { tripPointKey } from '../../../utils/tripPlan';
import { sharedNames } from '../../../utils/tripPoints';
import { TripPointRow } from './TripPointRow';

interface TripPointDropdownProps {
  districts: TripPointIndex['districts'];
  inputRef: React.RefObject<HTMLInputElement | null>;
  isOpen: boolean;
  onPickLocation: () => void;
  onSelect: (point: TripPoint) => void;
  query: string;
  recentPoints: TripEndPoint[];
  results: { hasMore: boolean; matches: TripPointMatch[] };
}

/** Under a field: what the text finds or, before typing, the shortcuts to a stop. */
export function TripPointDropdown({
  districts,
  inputRef,
  isOpen,
  onPickLocation,
  onSelect,
  query,
  recentPoints,
  results,
}: TripPointDropdownProps) {
  const { t } = useTranslation();
  const [rect, setRect] = useState<null | { left: number; top: number; width: number }>(null);

  useLayoutEffect(() => {
    if (!isOpen || !inputRef.current) {
      setRect(null);
      return;
    }
    // As wide as the whole field, not only the text in it.
    const field = inputRef.current.closest('label') ?? inputRef.current;
    const { bottom, left, width } = field.getBoundingClientRect();
    setRect({ left, top: bottom + 4, width });
  }, [isOpen, inputRef]);

  if (!isOpen || !rect) return null;

  const recents = recentPoints.filter((point) => point.kind !== 'location');
  const alike = sharedNames(query.trim() ? results.matches.map((m) => m.point) : recents);
  const row = (point: NamedTripPoint, key: string, alias?: string) => (
    <TripPointRow
      alias={alias}
      key={key}
      onSelect={onSelect}
      point={point}
      sharesName={alike.has(point)}
    />
  );

  return createPortal(
    <div
      className="fixed z-[3100] overflow-y-auto overscroll-contain rounded-xl border border-base-300 bg-base-100 shadow-lg"
      // Scrolling the list or a tap between rows must not close it with the keyboard.
      onMouseDown={(e) => e.preventDefault()}
      style={{
        left: rect.left,
        maxHeight: `min(320px, calc(100dvh - ${rect.top + 12}px))`,
        top: rect.top,
        width: rect.width,
      }}
    >
      {query.trim() ? (
        results.matches.length === 0 ? (
          <p className="px-4 py-3 text-center text-sm text-base-content/60">
            {t('search.emptyNoResults')}
          </p>
        ) : (
          <>
            {results.matches.map(({ alias, point }, i) => row(point, `${point.kind}-${i}`, alias))}
            {results.hasMore && (
              <p className="px-4 py-2 text-center text-xs text-base-content/60">
                {t('search.listFirst20Hint')}
              </p>
            )}
          </>
        )
      ) : (
        <>
          <button
            className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium transition-colors hover:bg-base-200 active:bg-base-300"
            onClick={onPickLocation}
            type="button"
          >
            <LocateFixed aria-hidden className="h-4 w-4 shrink-0 text-primary" />
            <span className="flex-1">{t('tripPoints.myLocation')}</span>
          </button>
          {recents.length > 0 && <Heading>{t('tripPoints.recent')}</Heading>}
          {recents.map((point) => row(point, tripPointKey(point)))}
          {districts.length > 0 && <Heading>{t('tripPoints.byDistrict')}</Heading>}
          {districts.map(({ point }) => row(point, point.name))}
        </>
      )}
    </div>,
    document.body
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <p className="px-4 pb-1 pt-3 text-xs text-base-content/60">{children}</p>;
}
