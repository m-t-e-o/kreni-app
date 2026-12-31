import { Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import { getCurrentLanguage, setLanguage } from '../../i18n';
import { useSettingsStore } from '../../stores/settingsStore';
import { trackEvent } from '../../utils/analytics';
import { type CityScene, DIVE_MS, startCityScene } from '../../utils/cityScene';
import { isNative } from '../../utils/platform';
import { isPublicPagePath } from '../../utils/publicPages';

// ─── Static config ─────────────────────────────────────────────────────────────

const LANGUAGES = [
  ['hr', 'HR'],
  ['en', 'EN'],
  ['de', 'DE'],
] as const;

export function GlobalWelcomeWizard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const globalOnboardingCompleted = useSettingsStore((s) => s.globalOnboardingCompleted);
  const setGlobalOnboardingCompleted = useSettingsStore((s) => s.setGlobalOnboardingCompleted);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);

  const currentLang = getCurrentLanguage();

  const finish = () => {
    setGlobalOnboardingCompleted(true);
    // A shared or searched link names what the visitor came for: `/?stop=…` and
    // `/stanica/…` have to survive onboarding, or it opens on an empty map.
    if (pathname !== '/' && !isPublicPagePath(pathname)) navigate('/');
  };

  // Esc skips the whole flow.
  useEffect(() => {
    if (globalOnboardingCompleted) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalOnboardingCompleted, pathname]);

  if (globalOnboardingCompleted) return null;

  return (
    <div
      aria-label={t('onboarding.welcomeTitle')}
      aria-modal="true"
      className="fixed inset-0 z-[9999] overflow-y-auto overscroll-contain bg-base-100 text-base-content"
      role="dialog"
    >
      {/* ── Floating header: language · theme · skip ── */}
      {/* The status bar icons stay light, so keep the hero's colour behind them. */}
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] bg-[var(--welcome-field)]"
      />
      <header className="fixed inset-x-0 top-0 z-20 flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-8">
        <div className="flex items-center gap-2">
          <div
            aria-label={t('settings.languageTitle')}
            className="inline-flex rounded-full bg-[var(--welcome-chip)] p-0.5"
            role="group"
          >
            {LANGUAGES.map(([lng, label]) => (
              <button
                aria-label={label}
                aria-pressed={currentLang === lng}
                className={[
                  'flex h-8 min-w-9 items-center justify-center rounded-full px-3 text-xs font-semibold transition-colors',
                  currentLang === lng
                    ? 'bg-white text-[var(--welcome-field)]'
                    : 'text-white/80 hover:text-white',
                ].join(' ')}
                key={lng}
                onClick={() => setLanguage(lng)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            aria-label={t('onboarding.themeTitle')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--welcome-chip)] text-white/90 transition-colors hover:text-white"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            type="button"
          >
            {theme === 'dark' ? (
              <Moon className="h-[18px] w-[18px]" />
            ) : (
              <Sun className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>

        <button
          className="rounded-full bg-[var(--welcome-chip)] px-4 py-2 text-sm font-semibold text-white/90 transition-colors hover:text-white"
          onClick={finish}
          type="button"
        >
          {t('onboarding.skip', 'Skip')}
        </button>
      </header>

      <CityHero onEnter={finish} theme={theme} />
    </div>
  );
}

/**
 * Zagreb drawn by the recorded movement of its trams and buses. Entering the
 * app dives into the picture; without motion or WebGL it is a still image.
 */
function CityHero({ onEnter, theme }: { onEnter: () => void; theme: 'dark' | 'light' }) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const themeRef = useRef(theme);
  const [unavailable, setUnavailable] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const reduced = usePrefersReducedMotion();
  const title = t('onboarding.welcomeTitle');

  useEffect(() => {
    // Ready for Enter, but without a focus ring nobody asked for.
    ctaRef.current?.focus({ focusVisible: false } as FocusOptions);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const abort = new AbortController();
    void startCityScene(canvas, {
      onLost: () => setUnavailable(true),
      signal: abort.signal,
      still: reduced,
      theme: themeRef.current,
    }).then((scene) => {
      if (abort.signal.aborted) scene?.destroy();
      else if (scene) sceneRef.current = scene;
      else setUnavailable(true);
    });
    return () => {
      abort.abort();
      sceneRef.current?.destroy();
      sceneRef.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    themeRef.current = theme;
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onEnter, DIVE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const enter = () => {
    if (reduced || unavailable || !sceneRef.current) {
      onEnter();
      return;
    }
    sceneRef.current.dive();
    setLeaving(true);
  };

  return (
    <section className="relative h-svh min-h-[330px] w-full overflow-hidden bg-[var(--welcome-field)] text-white">
      {unavailable ? (
        <img
          alt=""
          className="absolute inset-x-0 top-0 h-[68%] w-full object-cover object-[80%_50%] landscape:h-full landscape:object-center"
          src="/onboarding_new/city-still.webp"
        />
      ) : (
        <canvas
          aria-hidden
          className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
          ref={canvasRef}
        />
      )}
      <div
        aria-hidden
        className={`welcome-calm pointer-events-none absolute inset-0 transition-opacity duration-300 ${leaving ? 'opacity-0' : ''}`}
      />

      <div
        className={`pointer-events-none absolute inset-x-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] transition-opacity duration-300 sm:inset-x-8 lg:inset-x-14 lg:bottom-13 ${leaving ? 'opacity-0' : ''}`}
      >
        <h1 className="-ml-[0.04em] text-balance text-[clamp(3.1rem,15.5vw,5.4rem)] leading-[0.9] font-extrabold tracking-[-0.05em] landscape:max-w-[8.4em] lg:text-[clamp(5.5rem,10.2vw,10.5rem)] [@media(max-height:500px)]:text-[3.2rem]">
          {title.replace('?!', '')}
          {title.endsWith('?!') && (
            <span className="ml-[0.1em] text-[0.56em] tracking-[-0.02em]">?!</span>
          )}
        </h1>
        <p className="mt-6 max-w-[34ch] text-[1.06rem] leading-snug text-white/80 lg:mt-8 lg:text-xl">
          {t('onboarding.welcomeBody')}
        </p>
        <div className="pointer-events-auto mt-6 flex w-fit flex-wrap items-center gap-x-6 gap-y-2">
          <button
            className="h-14 rounded-full outline-offset-4 outline-white focus-visible:outline-2 bg-white px-8 text-[1.06rem] font-bold text-[#1423c9] transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none dark:text-[#0a1040]"
            disabled={leaving}
            onClick={enter}
            ref={ctaRef}
            type="button"
          >
            {t('common.enterApp')}
          </button>
          <PlayStoreLink />
        </div>
      </div>

      {/* Fades to the app's own background, so the map does not cut in. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-base-100 transition-opacity delay-600 duration-400 ${leaving ? 'opacity-100' : 'opacity-0'}`}
      />
    </section>
  );
}

/** Google Play link for web visitors; the Android app shows this wizard too, without it. */
function PlayStoreLink() {
  const { t } = useTranslation();
  if (isNative()) return null;
  return (
    <a
      className="inline-flex h-12 items-center gap-2.5 text-[0.95rem] font-semibold text-white underline-offset-4 hover:underline"
      href="https://play.google.com/store/apps/details?id=app.kreni"
      onClick={() => trackEvent('play_store_clicked', { placement: 'welcome_wizard' })}
      rel="noopener noreferrer"
      target="_blank"
    >
      <svg aria-hidden className="h-5 w-5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
        <path d="M1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924z" />
        <path d="M13.544 10.989l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973z" />
        <path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594z" />
        <path d="M13.544 13.056l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z" />
      </svg>
      {t('onboarding.getOnGooglePlay')}
    </a>
  );
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return reduced;
}
