import { useSyncExternalStore } from 'react';

import { trackEvent } from '../utils/analytics';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/*
 * The browser announces once, soon after the page loads, that the app can be
 * installed. That is long before anyone opens settings, so it is kept from the start.
 */
let offer: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: BeforeInstallPromptEvent | null) {
  offer = next;
  listeners.forEach((notify) => notify());
}

window.addEventListener('beforeinstallprompt', (e) => setOffer(e as BeforeInstallPromptEvent));
window.addEventListener('appinstalled', () => {
  setOffer(null);
  // Also comes from the browser's own install button, and never for a refusal.
  trackEvent('pwa_installed');
});

/** Lets settings offer the browser's own "install this app" dialog. */
export function usePWAInstall() {
  const current = useSyncExternalStore(subscribe, () => offer);

  const install = async () => {
    if (!current) return;
    // One offer opens the dialog once, whatever the answer.
    setOffer(null);
    await current.prompt();
    const { outcome } = await current.userChoice;
    trackEvent('pwa_install_outcome', { outcome });
  };

  return { canInstall: !!current, install };
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}
