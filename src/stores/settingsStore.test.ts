/**
 * Covers the persist migrations: what an existing install's saved settings turn
 * into when a newer build loads them.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { useSettingsStore } from './settingsStore';

const STORAGE_KEY = 'kreni-settings';

/** Loads `state` as if an older build had saved it at `version`. */
async function rehydrateFrom(version: number, state: Record<string, unknown>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, version }));
  await useSettingsStore.persist.rehydrate();
  return useSettingsStore.getState();
}

function savedSettings(): { state: Record<string, unknown>; version: number } {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
}

describe('settingsStore migrations', () => {
  beforeEach(() => {
    useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  });

  it.each([
    { provider: 'dark-matter', theme: 'dark' },
    { provider: 'positron', theme: 'light' },
  ])('drops the detailed map setting and keeps the $theme theme', async ({ provider, theme }) => {
    const state = await rehydrateFrom(12, {
      detailedMap: true,
      favouriteStopIds: ['106_1'],
      mapTileProvider: theme === 'dark' ? 'dark-matter' : 'osm',
      theme,
    });

    expect(state).not.toHaveProperty('detailedMap');
    expect(state.theme).toBe(theme);
    expect(state.mapTileProvider).toBe(provider);
    expect(state.favouriteStopIds).toEqual(['106_1']);

    const saved = savedSettings();
    expect(saved.version).toBe(13);
    expect(saved.state).not.toHaveProperty('detailedMap');
    expect(saved.state.mapTileProvider).toBe(provider);
  });

  it('still runs the earlier migrations for a very old install', async () => {
    const state = await rehydrateFrom(1, {
      cyclosmMapVariant: 'lite',
      detailedMap: true,
      mapTileProvider: 'dark-matter',
      theme: 'dark',
    });

    expect(state).not.toHaveProperty('detailedMap');
    expect(state.theme).toBe('light');
    expect(state.mapTileProvider).toBe('positron');
    expect(state.cyclosmMapVariant).toBe('full');
    expect(state.globalOnboardingCompleted).toBe(true);
    expect(state.reminders).toEqual([]);
  });
});
