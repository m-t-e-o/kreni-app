import { useTranslation } from 'react-i18next';

/**
 * The way into the trip planner, and the one solid button on the map. In
 * thumb reach on a phone, as tall as the notices it shares the line with; beside
 * search on a wide screen. The mark is a ride: a
 * hollow stop to leave from, the line, and where it ends.
 */
export function PlanTripButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-primary pl-3 pr-4 text-sm sm:h-12 sm:pl-3.5 sm:text-[15px] font-semibold text-primary-content shadow-[var(--float-shadow)] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:scale-95"
      onClick={onClick}
      type="button"
    >
      <svg
        aria-hidden
        className="h-6 w-9 shrink-0 max-[350px]:hidden"
        fill="none"
        viewBox="0 0 36 24"
      >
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
      {t('search.planJourneyAsk')}
    </button>
  );
}
