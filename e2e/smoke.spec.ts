import { expect, test } from '@playwright/test';

test('shell loads and works offline after first load', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.locator('[data-screen="who"]')).toBeVisible();

  // wait until the service worker controls the page (precache complete)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-screen="who"]')).toBeVisible();
});
