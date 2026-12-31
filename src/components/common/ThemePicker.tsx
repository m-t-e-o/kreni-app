import { useTranslation } from 'react-i18next';

import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { hapticImpact } from '../../utils/haptics';
import { Segmented } from './List';

/** Light or dark, in the menu and in settings. */
export function ThemePicker({ placement }: { placement: 'menu' | 'settings' }) {
  const { t } = useTranslation();
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);

  return (
    <Segmented
      label={t('settings.theme')}
      onChange={(next) => {
        if (next === theme) return;
        hapticImpact('light');
        trackEvent('theme_changed', { placement, theme: next });
        setTheme(next);
      }}
      options={[
        { text: t('settings.themeLight'), value: 'light' },
        { text: t('settings.themeDark'), value: 'dark' },
      ]}
      value={theme}
    />
  );
}
