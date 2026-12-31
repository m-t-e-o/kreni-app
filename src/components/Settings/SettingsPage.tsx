import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PLAY_STORE_URL } from '../../config';
import { useInitialData } from '../../hooks/useInitialData';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { getCurrentLanguage, setLanguage } from '../../i18n';
import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { formatGtfsDate } from '../../utils/format';
import { isNative } from '../../utils/platform';
import { ChangelogModal } from '../common/ChangelogModal';
import { GooglePlayIcon } from '../common/GooglePlayIcon';
import { ListGroup, ListRow, RowChevron, Segmented, SwitchRow } from '../common/List';
import { ThemePicker } from '../common/ThemePicker';
import { ServiceAlertPushRow } from './ServiceAlertPushRow';
import { SettingsScreen } from './SettingsScreen';

const LANGUAGES = [
  { name: 'Hrvatski', text: 'HR', value: 'hr' },
  { name: 'English', text: 'EN', value: 'en' },
  { name: 'Deutsch', text: 'DE', value: 'de' },
] as const;

export function SettingsPage() {
  const { t } = useTranslation();
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const showBikes = useSettingsStore((s) => s.showBikesOnTransitMap);
  const setShowBikes = useSettingsStore((s) => s.setShowBikesOnTransitMap);
  const remindersOn = useSettingsStore((s) => s.reminders.filter((r) => r.enabled).length);
  const { canInstall, install } = usePWAInstall();
  const { feedStartDate } = useInitialData();

  return (
    <SettingsScreen back="/" title={t('settings.title')}>
      <ListGroup label={t('settings.displayTitle')}>
        <ListRow label={t('settings.languageTitle')}>
          <Segmented
            label={t('settings.languageTitle')}
            onChange={setLanguage}
            options={LANGUAGES}
            value={getCurrentLanguage()}
          />
        </ListRow>
        <ListRow label={t('settings.theme')}>
          <ThemePicker placement="settings" />
        </ListRow>
        <SwitchRow checked={showBikes} label={t('settings.bikesOnMap')} onChange={setShowBikes} />
      </ListGroup>

      {isNative() ? (
        <ListGroup label={t('settings.notificationsTitle')}>
          <ServiceAlertPushRow />
          <ListRow
            label={t('reminders.title')}
            to="/settings/reminders"
            value={
              remindersOn > 0
                ? t('settings.remindersOn', { count: remindersOn })
                : t('settings.remindersNone')
            }
          />
        </ListGroup>
      ) : (
        <ListGroup label={t('settings.appTitle')}>
          <ListRow
            href={PLAY_STORE_URL}
            label={t('menu.android')}
            onClick={() => trackEvent('play_store_clicked', { placement: 'settings' })}
            sub={t('settings.androidHint')}
            trailing={<GooglePlayIcon className="h-6 w-6" />}
          />
          {canInstall && (
            <ListRow
              label={t('settings.install')}
              onClick={() => {
                trackEvent('pwa_install_prompted', { placement: 'settings' });
                void install();
              }}
            />
          )}
        </ListGroup>
      )}

      <ListGroup label={t('settings.aboutTitle')}>
        <ListRow
          label={t('settings.changelog')}
          onClick={() => setIsChangelogOpen(true)}
          trailing={<RowChevron />}
          value={__APP_VERSION__}
        />
        <ListRow label={t('settings.privacy')} to="/privacy" />
        <ListRow label={t('settings.sources')} to="/settings/sources" />
        <ListRow href="https://github.com/m-t-e-o/kreni-app" label={t('settings.sourceCode')} />
        <ListRow
          href="mailto:contact@kreni.app"
          label={t('settings.contact')}
          trailing={null}
          value="contact@kreni.app"
        />
      </ListGroup>

      <ListGroup>
        <ListRow label={t('settings.advanced')} to="/settings/advanced" />
      </ListGroup>

      <p className="flex justify-center gap-3 text-[13px] text-quiet">
        {feedStartDate && (
          <span>{t('settings.timetableFrom', { date: formatGtfsDate(feedStartDate) })}</span>
        )}
        <a
          className="underline underline-offset-2 hover:text-base-content"
          href="https://mteo.dev/"
          rel="noopener noreferrer"
          target="_blank"
        >
          mteo.dev
        </a>
      </p>

      <ChangelogModal isOpen={isChangelogOpen} onClose={() => setIsChangelogOpen(false)} />
    </SettingsScreen>
  );
}
