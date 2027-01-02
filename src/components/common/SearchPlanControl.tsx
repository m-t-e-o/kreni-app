import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface SearchPlanControlProps {
  onPlan: () => void;
  onSearch: () => void;
}

/**
 * Search and the trip planner as one control in the map's corner: the search
 * button, drawn out into a second half that opens the planner. Its mark is a
 * ride: a hollow stop to leave from, the line, and where it ends.
 */
export function SearchPlanControl({ onPlan, onSearch }: SearchPlanControlProps) {
  const { t } = useTranslation();
  return (
    <div
      className="flex h-12 shrink-0 overflow-hidden rounded-full border border-base-300 bg-base-100 text-base-content shadow-[var(--float-shadow)]"
      role="group"
    >
      <button
        aria-label={t('search.barPlaceholderLines')}
        className="flex h-full w-12 items-center justify-center pl-0.5 hover:bg-base-200 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary active:bg-base-200"
        onClick={onSearch}
        type="button"
      >
        <Search aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.75} />
      </button>
      <button
        className="flex h-full items-center gap-2 whitespace-nowrap border-l border-base-300 pl-3 pr-4 text-[15px] font-semibold hover:bg-base-200 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary active:bg-base-200 max-[350px]:pr-3.5"
        onClick={onPlan}
        type="button"
      >
        <svg aria-hidden className="h-6 w-9 shrink-0" fill="none" viewBox="0 0 36 24">
          <path
            d="M9 17h7c5 0 4-10 9-10h2"
            opacity="0.55"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.5"
          />
          <path
            className="plan-trip-light"
            d="M9 17h7c5 0 4-10 9-10h2"
            pathLength="100"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="3.5"
          />
          <circle cx="5.5" cy="17" r="3.5" stroke="currentColor" strokeWidth="2.5" />
          <circle className="plan-trip-end" cx="30" cy="7" fill="currentColor" r="4.5" />
        </svg>
        <span className="max-[350px]:hidden">{t('search.planJourneyShort')}</span>
        <span className="sr-only">{t('search.planJourney')}</span>
      </button>
    </div>
  );
}
