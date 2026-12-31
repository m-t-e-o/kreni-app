import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useInitialData } from '../../hooks/useInitialData';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { type CacheStats, clearPayloadCache, getCacheStats } from '../../stores/dataCache';
import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { formatBytes } from '../../utils/format';
import { isNative } from '../../utils/platform';
import { ConfirmSheet } from '../common/ConfirmSheet';
import { ListGroup, ListRow, SwitchRow } from '../common/List';
import { SettingsScreen } from './SettingsScreen';

export function AdvancedPage() {
  const { i18n, t } = useTranslation();
  const sandboxVisible = useSettingsStore((s) => s.sandboxVisible);
  const setSandboxVisible = useSettingsStore((s) => s.setSandboxVisible);
  const { feedVersion } = useInitialData();
  const { online } = useNetworkStatus();
  const [confirming, setConfirming] = useState(false);

  // Both the cache index and the browser's storage estimate are async, so the
  // figures land after the first paint rather than blocking it.
  const [stats, setStats] = useState<CacheStats | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getCacheStats().then((next) => {
      if (!cancelled) setStats(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const bytes = (n: number) => formatBytes(n, i18n.language);

  return (
    <SettingsScreen back="/settings" title={t('settings.advanced')}>
      <ListGroup label={t('settings.storageTitle')}>
        {/* What the browser counts against the app, map tiles included: the number
            people come here worried about. */}
        {stats?.originBytes != null && (
          <ListRow label={t('settings.totalStorage')} value={bytes(stats.originBytes)} />
        )}
        <ListRow label={t('settings.timetable')} value={stats ? bytes(stats.sizeBytes) : '…'} />
        <ListRow label={t('settings.entryCount')} value={stats ? stats.entryCount : '…'} />
        {feedVersion && <ListRow label={t('settings.gtfsVersion')} value={feedVersion} />}
      </ListGroup>

      <ListGroup>
        <SwitchRow
          checked={sandboxVisible}
          label={t('settings.diagnostics')}
          onChange={setSandboxVisible}
        />
        <ListRow
          // Offline there is nothing to replace the timetable with.
          disabled={!online}
          label={t('settings.refreshTimetable')}
          onClick={() => {
            trackEvent('cache_cleared');
            void clearPayloadCache().then(restart);
          }}
          sub={online ? undefined : t('settings.needsInternet')}
        />
      </ListGroup>

      <ListGroup>
        <ListRow
          label={t('settings.deleteAll')}
          onClick={() => setConfirming(true)}
          tone="danger"
        />
      </ListGroup>

      {confirming && (
        <ConfirmSheet
          body={t(isNative() ? 'settings.deleteAllBodyNative' : 'settings.deleteAllBody')}
          confirmLabel={t('settings.deleteAllConfirm')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            trackEvent('all_data_deleted');
            void deleteEverything().then(restart);
          }}
          title={t('settings.deleteAllTitle')}
        />
      )}
    </SettingsScreen>
  );
}

/** On the next start the app finds no reminders and no alert subscription, and
 *  cancels both with the system (`useReminderSync`, `useServiceAlertPushSync`). */
async function deleteEverything(): Promise<void> {
  localStorage.clear();
  const dropTiles =
    typeof caches === 'undefined'
      ? Promise.resolve()
      : caches
          .keys()
          .then((names) => Promise.all(names.map((name) => caches.delete(name))))
          .catch(() => {});
  await Promise.all([clearPayloadCache(), dropTiles]);
}

/** To the map, and not back here: the app reloads into an empty cache. */
function restart() {
  window.location.href = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/`;
}
