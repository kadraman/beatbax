import { test, expect } from '@playwright/test';

import { readFileSync } from 'node:fs';

import { createRequire } from 'node:module';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P3, T035, SC-004): axe-core run on the shell (title bar,
// toolbar/app bar, workspace, status bar) in both themes. Keyboard-only
// walkthrough lives in component-guidelines.md §2 and is covered by unit tests.
//
// axe is injected and run in-page: @axe-core/playwright's AxeBuilder opens a
// second target via browserContext.newPage, which Electron's CDP does not
// support ("Target.createTarget: Not supported").

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface AxeViolation {
  id: string;
  [key: string]: unknown;
}

test('shell passes axe-core (wcag2a + wcag2aa) in dark and light themes', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp();

  // CSP allows blob: script sources; an inline addScriptTag would be blocked.
  const axeUrl = await page.evaluate((src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), axeSource);
  await page.addScriptTag({ url: axeUrl });

  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => {
      document.documentElement.setAttribute('data-theme', t);
    }, theme);
    const results = await page.evaluate(
      (tags) => (window as unknown as { axe: { run: (doc: Document, opts: unknown) => Promise<{ violations: AxeViolation[] }> } })
        .axe.run(document, { runOnly: { type: 'tag', values: tags } }),
      AXE_TAGS,
    );
    const violations = results.violations.filter(
      // colour-contrast needs real rendering; covered by token-contrast.test.ts
      (v) => v.id !== 'color-contrast',
    );
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  }

  await electronApp.close();
});
