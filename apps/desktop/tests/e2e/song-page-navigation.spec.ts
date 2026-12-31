import { test, expect } from '@playwright/test';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { launchDesktopApp } from './launch-desktop';

// ── Spec 133 T020: Song page chip navigation round-trips ──
//
// Channel 1 is explicitly bound to role mel (a sequence item → seq chip);
// channel 2 resolves positionally to role bass (pattern items → pat chips).

const NAV_E2E_SONG = [
  'chip gameboy',
  'bpm 140',
  'inst lead type=pulse1',
  'pat a = C4 D4',
  'pat b = E4 F4',
  'seq hook = a b',
  'section verse {',
  '  mel = hook',
  '  bass = a b',
  '}',
  'form main = verse, verse',
  'channel 1 => inst lead role mel form main',
  '',
].join('\n');

function writeNavSong(): { tempDir: string; songPath: string } {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-e2e-songnav-'));
  const songPath = path.join(tempDir, 'songnav.bax');
  writeFileSync(songPath, NAV_E2E_SONG);
  return { tempDir, songPath };
}

test('song page navigation: sequence chip opens the context bar, ← Song returns (spec 133 T020)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeNavSong();
  const { electronApp, page } = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
  try {
    await page.getByRole('tab', { name: /Song$/ }).click();
    const verseTab = page.locator('[data-section-name="verse"]');
    await expect(verseTab).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });

    // Sequence chip on channel 1 (role mel → seq hook). The row renders the
    // whole song in playback order (spec 139 amendment), so `hook` appears
    // once per form entry — click the first occurrence.
    await page
      .locator('.bb-song-page__channel-row[data-channel-id="1"] .bb-song-page__pattern-chip')
      .first()
      .click();

    // Sequence page opens with the "Opened from Song" context bar (126 US1 scenario 5).
    const contextBar = page.locator('.bb-pgrid__context-bar');
    await expect(contextBar).toBeVisible({ timeout: 15_000 });
    await expect(contextBar.locator('.bb-pgrid__context-bar-tag')).toHaveText('Opened from Song');
    await expect(contextBar.locator('.bb-pgrid__context-bar-trail')).toHaveText('verse › mel ›');
    await expect(contextBar.locator('.bb-pgrid__context-bar-name')).toHaveText('hook');

    // ← Song returns to the Song page with the same section selected.
    await page.locator('.bb-pgrid__context-bar-return').click();
    await expect(page.locator('.bb-song-page')).toBeVisible({ timeout: 15_000 });
    await expect(contextBar).toBeHidden();
    await expect(verseTab).toHaveAttribute('aria-selected', 'true');
  } finally {
    await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('song page navigation: pattern chip opens the Pattern page with the pattern selected (spec 133 T020)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeNavSong();
  const { electronApp, page } = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
  try {
    await page.getByRole('tab', { name: /Song$/ }).click();
    const verseTab = page.locator('[data-section-name="verse"]');
    await expect(verseTab).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });

    // Pattern chip on channel 2 (role bass → pat a).
    await page
      .locator('.bb-song-page__channel-row[data-channel-id="2"] .bb-song-page__pattern-chip')
      .first()
      .click();

    // Pattern page opens with pattern a selected in the step editor.
    const patternSelect = page.locator('select[aria-label="Tracker pattern"]');
    await expect(patternSelect).toBeVisible({ timeout: 15_000 });
    await expect(patternSelect).toHaveValue('a');

    // Navigate back via the page tab — the Song page stayed mounted, so the
    // same section is still selected.
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('.bb-song-page')).toBeVisible({ timeout: 15_000 });
    await expect(verseTab).toHaveAttribute('aria-selected', 'true');
  } finally {
    await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
