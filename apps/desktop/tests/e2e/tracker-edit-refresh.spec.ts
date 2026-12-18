import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

test('Pattern Tracker edits redraw promptly and quick edits are all kept', async () => {
  const { electronApp, page } = await launchDesktopApp();
  try {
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

    // Edit opens the pattern's first grid block, so the Tracker shows its All Channels slice.
    const matrix = panel.getByRole('region', { name: 'All Channels step matrix' });
    const step = (n: number) => matrix.getByRole('button', { name: new RegExp(`: melody, pattern step ${n}$`) }).first();
    await expect(step(1)).toHaveText('C5');
    await step(1).click();
    await page.keyboard.press('d');
    // The starter `melody` is used ×4 in `seq main`, so a block edit asks first
    // in a modal dialog portaled to document.body (outside the panel element).
    await page.getByRole('button', { name: /^Edit all/ }).click();
    await step(1).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('f');

    // Editor autosave and parse debounces add up to ~1.8 s; tracker edits must not wait on them.
    await expect(step(1)).toHaveText('D4', { timeout: 700 });
    await expect(step(2)).toHaveText('F4', { timeout: 700 });
    expect(await readSource()).toContain('pat melody = D4 F4 G5 C6');
  } finally {
    await electronApp.close();
  }
});
