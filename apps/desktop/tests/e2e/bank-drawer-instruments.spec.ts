import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

// Spec 131 instrument bank: clicking an instrument row in the Banks drawer
// must select that instrument in the Visual Instrument page editor.
// Repro for the maintainer report "unable to select instruments from the
// bank for editing" (2027-01-01 Visual Mode review).

const BANK_SONG = [
  'chip gameboy',
  'inst lead type=pulse1 duty=50 env=12,down',
  'inst bass type=wave volume=50',
  'pat a = C4 inst lead E4',
  'channel 1 => inst lead seq a',
  '',
].join('\n');

test('bank drawer instrument row click selects the instrument in the page editor', async () => {
  test.setTimeout(120_000);
  const { electronApp, page, consoleErrors } = await launchDesktopApp([], {}, { editingMode: 'visual' });
  try {
    await page.evaluate((text) => {
      (window as unknown as { __beatbax_editor: { setValue: (v: string) => void } }).__beatbax_editor.setValue(text);
    }, BANK_SONG);

    // Visual Instrument page (no titles in Visual Mode — the Properties
    // identity group's Name input carries the selection).
    await page.getByRole('tab', { name: /Instrument$/ }).click();
    const nameInput = page.locator('.bb-inst-page__identity input');
    await expect(nameInput).toBeVisible({ timeout: 15_000 });

    // Open the Banks drawer from its rail if it starts closed.
    const rail = page.locator('.bb-bank-drawer__rail');
    if (await rail.isVisible().catch(() => false)) await rail.click();

    const bassRow = page.locator('.bb-bank-drawer__item-row', { hasText: 'bass' });
    await expect(bassRow).toBeVisible({ timeout: 15_000 });

    const before = await nameInput.inputValue();
    await bassRow.click();
    await expect(nameInput).toHaveValue('bass', { timeout: 5_000 });
    expect(before).not.toBe('bass');
    expect(consoleErrors).toEqual([]);
  } finally {
    await electronApp.close();
  }
});
