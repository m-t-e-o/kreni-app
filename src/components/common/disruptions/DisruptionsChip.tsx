/**
 * Compound trigger chip: two independently-tappable segments (alerts | closures)
 * sharing one shell with a divider. Each segment opens the modal on its own tab.
 * An empty feed collapses its segment; when both are empty nothing renders.
 */

import { AlertTriangle, Construction } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { DisruptionTab } from './DisruptionsModal';

interface DisruptionsChipProps {
  alertsCount: number;
  closuresCount: number;
  hasPastAlerts?: boolean;
  onOpen: (tab: DisruptionTab) => void;
}

export function DisruptionsChip({
  alertsCount,
  closuresCount,
  hasPastAlerts = false,
  onOpen,
}: DisruptionsChipProps) {
  const { t } = useTranslation();

  const showAlerts = alertsCount > 0 || hasPastAlerts;
  const showClosures = closuresCount > 0;
  if (!showAlerts && !showClosures) return null;

  return (
    <div className="map-card flex h-11 overflow-hidden !rounded-full text-sm font-medium">
      {showAlerts && (
        <button
          aria-label={
            alertsCount > 0
              ? t('disruptions.chipAlertsAria', { count: alertsCount })
              : t('disruptions.pastNotices')
          }
          // Fixed colour. This used to flip to text-error whenever the selected
          // route had an alert, so the same feed made the chip change colour as
          // you tapped around the map.
          className="flex items-center gap-2 px-3 sm:px-3.5 cursor-pointer transition-colors hover:bg-base-200"
          onClick={() => onOpen('alerts')}
          type="button"
        >
          <AlertTriangle
            aria-hidden
            className="h-[18px] w-[18px] shrink-0 text-[#92560a] dark:text-mark-amber"
          />
          {alertsCount > 0
            ? t('serviceAlerts.count', { count: alertsCount })
            : t('disruptions.pastNotices')}
        </button>
      )}

      {showAlerts && showClosures && <span aria-hidden className="w-px self-stretch bg-base-300" />}

      {showClosures && (
        <button
          aria-label={t('disruptions.chipClosuresAria', { count: closuresCount })}
          className="flex items-center gap-2 px-3 sm:px-3.5 cursor-pointer transition-colors hover:bg-base-200"
          onClick={() => onOpen('closures')}
          type="button"
        >
          <Construction aria-hidden className="h-[18px] w-[18px] shrink-0 text-error" />
          {/* Bare count: the closure list runs to dozens of entries and the
              spelled-out label ("27 zatvorenih cesta") dominated the chip. The
              icon carries the meaning; the aria-label keeps it for screen readers. */}
          {closuresCount}
        </button>
      )}
    </div>
  );
}
