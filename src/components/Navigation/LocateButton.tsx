import { LocateFixed } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useNavigationStore } from '../../stores/navigationStore';
import { hapticImpact } from '../../utils/haptics';

/** Green while it follows you, like your dot on the map. */
export function LocateButton() {
  const { t } = useTranslation();
  const isTracking = useNavigationStore((s) => s.isTracking);
  const locating = useNavigationStore((s) => s.locating);
  const onLocateClick = useNavigationStore((s) => s.onLocateClick);
  const onLocateWhileTracking = useNavigationStore((s) => s.onLocateWhileTracking);

  if (!onLocateClick) return null;

  return (
    <button
      className="map-button"
      disabled={locating}
      onClick={() => {
        hapticImpact('medium');
        onLocateClick();
      }}
      title={t(isTracking && !onLocateWhileTracking ? 'menu.stopTracking' : 'menu.locate')}
      type="button"
    >
      {locating ? (
        <span className="loading loading-spinner loading-sm" />
      ) : (
        <LocateFixed
          aria-hidden
          className={`h-[22px] w-[22px] ${isTracking ? 'text-success' : ''}`}
          strokeWidth={isTracking ? 2.25 : 1.75}
        />
      )}
    </button>
  );
}
