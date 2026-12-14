import { test, expect } from '@playwright/test';

import { mkdtempSync, rmSync } from 'node:fs';

import { tmpdir } from 'node:os';

import { join } from 'node:path';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P1, SC-003): runtime theme switching via the single mechanism
// (data-theme on <html>), incl. persistence and OS-following when 'system'.

test('theme toggle switches data-theme without reload and persists', async () => {
  test.setTimeout(60_000);
  // One shared userData dir so the second launch reads the persisted theme.
  const userDataDir = mkdtempSync(join(tmpdir(), 'beatbax-e2e-theme-'));
  try {
    const { electronApp, page } = await launchDesktopApp([], {}, { userDataDir });

    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(['dark', 'light']).toContain(before);

    // Toggle via the View menu command (view.toggleTheme) exposed on the toolbar button
    await page.locator('#tb-theme').click();

    const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(after).toBe(before === 'dark' ? 'light' : 'dark');
    await expect(page.locator('body')).toBeVisible(); // no reload/crash

    // Persisted: a fresh launch with the same userData dir keeps the explicit choice
    await electronApp.close();
    const second = await launchDesktopApp([], {}, { userDataDir });
    const persisted = await second.page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(persisted).toBe(after);
    await second.electronApp.close();
  } finally {
    rmSync(userDataDir, { recursive: true, force: true });
  }
});

// Feature 122 (P4, T045): surfaces migrated to features/ (toolbar, transport,
// page switcher) are token-driven — their computed colours change with the
// runtime theme switch in both directions.
test('migrated surfaces follow the runtime theme switch (T045)', async () => {
  test.setTimeout(60_000);
  const { electronApp, page } = await launchDesktopApp();
  try {
    const surfaceApp = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bb-color-surface-app').trim());
    const toolbarBtn = () =>
      page.evaluate(() => {
        const el = document.querySelector('#tb-save') as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { color: cs.color, background: cs.backgroundColor, isButton: el.classList.contains('bb-btn') };
      });
    const transportBtn = () =>
      page.evaluate(() => {
        const el = document.querySelector('[data-button="play"]') as HTMLElement | null;
        return el ? getComputedStyle(el).color : null;
      });

    const startTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const other = startTheme === 'dark' ? 'light' : 'dark';

    const first = { surface: await surfaceApp(), btn: await toolbarBtn(), transport: await transportBtn() };
    expect(first.btn?.isButton).toBe(true); // toolbar button is the design-system Button
    await expect(page.locator('.bb-visual-pages [role="tab"]').first()).toBeVisible();
    await expect(page.locator('[data-button="play"]')).toBeVisible();

    await page.locator('#tb-theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', other);

    const second = { surface: await surfaceApp(), btn: await toolbarBtn(), transport: await transportBtn() };
    expect(second.surface).not.toBe(first.surface); // token value actually flipped
    expect(second.btn?.color).not.toBe(first.btn?.color);
    expect(second.transport).not.toBe(first.transport);
  } finally {
    await electronApp.close();
  }
});
