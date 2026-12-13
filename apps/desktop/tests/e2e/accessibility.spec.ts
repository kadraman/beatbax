import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P3, T035, SC-004): axe-core run on the shell (title bar,
// toolbar/app bar, workspace, status bar) in both themes. Keyboard-only
// walkthrough lives in component-guidelines.md §2 and is covered by unit tests.

test('shell passes axe-core (wcag2a + wcag2aa) in dark and light themes', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp();

  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => {
      document.documentElement.setAttribute('data-theme', t);
    }, theme);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const violations = results.violations.filter(
      // colour-contrast needs real rendering; covered by token-contrast.test.ts
      (v) => v.id !== 'color-contrast',
    );
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  }

  await electronApp.close();
});
