/**
 * Mobile navigation tests — Pixel 5 (393×851, touch)
 *
 * Checks that the map and the settings page load correctly on a
 * mobile viewport.
 */

import { expect, test } from '../fixtures';

test.describe('mobile navigation', () => {
  test('home route (/) shows the transport app shell', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /Pretraži linije/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Moja lokacija' })).toBeVisible();
  });
});

test.describe('mobile settings', () => {
  test('settings page shows Postavke heading', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Postavke' })).toBeVisible();
  });

  test('settings page shows all section headings', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 2, name: 'Izgled' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Karta' })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Podaci i predmemorija' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'O aplikaciji' })).toBeVisible();
  });

  test('settings page has a back link to home', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.locator('a[href="/"]')).toBeVisible();
  });

  test('settings: clear cache button is present', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('button', { name: 'Obriši predmemoriju' })).toBeVisible();
  });

  test('settings: show intro button is present', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('button', { name: 'Prikaži uvod ponovno' })).toBeVisible();
  });

  test('settings: tapping the back link navigates to home', async ({ page }) => {
    await page.goto('/settings');
    await page.locator('a[href="/"]').click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: /Pretraži linije/ })).toBeVisible();
  });
});
