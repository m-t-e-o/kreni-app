import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSettingsStore } from '../../stores/settingsStore';
import { GlobalWelcomeWizard } from './GlobalWelcomeWizard';

const native = vi.hoisted(() => ({ current: false }));
vi.mock('../../utils/platform', async (original) => ({
  ...(await original<typeof import('../../utils/platform')>()),
  isNative: () => native.current,
}));

const container = document.body.appendChild(document.createElement('div'));
let root: ReturnType<typeof createRoot>;

const open = async (isNative: boolean) => {
  native.current = isNative;
  useSettingsStore.setState({ globalOnboardingCompleted: false });
  root = createRoot(container);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <GlobalWelcomeWizard />
      </MemoryRouter>
    )
  );
  expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  return container.querySelector('a[href*="play.google.com"]');
};

afterEach(() => act(async () => root.unmount()));

describe('Google Play link in the welcome wizard', () => {
  it('is offered on the web', async () => {
    expect(await open(false)).not.toBeNull();
  });

  it('is left out inside the Android app', async () => {
    expect(await open(true)).toBeNull();
  });
});

describe('Welcome hero', () => {
  it('opens the app at once when the city cannot be drawn', async () => {
    await open(false);
    expect(container.querySelector('img[src*="city-still"]')).not.toBeNull();
    const enter = container.querySelector<HTMLButtonElement>('h1 ~ div button');
    await act(async () => enter?.click());
    expect(useSettingsStore.getState().globalOnboardingCompleted).toBe(true);
  });
});
