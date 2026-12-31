import { CircleHelp, Contrast, Menu, MessageSquare, Settings2, Share, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import { PLAY_STORE_URL } from '../../config';
import { useDismiss } from '../../hooks/useDismiss';
import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { hapticImpact } from '../../utils/haptics';
import { isNative } from '../../utils/platform';
import { shareCurrentView } from '../../utils/share';
import { GooglePlayIcon } from '../common/GooglePlayIcon';
import { ListRow } from '../common/List';
import { ThemePicker } from '../common/ThemePicker';

/** The map's menu: a button in the corner and, under it, a card like a stop's. */
export function AppMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const setOnboardingCompleted = useSettingsStore((s) => s.setOnboardingCompleted);
  const setOnboardingStep = useSettingsStore((s) => s.setOnboardingStep);

  const close = () => setIsOpen(false);
  useDismiss(isOpen, close);

  const handleShare = () => {
    trackEvent('share_opened', { placement: 'menu' });
    void shareCurrentView(t('app.title'), t('menu.shareText')).then((result) => {
      // The clipboard fallback (desktop web) shows nothing by itself.
      if (result === 'copied') {
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
      }
    });
    close();
  };

  return (
    <>
      {isOpen && (
        <div aria-hidden className="scrim fixed inset-0 z-[1999] cursor-pointer" onClick={close} />
      )}

      <button
        aria-expanded={isOpen}
        aria-label={t(isOpen ? 'menu.close' : 'menu.open')}
        className="map-button fixed top-[max(0.5rem,env(safe-area-inset-top))] right-[max(0.5rem,env(safe-area-inset-right))] z-[2000] sm:top-[max(1rem,env(safe-area-inset-top))] sm:right-[max(1rem,env(safe-area-inset-right))]"
        onClick={() => {
          hapticImpact('light');
          setIsOpen((open) => !open);
        }}
        type="button"
      >
        {isOpen ? (
          <X aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.75} />
        ) : (
          <Menu aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.75} />
        )}
      </button>

      {isOpen && (
        <nav
          aria-label={t('menu.open')}
          className="map-card fixed top-[calc(4rem+env(safe-area-inset-top))] right-2 left-2 z-[2000] max-h-[calc(100dvh-5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto sm:top-[calc(5rem+env(safe-area-inset-top))] sm:right-4 sm:left-auto sm:w-96"
          style={{ animation: 'modal-fade-in 0.16s ease-out' }}
        >
          <ListRow icon={Settings2} label={t('menu.settings')} onClick={close} to="/settings" />
          <ListRow icon={Contrast} label={t('settings.theme')}>
            <ThemePicker placement="menu" />
          </ListRow>
          <ListRow icon={Share} label={t('menu.share')} onClick={handleShare} />
          <ListRow
            icon={CircleHelp}
            label={t('menu.help')}
            onClick={() => {
              setOnboardingStep(0);
              setOnboardingCompleted('transit', false);
              close();
            }}
          />
          <ListRow
            icon={MessageSquare}
            label={t('menu.feedback')}
            onClick={() => {
              trackEvent('feedback_opened', { placement: 'menu' });
              // The form leads back to the map as it is now.
              startTransition(() => navigate('/feedback', { state: { from: pathname + search } }));
              close();
            }}
          />
          {!isNative() && (
            <ListRow
              href={PLAY_STORE_URL}
              icon={<GooglePlayIcon />}
              label={t('menu.android')}
              onClick={() => trackEvent('play_store_clicked', { placement: 'menu' })}
            />
          )}
        </nav>
      )}

      {linkCopied && (
        <div
          className="pointer-events-none fixed left-1/2 z-[2100] -translate-x-1/2 rounded-full bg-neutral px-4 py-2 text-sm font-semibold text-neutral-content shadow-[var(--float-shadow)]"
          role="status"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5rem)' }}
        >
          {t('menu.linkCopied')}
        </div>
      )}
    </>
  );
}
