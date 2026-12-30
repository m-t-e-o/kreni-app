import { expect, test } from './fixtures';

/**
 * Navigation tests — verify each top-level route renders its expected content.
 *
 * NOTE: The OnboardingWizard modal (shown on first visit) is suppressed via the
 * `page` fixture in fixtures.ts (sets localStorage before each page load).
 * Selectors are the ACTUAL page content, not the wizard overlay.
 *
 *   /         → buttons "Pretraži linije..." + "Moja lokacija" always present
 *   /train, /cycling, /driving, /city → removed maps, redirected to /
 *   /settings → h1 "Postavke" + h2 sections
 */

test.describe('navigation', () => {
  test('home route (/) shows the transport app shell', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: /Pretra\u017ei linije/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Moja lokacija' })).toBeVisible();
  });

  for (const path of ['/train', '/cycling?layers=bike_stations', '/driving', '/city']) {
    test(`the former map ${path} opens the transit map`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole('button', { name: /Pretra\u017ei linije/ })).toBeVisible();
      await expect(page).toHaveURL('/');
    });
  }
});

test.describe('settings', () => {
  test('settings page shows Postavke heading', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { level: 1, name: 'Postavke' })).toBeVisible();
  });

  test('settings page shows all section headings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    for (const section of ['Izgled', 'Karta', 'Podaci i predmemorija', 'O aplikaciji']) {
      await expect(page.getByRole('heading', { level: 2, name: section })).toBeVisible();
    }
  });

  test('settings page has a back link to home', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    // Captured via MCP: uid=2_1 link url="http://localhost:5173/"
    const backLink = page.locator('a[href="/"]');
    await expect(backLink).toBeVisible();
  });

  test('settings: clear cache button is present', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: 'Obri\u0161i predmemoriju' })).toBeVisible();
  });

  test('settings: show intro button is present', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('button', { name: 'Prika\u017ei uvod ponovno' })).toBeVisible();
  });

  test('settings: back link navigates to home', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await page.locator('a[href="/"]').click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: /Pretra\u017ei linije/ })).toBeVisible();
  });
});
