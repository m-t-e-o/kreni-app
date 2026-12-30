import { Bike } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Bikes to rent at a stop, as a quiet note in a list of stops. Nothing when there are none. */
export function BikesAtStop({ count }: { count: number | undefined }) {
  const { t } = useTranslation();
  if (!count) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-normal tabular-nums text-base-content/60">
      <span className="sr-only">{t('cyclingMode.favouriteNextbikeRentableBikes', { count })}</span>
      <span aria-hidden>{count}</span>
      <Bike aria-hidden className="w-3.5 h-3.5" />
    </span>
  );
}
