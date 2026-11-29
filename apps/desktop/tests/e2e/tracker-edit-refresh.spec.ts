import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

test('Pattern Tracker edits redraw promptly and quick edits are all kept', async () => {
  const { electronApp, page } = await launchDesktopApp();
  try {
    // The tracker and its CodeLens Edit action follow the Pattern Grid feature flag.
    await page.evaluate(() => localStorage.setItem('beatbax:feature.patternGrid', 'true'));
    await page.reload();
    await expect(page.locator('.status-document-name')).toBeVisible({ timeout: 15_000 });
    const readSource = () => page.evaluate(() =>
      (window as unknown as { __beatbax_editor: { getValue: () => string } }).__beatbax_editor.getValue());
    // Fresh launch opens the starter song: `pat melody = C5 E5 G5 C6`.
    await expect.poll(readSource, { timeout: 10_000 }).toContain('pat melody = C5 E5 G5 C6');
    // Re-set the same text so the editor change path parses it and shows CodeLens.
    await page.evaluate(() => {
      const ed = (window as unknown as {
        __beatbax_editor: { getValue: () => string; setValue: (v: string) => void };
      }).__beatbax_editor;
      ed.setValue(ed.getValue());
    });

    const editLens = page.locator('.codelens-decoration a:visible', { hasText: /^Edit$/ }).first();
    await editLens.click({ timeout: 10_000 });
    const panel = page.getByTestId('desktop-tracker-panel');
    await expect(panel).toBeVisible();

    const step = (n: string) => panel.locator('button', { hasText: new RegExp(`^${n}`) }).first();
    await expect(step('01')).toHaveText('01C5');
    await step('01').click();
    await page.keyboard.press('d');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('f');

    // Editor autosave and parse debounces add up to ~1.8 s; tracker edits must not wait on them.
    await expect(step('01')).toHaveText('01D4', { timeout: 700 });
    await expect(step('02')).toHaveText('02F4', { timeout: 700 });
    expect(await readSource()).toContain('pat melody = D4 F4 G5 C6');
  } finally {
    await electronApp.close();
  }
});
