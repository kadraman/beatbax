import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

test('clones one compact pass, edits it in All Channels, and undoes each change', async () => {
  const { electronApp, page } = await launchDesktopApp();
  try {
    await page.evaluate(() => localStorage.setItem('beatbax:feature.patternGrid', 'true'));
    await page.reload();
    await expect(page.locator('.status-document-name')).toBeVisible({ timeout: 15_000 });

    const source = [
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1 duty=50 env=12,down',
      'inst bass type=pulse2 duty=50 env=12,down',
      'pat lead_pat = C5 D5 E5 F5',
      'pat bass_pat = C3 D3',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat*2',
      'play',
      '',
    ].join('\n');
    type EditorBridge = {
      __beatbax_editor: {
        getValue: () => string;
        setValue: (value: string) => void;
        editor: { trigger: (source: string, handler: string, payload: null) => void };
      };
    };
    const readSource = () => page.evaluate(() => (window as unknown as EditorBridge).__beatbax_editor.getValue());
    const undo = () => page.evaluate(() => (window as unknown as EditorBridge).__beatbax_editor.editor.trigger('test', 'undo', null));
    await page.evaluate((text) => (window as unknown as EditorBridge).__beatbax_editor.setValue(text), source);
    await page.locator('.bb-pgrid__block[data-label="lead_pat"]').dblclick({ timeout: 15_000 });

    const tracker = page.getByTestId('desktop-tracker-panel');
    await tracker.getByRole('button', { name: 'All Channels', exact: true }).click();
    const matrix = tracker.getByRole('region', { name: 'All Channels step matrix' });
    await matrix.getByRole('button', { name: /Channel 2, song step 3: bass_pat.*repeat/ }).click();
    await tracker.getByRole('button', { name: 'Clone / Unroll' }).click();
    await tracker.getByRole('button', { name: 'Expand', exact: true }).click();
    await expect.poll(readSource).toContain('channel 2 => inst bass seq bass_pat bass2_pat');
    await matrix.getByRole('button', { name: /Channel 2, song step 4: bass2_pat/ }).click();
    await page.keyboard.press('g');
    await expect.poll(readSource).toContain('pat bass2_pat = C3 G4');
    await undo();
    await expect.poll(readSource).toContain('pat bass2_pat = C3 D3');
    await undo();
    await expect.poll(readSource).toBe(source);
  } finally {
    await electronApp.close();
  }
});
