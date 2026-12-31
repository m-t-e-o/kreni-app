import { useTranslation } from 'react-i18next';

/**
 * The way into the trip planner, and the one coloured control on the map. In
 * thumb reach on a phone, beside search on a wide screen. The mark is a ride: a
 * hollow stop to leave from, the line, and where it ends.
 */
export function PlanTripButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      className="flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-primary pl-3.5 pr-4 text-[15px] font-semibold text-primary-content shadow-xl ring-2 ring-base-100/40 transition-transform duration-150 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:scale-95 sm:h-14 sm:gap-3 sm:pl-5 sm:pr-6 sm:text-base"
      onClick={onClick}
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
      {t('search.planJourneyAsk')}
    </button>
  );
}
