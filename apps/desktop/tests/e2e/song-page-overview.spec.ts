import { test, expect } from '@playwright/test';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { launchDesktopApp } from './launch-desktop';

// ── Spec 140: Song page compact overview ──

const OVERVIEW_E2E_SONG = [
  'chip gameboy',
  'song name "Overview Test"',
  'song description """A multi-line description that is long enough to push',
  'the arrangement content below the fold when the overview panels are',
  'expanded, which is exactly what the compact summary bar prevents."""',
  'bpm 150',
  'scale C major warn',
  'inst lead type=pulse1',
  'pat a = C4',
  'pat b = D4',
  'section verse {',
  '  mel = a',
  '}',
  'section chorus {',
  '  mel = b',
  '}',
  'form main = verse, chorus',
  'channel 1 => inst lead role mel form main',
  '',
].join('\n');

function writeOverviewSong(): { tempDir: string; songPath: string } {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-e2e-overview-'));
  const songPath = path.join(tempDir, 'overview.bax');
  writeFileSync(songPath, OVERVIEW_E2E_SONG);
  return { tempDir, songPath };
}

test('song page overview: expand/collapse via mouse and keyboard, persists across launches (spec 140)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeOverviewSong();
  // Reused across both launches so localStorage persistence is exercised.
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-e2e-userdata-'));
  try {
    let { electronApp, page } = await launchDesktopApp([songPath], {}, { editingMode: 'visual', userDataDir });
    await page.getByRole('tab', { name: /Song$/ }).click();
    const overview = page.locator('#bb-song-page-overview');
    const chevron = page.locator('.bb-song-page__summary-chevron');
    await expect(page.locator('.bb-song-page__summary-bar')).toBeVisible({ timeout: 15_000 });
    // Default: collapsed — summary bar shows, detail panels hidden.
    await expect(overview).toBeHidden();
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.bb-song-page__summary-bar')).toContainText('Overview Test');

    // Mouse: expand — full panels appear with working Edit buttons (124/132).
    await chevron.click();
    await expect(overview).toBeVisible();
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.bb-song-page__metadata-fields')).toBeVisible();
    await page.locator('.bb-song-page__panel-edit-btn').first().click();
    await expect(page.locator('.bb-song-page__metadata-form')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.bb-song-page__metadata-form')).toBeHidden();

    // Keyboard: Enter collapses, Space expands (focus stays on the chevron).
    await chevron.focus();
    await page.keyboard.press('Enter');
    await expect(overview).toBeHidden();
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(overview).toBeVisible();
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');
    await electronApp.close();

    // Persistence: a relaunch with the same userData dir restores expanded.
    ({ electronApp, page } = await launchDesktopApp([songPath], {}, { editingMode: 'visual', userDataDir }));
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('#bb-song-page-overview')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.bb-song-page__summary-chevron')).toHaveAttribute('aria-expanded', 'true');
    await electronApp.close();
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
    rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('song page overview: Sections visible without scrolling at 1024x700 when collapsed (spec 140 SC-001)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeOverviewSong();
  const { electronApp, page } = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
  try {
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setBounds({ width: 1024, height: 700 });
    });
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('.bb-song-page__summary-bar')).toBeVisible({ timeout: 15_000 });
    // The detail panels are collapsed, so the multi-line description does not
    // push the arrangement content below the fold.
    await expect(page.locator('#bb-song-page-overview')).toBeHidden();
    const visibility = await page.evaluate(() => {
      const sections = document.querySelector('.bb-song-page__block');
      if (!sections) return null;
      const rect = sections.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, innerHeight: window.innerHeight };
    });
    expect(visibility).not.toBeNull();
    expect(visibility!.top).toBeLessThan(visibility!.innerHeight);
    expect(visibility!.bottom).toBeGreaterThan(0);
  } finally {
    await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
