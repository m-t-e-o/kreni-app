import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSettingsStore } from '../../stores/settingsStore';
import { disableServiceAlertPush, enableServiceAlertPush } from '../../utils/push';
import { SwitchRow } from '../common/List';

/**
 * Opt-in to service-alert pushes. Native-only: the caller gates on `isNative()`.
 *
 * The store flag is set from the *result* of the subscribe rather than from the
 * switch, so it can never sit in a state FCM does not actually hold: a declined
 * permission or a build without a Firebase config leaves it off and shows why.
 */
export function ServiceAlertPushRow() {
  const { t } = useTranslation();
  const enabled = useSettingsStore((s) => s.serviceAlertPush);
  const setServiceAlertPush = useSettingsStore((s) => s.setServiceAlertPush);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'denied' | 'unavailable' | null>(null);

  const onChange = (checked: boolean) => {
    setBusy(true);
    setProblem(null);

    void (async () => {
      try {
        if (!checked) {
          await disableServiceAlertPush();
          setServiceAlertPush(false);
          return;
        }

        const result = await enableServiceAlertPush(
          t('push.channelName'),
          t('push.channelDescription')
        );
        setServiceAlertPush(result === 'enabled');
        if (result !== 'enabled') setProblem(result);
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <SwitchRow
      checked={enabled}
      disabled={busy}
      label={t('push.title')}
      onChange={onChange}
      sub={problem ? t(`push.${problem}`) : undefined}
    />
  );
}
