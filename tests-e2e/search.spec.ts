import { expect, test } from './fixtures';

/**
 * Search modal tests: one field that finds lines and stations together.
 */

const openSearch = async (page: import('@playwright/test').Page) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Pretraži linije/ }).click();
  return page.getByRole('dialog', { name: 'Pretraži' });
};

test.describe('search modal', () => {
  test('clicking "Pretraži linije..." opens the search modal', async ({ page }) => {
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
    await search.getByRole('textbox').fill('1');

    await expect(search.getByRole('button', { name: /1 Zap\.kol\./ })).toBeVisible();
    await expect(search.getByRole('button', { name: /17 Prečko/ })).toBeVisible();
  });

  test('typing a name lists stations and the lines that run there', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('prečko');

    await expect(search.getByRole('listitem').first()).toContainText('Prečko');
    await expect(search.getByRole('button', { name: /17 Prečko/ })).toBeVisible();
  });

  test('a station is found by the name people call it', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('kvatric');

    await expect(search.getByRole('listitem').first()).toContainText('Kvaternikov trg');
  });

  test('a station with several platforms asks which direction', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('kvaternikov');
    await search
      .getByRole('button', { name: /Kvaternikov trg/ })
      .first()
      .click();

    const directions = search.getByRole('group', { name: 'Odaberi smjer' });
    // Every platform says which lines leave from it and where they go; no compass points.
    await expect(directions.getByRole('button', { name: /Dubec.*11/ })).toBeVisible();
    await expect(directions.getByRole('button', { name: /Črnomerec.*11/ })).toBeVisible();
    await expect(directions).not.toContainText('jugozapadu');

    await directions.getByRole('button', { name: /Dubec.*11/ }).click();
    await expect(page).toHaveURL(/stop=236_1/);
  });

  test('selecting a route from search shows route info bar', async ({ page }) => {
    const search = await openSearch(page);
    await search.getByRole('textbox').fill('1');
    await search.getByRole('button', { name: /1 Zap\.kol\./ }).click();

    // Route info bar appears (heading level 3 in the bar)
    await expect(page.getByRole('heading', { name: 'Zap.kol. - Borongaj' })).toBeVisible();
    // URL updates to reflect the selected route
    await expect(page).toHaveURL(/route=1/);
  });
});
