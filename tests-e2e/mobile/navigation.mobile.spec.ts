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
    for (const section of ['Prikaz', 'Aplikacija', 'O aplikaciji']) {
      await expect(page.getByRole('heading', { level: 2, name: section })).toBeVisible();
    }
  });

  test('settings page has a back link to home', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.locator('a[href="/"]')).toBeVisible();
  });

  test('settings: deleting all data asks first', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('link', { name: 'Napredno' }).click();
    await page.getByRole('button', { name: 'Obriši sve podatke' }).click();
    await expect(page.getByRole('dialog', { name: 'Obrisati sve podatke?' })).toBeVisible();
    await page.getByRole('button', { name: 'Odustani' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('settings: tapping the back link navigates to home', async ({ page }) => {
    await page.goto('/settings');
    await page.locator('a[href="/"]').click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: /Pretraži linije/ })).toBeVisible();
  });
});
