import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import { ScreenHeader } from '../components/common/ScreenHeader';
import { getTallyFeedbackEmbedSrc, TALLY_FEEDBACK_FORM_ID } from '../config';
import { useAndroidBackButton } from '../hooks/useAndroidBackButton';
import { useDismiss } from '../hooks/useDismiss';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useSettingsStore } from '../stores/settingsStore';

/**
 * The feedback form, made in Tally and shown in a frame.
 *
 * Tally keeps one set of colours per form, light text for a dark page, and the
 * frame's insides are out of reach of our styles. So the frame is transparent,
 * drained of colour, and turned to its negative in the light theme.
 */
export function TallyFeedbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLocation();
  const theme = useSettingsStore((s) => s.theme);
  const { online } = useNetworkStatus();
  const [loaded, setLoaded] = useState(false);

  // The map as it was left, or just the map for a visitor from a link. Not a step
  // back in history: the form adds steps of its own there.
  const back = (state as null | { from?: string })?.from ?? '/';
  useAndroidBackButton();
  useDismiss(true, () => navigate(back, { replace: true }));

  const problem = !TALLY_FEEDBACK_FORM_ID
    ? t('feedbackPage.unconfigured')
    : !online && !loaded
      ? t('settings.needsInternet')
      : null;

  return (
    <div className="flex h-svh flex-col bg-page text-base-content">
      <ScreenHeader back={back} replace title={t('menu.feedback')} />
      {problem ? (
        <p className="mx-auto w-full max-w-xl px-4 pt-6 text-quiet">{problem}</p>
      ) : (
        <div className="relative mx-auto min-h-0 w-full max-w-xl flex-1 px-2 pt-4 pb-[env(safe-area-inset-bottom)]">
          {!loaded && (
            <span className="loading loading-spinner absolute top-10 left-1/2 -translate-x-1/2 text-quiet" />
          )}
          <iframe
            className={`h-full w-full border-0 transition-opacity duration-200 ${loaded ? '' : 'opacity-0'}`}
            onLoad={() => setLoaded(true)}
            src={getTallyFeedbackEmbedSrc(TALLY_FEEDBACK_FORM_ID)}
            style={{
              // A frame whose scheme differs from the page's gets a solid white backdrop.
              colorScheme: 'light',
              filter: theme === 'dark' ? 'grayscale(1)' : 'grayscale(1) invert(1)',
            }}
            title={t('menu.feedback')}
          />
        </div>
      )}
    </div>
  );
}
