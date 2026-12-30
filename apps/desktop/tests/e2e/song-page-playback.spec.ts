import { test, expect } from '@playwright/test';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { launchDesktopApp } from './launch-desktop';

// ── Spec 139: Song page playback visualisation (T050/T051) ──
//
// Fixture: songs/features/multi_form_demo.bax copied to a temp dir with two
// adjustments for observability/determinism:
//   - bpm 140 → 60 so section boundaries (~1 s each) can be polled reliably;
//   - the `play auto` line removed so playback only starts from the test's
//     own transport click.

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_SONG = path.resolve(__dirname, '..', '..', '..', '..', 'songs', 'features', 'multi_form_demo.bax');

function writeDemoSong(): { tempDir: string; songPath: string } {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'beatbax-e2e-139-'));
  const songPath = path.join(tempDir, 'multi_form_demo.bax');
  const source = readFileSync(DEMO_SONG, 'utf8')
    .replace('bpm 140', 'bpm 60')
    .replace(/^play auto$/m, '');
  writeFileSync(songPath, source);
  return { tempDir, songPath };
}

/** data-section-name of the section button carrying the playing indicator. */
async function playingSectionName(page: import('@playwright/test').Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.querySelector('.bb-song-page__section--playing');
    return el ? el.getAttribute('data-section-name') : null;
  });
}

/** data-section-name of the currently selected (followed) section button. */
async function selectedSectionName(page: import('@playwright/test').Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.querySelector('.bb-song-page__section--active');
    return el ? el.getAttribute('data-section-name') : null;
  });
}

test('song page playback: indicators follow the arrangement and clear on stop (spec 139 T050)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeDemoSong();
  let electronApp: Awaited<ReturnType<typeof launchDesktopApp>>['electronApp'] | null = null;
  try {
    const launched = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
    electronApp = launched.electronApp;
    const { page } = launched;
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('[data-section-name="intro"]')).toBeVisible({ timeout: 15_000 });

    await page.locator('[data-button="play"]').click();

    // Playing-section indicator appears and moves at section boundaries.
    await expect(page.locator('.bb-song-page__section--playing')).toBeVisible({ timeout: 15_000 });
    const first = await playingSectionName(page);
    expect(first).not.toBeNull();
    await expect
      .poll(async () => playingSectionName(page), { timeout: 10_000 })
      .not.toBe(first);

    // Form-position chip follows the arrangement.
    await expect(page.locator('.bb-song-page__form-clip--playing')).toBeVisible({ timeout: 5_000 });
    const firstFormIndex = await page.evaluate(() =>
      document.querySelector('.bb-song-page__form-clip--playing')?.getAttribute('data-form-index'),
    );
    await expect
      .poll(
        async () =>
          page.evaluate(() =>
            document.querySelector('.bb-song-page__form-clip--playing')?.getAttribute('data-form-index'),
          ),
        { timeout: 10_000 },
      )
      .not.toBe(firstFormIndex);

    // A channel row indicates the sounding pattern chip.
    await expect(
      page.locator('.bb-song-page__channel-row[data-channel-id="1"] .bb-song-page__pattern-chip--playing'),
    ).toBeVisible({ timeout: 5_000 });

    // Follow playback: the displayed (selected) section tracks the playing one.
    await expect
      .poll(async () => {
        const playing = await playingSectionName(page);
        const selected = await selectedSectionName(page);
        return playing != null && playing === selected;
      }, { timeout: 10_000 })
      .toBe(true);

    // Stop clears every indicator.
    await page.locator('[data-button="stop"]').click();
    await expect(page.locator('.bb-song-page__section--playing')).toHaveCount(0, { timeout: 5_000 });
    await expect(page.locator('.bb-song-page__form-clip--playing')).toHaveCount(0);
    await expect(page.locator('.bb-song-page__pattern-chip--playing')).toHaveCount(0);
  } finally {
    if (electronApp) await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('song page playback: manual section click overrides follow until the next boundary (spec 139 T050)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeDemoSong();
  let electronApp: Awaited<ReturnType<typeof launchDesktopApp>>['electronApp'] | null = null;
  try {
    const launched = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
    electronApp = launched.electronApp;
    const { page } = launched;
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('[data-section-name="intro"]')).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-button="play"]').click();
    await expect(page.locator('.bb-song-page__section--playing')).toBeVisible({ timeout: 15_000 });

    // Pick a section that is NOT the currently playing one.
    const playing = await playingSectionName(page);
    const target = ['intro', 'verse', 'chorus', 'bridge'].find((name) => name !== playing)!;
    await page.locator(`[data-section-name="${target}"]`).click();
    await expect(page.locator(`[data-section-name="${target}"]`)).toHaveClass(/bb-song-page__section--active/);

    // The manual selection holds while playback is still in the same section
    // (the override window), even as pattern-level pushes arrive.
    await expect
      .poll(async () => selectedSectionName(page), { timeout: 2_000 })
      .toBe(target);

    // At the next section boundary follow resumes: the displayed section
    // tracks the playing section again.
    await expect
      .poll(
        async () => {
          const current = await playingSectionName(page);
          const selected = await selectedSectionName(page);
          return current != null && current === selected ? current : null;
        },
        { timeout: 15_000 },
      )
      .not.toBeNull();

    await page.locator('[data-button="stop"]').click();
    await expect(page.locator('.bb-song-page__section--playing')).toHaveCount(0, { timeout: 5_000 });
  } finally {
    if (electronApp) await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('song page playback: pulse animation is disabled under reduced motion (spec 139 T051)', async () => {
  test.setTimeout(120_000);
  const { tempDir, songPath } = writeDemoSong();
  let electronApp: Awaited<ReturnType<typeof launchDesktopApp>>['electronApp'] | null = null;
  try {
    const launched = await launchDesktopApp([songPath], {}, { editingMode: 'visual' });
    electronApp = launched.electronApp;
    const { page } = launched;
    await page.getByRole('tab', { name: /Song$/ }).click();
    await expect(page.locator('[data-section-name="intro"]')).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-button="play"]').click();
    await expect(page.locator('.bb-song-page__section--playing')).toBeVisible({ timeout: 15_000 });

    // Normally the playing section pulses.
    const animationName = await page.evaluate(() => {
      const el = document.querySelector('.bb-song-page__section--playing');
      return el ? getComputedStyle(el).animationName : null;
    });
    expect(animationName).toBe('bb-playing-pulse');

    // Under reduced motion the pulse is disabled but the static accent
    // outline remains (FR-004). The app re-stamps data-reduce-motion from
    // the OS media query (setting default = system).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const el = document.querySelector('.bb-song-page__section--playing');
            return el ? getComputedStyle(el).animationName : null;
          }),
        { timeout: 5_000 },
      )
      .toBe('none');
    const outlineWidth = await page.evaluate(() => {
      const el = document.querySelector('.bb-song-page__section--playing');
      return el ? getComputedStyle(el).outlineWidth : null;
    });
    expect(outlineWidth).toBe('2px');

    await page.locator('[data-button="stop"]').click();
  } finally {
    if (electronApp) await electronApp.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
