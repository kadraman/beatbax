import { test, expect } from '@playwright/test';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P4c, FR-016): the seamless shell — a two-row app bar (toolbar
// row + transport row with the mode switch and page switcher) in BOTH Visual
// and Code mode, the mix rail docked at the workspace bottom (auto-collapsed
// while the Visual step editor is tall), and Help/Copilot/Visualizer docked
// as right-pane tabs in Code vs. overlays in Visual via #bb-panel-overlay-host.

test('app bar holds the full transport bar in both Visual and Code mode', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const appBar = page.locator('.bb-app-bar');
    await expect(appBar).toBeVisible();
    const strip = appBar.locator('.bb-app-bar__transport');
    await expect(strip).toBeVisible();
    // full transport: all controls present; the fit-level system (not a
    // cut-down variant) is what hides lower-priority controls when narrow
    await expect(strip.locator('.bb-transport')).toHaveAttribute('data-fit-level', /^[0-5]$/);
    await expect(strip.locator('[data-button="play"]')).toBeVisible();
    await expect(strip.locator('[data-button="pause"]')).toBeVisible();
    await expect(strip.locator('[data-button="stop"]')).toBeVisible();
    await expect(strip.locator('[data-button="apply"]')).toBeVisible();
    await expect(strip.locator('[data-button="record"]')).toBeVisible();
    await expect(strip.locator('[data-lcd="bpm"]')).toBeVisible();
    await expect(strip.locator('.bb-transport__vol-group')).toBeVisible();

    // strip is functional: play starts playback (stop becomes the visible control)
    await strip.locator('[data-button="play"]').click();
    await expect(strip.locator('[data-button="stop"]')).toBeVisible();

    // Code mode: the strip stays in the app bar
    await page.locator('#tb-mode-code').click();
    await expect(page.locator('.bb-mode-visual')).toBeHidden();
    await expect(strip.locator('[data-button="play"]')).toBeVisible();
    await expect(strip.locator('[data-lcd="bpm"]')).toBeVisible();

    // back to Visual: still there
    await page.locator('#tb-mode-visual').click();
    await expect(strip.locator('[data-button="play"]')).toBeVisible();
  } finally {
    await electronApp.close();
  }
});

test('page switcher sits in the app bar transport row; disabled but visible in Code mode', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const row = page.locator('.bb-app-bar .bb-app-bar__row--transport');
    const pages = row.locator('.bb-app-bar__pages .bb-visual-pages');
    // Visual mode (default): the pages seg lives inside the app bar, not as a workspace row
    await expect(pages).toBeVisible();
    await expect(pages.locator('[role="tab"]')).toHaveCount(5);
    await expect(pages.locator('[role="tab"]').first()).toBeEnabled();
    // row order: mode switch, pages 1–5, then the transport
    const modeBox = await row.locator('.bb-app-bar__mode').boundingBox();
    const pagesBox = await row.locator('.bb-app-bar__pages').boundingBox();
    const transportBox = await row.locator('.bb-app-bar__transport').boundingBox();
    expect(modeBox && pagesBox && transportBox).toBeTruthy();
    expect(pagesBox!.x).toBeGreaterThan(modeBox!.x);
    expect(transportBox!.x).toBeGreaterThan(pagesBox!.x);

    // Code mode: pages seg stays put (no reflow) but the tabs are disabled
    await page.locator('#tb-mode-code').click();
    await expect(pages).toBeVisible();
    await expect(pages.locator('[role="tab"]')).toHaveCount(5);
    await expect(pages.locator('[role="tab"]').first()).toBeDisabled();
    await expect(row.locator('.bb-app-bar__mode')).toBeVisible();
    await expect(row.locator('.bb-app-bar__transport [data-button="play"]')).toBeVisible();

    // back to Visual: tabs enabled again
    await page.locator('#tb-mode-visual').click();
    await expect(pages.locator('[role="tab"]').first()).toBeEnabled();
  } finally {
    await electronApp.close();
  }
});

test('transport row never clips at narrow widths — fit-level absorbs it', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.unmaximize();
      win.setSize(1024, 700);
    });
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1024);
    // The transport slot must not be clipped by the row once the fit observer settles.
    await expect.poll(() => page.evaluate(() => {
      const row = document.querySelector('.bb-app-bar__row--transport') as HTMLElement;
      const slot = document.querySelector('.bb-app-bar__transport') as HTMLElement;
      return Math.max(row.scrollWidth - row.clientWidth, slot.scrollWidth - slot.clientWidth);
    }), { timeout: 10_000 }).toBeLessThanOrEqual(1);
    // Play/Stop + BPM always survive (ux-standard.md §3.1 row 3).
    const strip = page.locator('.bb-app-bar__transport');
    await expect(strip.locator('[data-button="play"]')).toBeVisible();
    await expect(strip.locator('[data-button="stop"]')).toBeVisible();
    await expect(strip.locator('[data-lcd="bpm"]')).toBeVisible();
  } finally {
    await electronApp.close();
  }
});

test('hiding the toolbar collapses its app-bar row instead of leaving a blank strip', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const appBar = page.locator('.bb-app-bar');
    const toolbarRow = appBar.locator('.bb-app-bar__row--toolbar');
    const transportRow = appBar.locator('.bb-app-bar__row--transport');
    await expect(toolbarRow).toBeVisible();
    await expect(toolbarRow).toHaveCSS('height', '42px');

    // View → Toolbar (Ctrl/Cmd+Shift+B): the whole row goes away
    await page.keyboard.press('Control+Shift+B');
    await expect(toolbarRow).toBeHidden();
    await expect(appBar).toHaveCSS('height', '40px');
    // the transport row is untouched: mode switch, pages, transport all present
    await expect(transportRow).toBeVisible();
    await expect(transportRow.locator('.bb-app-bar__mode')).toBeVisible();
    await expect(transportRow.locator('.bb-app-bar__pages .bb-visual-pages')).toBeVisible();
    await expect(transportRow.locator('.bb-app-bar__transport [data-button="play"]')).toBeVisible();
    // the app-bar height var shrinks so the bank-drawer overlay offset stays right
    await expect.poll(() => page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--bb-appbar-h').trim(),
    )).toBe('40px');

    // toggle back on
    await page.keyboard.press('Control+Shift+B');
    await expect(toolbarRow).toBeVisible();
    await expect(appBar).toHaveCSS('height', '82px');
  } finally {
    await electronApp.close();
  }
});

test('mix rail docks at the bottom and auto-collapses while the step editor is tall', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const mixer = page.locator('.bb-channel-mixer');
    await expect(mixer).toBeVisible({ timeout: 10_000 });
    // docked bottom rail: lives in #bb-mixer-host, not the editor column
    await expect(page.locator('#bb-mixer-host .bb-channel-mixer')).toBeVisible();
    // Visual mode shows the step editor (tracker) -> rail auto-collapses
    await expect(page.locator('.bb-mode-visual')).toBeVisible();
    await expect(mixer).toHaveClass(/bb-channel-mixer--collapsed/);

    // Code mode: rail expands again
    await page.locator('#tb-mode-code').click();
    await expect(mixer).not.toHaveClass(/bb-channel-mixer--collapsed/);

    // manual collapse/expand toggle still works (does not fight the auto state)
    await mixer.locator('button[aria-label="Collapse mixer"]').click();
    await expect(mixer).toHaveClass(/bb-channel-mixer--collapsed/);
    await mixer.locator('button[aria-label="Expand mixer"]').click();
    await expect(mixer).not.toHaveClass(/bb-channel-mixer--collapsed/);
  } finally {
    await electronApp.close();
  }
});

test('Help docks as right-pane tab in Code and overlays in Visual (no duplication)', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    // Visual mode: Help opens as an overlay rehosted into bb-panel-overlay-host
    await page.keyboard.press('Shift+F1');
    const overlay = page.locator('#bb-panel-overlay-host');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('.bb-help__search')).toBeVisible();

    // Code mode: same panel moves back into the right-pane tab (single instance)
    await page.locator('#tb-mode-code').click();
    await expect(overlay).toBeHidden();
    await expect(page.locator('.bb-right-pane .bb-help__search, [id$="-tab"] .bb-help__search').first()).toBeVisible();

    // only one help instance in the DOM
    await expect(page.locator('.bb-help__search')).toHaveCount(1);
  } finally {
    await electronApp.close();
  }
});
