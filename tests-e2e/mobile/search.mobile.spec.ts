/**
 * Mobile search modal tests — Pixel 5 (393×851, touch)
 *
 * Verifies that the search modal opens correctly on mobile, lists nothing
 * before typing, finds lines and stations from one field, and that selecting
 * a route sets the URL parameter.
 */

import { expect, test } from '../fixtures';

const openSearch = async (page: import('@playwright/test').Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pretraži linije/ }).click();
  return page.getByRole('dialog', { name: 'Pretraži' });
};

test.describe('mobile search modal', () => {
  test('tapping "Pretraži linije..." opens the search modal', async ({ page }) => {
    const search = await openSearch(page);
    await expect(search).toBeVisible();
    await expect(search.getByPlaceholder('Npr. 14, Kvatrić ili Rebro')).toBeVisible();
  });

  test('search modal lists nothing until something is typed', async ({ page }) => {
    const search = await openSearch(page);
    await expect(search.getByRole('listitem')).toHaveCount(0);
  });

  test('typing a number lists the lines that start with it', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('17');
    await expect(search.getByRole('button', { name: /17 Prečko/ })).toBeVisible();
  });

  test('typing a name lists stations', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('kvatric');
    await expect(search.getByRole('listitem').first()).toContainText('Kvaternikov trg');
  });

  test('tapping a route closes the modal and sets the route URL param', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('1');
    await search.getByRole('button', { name: /1 Zap\.kol\./ }).click();
    await expect(page.getByRole('heading', { level: 3, name: /Zap\.kol\./ })).toBeVisible();
    await expect(page).toHaveURL(/[?&]route=1/);
  });
});
