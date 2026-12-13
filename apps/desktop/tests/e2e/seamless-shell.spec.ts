import { test, expect } from '@playwright/test';

import { launchDesktopApp } from './launch-desktop';

// Feature 122 (P4c, FR-016): the seamless shell — one 46 px app bar holding the
// toolbar and a cut-down transport strip in BOTH Visual and Code mode, the mix
// rail docked at the workspace bottom (auto-collapsed while the Visual step
// editor is tall), and Help/Copilot/Visualizer docked as right-pane tabs in
// Code vs. overlays in Visual via #bb-panel-overlay-host.

test('app bar holds a functional transport strip in both Visual and Code mode', async () => {
  test.setTimeout(90_000);
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const appBar = page.locator('.bb-app-bar');
    await expect(appBar).toBeVisible();
    const strip = appBar.locator('.bb-app-bar__transport');
    await expect(strip).toBeVisible();
    // cut-down strip: transport buttons present, full-bar-only controls hidden
    await expect(strip.locator('[data-button="play"]')).toBeVisible();
    await expect(strip.locator('[data-button="pause"]')).toBeVisible();
    await expect(strip.locator('[data-button="stop"]')).toBeVisible();
    await expect(strip.locator('[data-button="apply"]')).toBeVisible();
    await expect(strip.locator('[data-lcd="bpm"]')).toBeVisible();
    await expect(strip.locator('[data-button="record"]')).toBeHidden();
    await expect(strip.locator('.bb-transport__vol-group')).toBeHidden();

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
