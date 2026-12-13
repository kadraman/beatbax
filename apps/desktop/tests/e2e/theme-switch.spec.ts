import { test, expect } from '@playwright/test';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P1, SC-003): runtime theme switching via the single mechanism
// (data-theme on <html>), incl. persistence and OS-following when 'system'.

test('theme toggle switches data-theme without reload and persists', async () => {
  test.setTimeout(60_000);
  const { electronApp, page } = await launchDesktopApp();

  const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  expect(['dark', 'light']).toContain(before);

  // Toggle via the View menu command (view.toggleTheme) exposed on the toolbar button
  await page.locator('#tb-theme').click();

  const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  expect(after).toBe(before === 'dark' ? 'light' : 'dark');
  await expect(page.locator('body')).toBeVisible(); // no reload/crash

  // Persisted: a fresh launch keeps the explicit choice
  await electronApp.close();
  const second = await launchDesktopApp();
  const persisted = await second.page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  expect(persisted).toBe(after);
  await second.electronApp.close();
});
