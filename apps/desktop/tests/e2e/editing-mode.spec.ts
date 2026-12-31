import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

test('starts in Visual mode and switches to Code keeping the buffer and undo stack', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const source = [
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1 duty=50 env=12,down',
      'inst bass type=pulse2 duty=50 env=12,down',
      'pat lead_pat = C5 D5 E5 F5',
      'pat bass_pat = C3 D3',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat',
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

    // Fresh profile: Visual is the default; Code-only chrome is hidden.
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#tb-mode-visual')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#editor-pane')).toBeHidden();
    await expect(page.locator('#tb-wrap')).toBeHidden();
    await expect(page.locator('#tb-fold-comments')).toBeHidden();
    await expect(page.locator('#bb-pattern-grid-host')).toBeVisible();
    await expect(page.locator('#bb-tracker-panel-host')).toBeVisible();

    await page.evaluate((text) => (window as unknown as EditorBridge).__beatbax_editor.setValue(text), source);

    await page.locator('.bb-pgrid__block[data-label="lead_pat"]').dblclick({ timeout: 15_000 });
    const tracker = page.getByTestId('desktop-tracker-panel');
    await expect(tracker).toBeVisible();
    await tracker.getByRole('button', { name: 'Together', exact: true }).click();
    const matrix = tracker.getByRole('region', { name: 'All Channels step matrix' });
    await matrix.getByRole('button', { name: /Channel 1, song step 2: lead_pat/ }).click();
    await page.keyboard.press('g');
    await expect.poll(readSource).toContain('pat lead_pat = C5 G4 E5 F5');

    // Code mode: Monaco only; Pattern Grid and Tracker are Visual-only.
    await page.locator('#tb-mode-code').click();
    await expect(page.locator('.bb-mode-visual')).toHaveCount(0);
    await expect(page.locator('#editor-pane')).toBeVisible();
    await expect(page.locator('#tb-wrap')).toBeVisible();
    await expect(page.locator('#bb-pattern-grid-host')).toBeHidden();
    await expect(page.locator('#bb-tracker-panel-host')).toBeHidden();
    await expect.poll(readSource).toContain('pat lead_pat = C5 G4 E5 F5');

    await undo();
    await expect.poll(readSource).toBe(source);

    await page.locator('#tb-mode-visual').click();
    await expect(page.locator('#bb-pattern-grid-host')).toBeVisible();
    await expect(page.locator('#bb-tracker-panel-host')).toBeVisible();

    // The mode switch lives in the app bar's transport row (FR-016), not the
    // title bar or the toolbar; F4 flips between modes.
    await expect(page.locator('#bb-app-bar-mode #tb-mode-visual')).toBeVisible();
    await expect(page.locator('#bb-title-bar-center #tb-mode-visual')).toHaveCount(0);
    await expect(page.locator('.bb-toolbar #tb-mode-visual')).toHaveCount(0);
    await page.keyboard.press('F4');
    await expect(page.locator('#tb-mode-code')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#editor-pane')).toBeVisible();
    await page.keyboard.press('F4');
    await expect(page.locator('#tb-mode-visual')).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('Alt+Shift+K');
    await expect(page.locator('.bb-shortcuts-modal--open')).toContainText('Toggle Visual / Code mode');
  } finally {
    await electronApp.close();
  }
});

test('CodeLens Edit in Code mode selects the pattern\'s first block in Visual mode', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const source = [
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat lead_pat = C5 D5 E5 F5',
      'pat lead_b = G5 A5 B5 C6',
      'channel 1 => inst lead seq lead_pat lead_b',
      'play',
      '',
    ].join('\n');
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    await page.evaluate((text) => (window as unknown as {
      __beatbax_editor: { setValue: (v: string) => void };
    }).__beatbax_editor.setValue(text), source);

    const tracker = page.getByTestId('desktop-tracker-panel');
    await page.locator('.bb-pgrid__block[data-label="lead_pat"]').dblclick({ timeout: 15_000 });
    await expect(tracker.getByLabel('Tracker pattern')).toHaveValue('lead_pat');

    await page.locator('#tb-mode-code').click();
    await page.locator('.codelens-decoration a:visible', { hasText: /^Edit$/ }).nth(1).click({ timeout: 10_000 });

    await expect(page.locator('.bb-mode-visual')).toBeVisible();
    await expect(tracker.getByLabel('Tracker pattern')).toHaveValue('lead_b');
    await expect(page.locator('.bb-pgrid__block[data-label="lead_b"]')).toHaveAttribute('aria-pressed', 'true');
    const matrix = tracker.getByRole('region', { name: 'All Channels step matrix' });
    await expect(matrix.getByRole('button', { name: /Channel 1, song step 5: lead_b/ })).toBeVisible();
  } finally {
    await electronApp.close();
  }
});

test('Visual mode hides the Code-only panels; Output/Problems still switch to Code', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#right-pane')).toBeHidden();
    await expect(page.locator('#output-pane')).toBeHidden();
    await expect(page.locator('#editor-pane')).toBeHidden();

    // T045: overlay panels open on top in Visual; Output is not an overlay panel.
    await page.keyboard.press('Shift+F1');
    await expect(page.locator('.bb-mode-visual')).toBeVisible();
    await expect(page.locator('#bb-panel-overlay-host')).toBeVisible();
    await expect(page.locator('#bb-panel-overlay-host .bb-help__search')).toBeVisible();

    await page.getByRole('button', { name: 'Close overlay' }).click();
    await expect(page.locator('#bb-panel-overlay-host')).toBeHidden();
    await expect(page.locator('.bb-mode-visual')).toBeVisible();

    await page.keyboard.press('Control+`');
    await expect(page.locator('.bb-mode-visual')).toHaveCount(0);
    await expect(page.locator('#tb-mode-code')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#output-pane')).toBeVisible();
  } finally {
    await electronApp.close();
  }
});

test('T045: Visualizer, Help and Copilot open as overlays in Visual mode and rehost on mode switch', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    const overlay = page.locator('#bb-panel-overlay-host');

    // Song Visualizer via Ctrl+Shift+V.
    await page.keyboard.press('Control+Shift+V');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('#bb-channel-controls-host')).toBeVisible();
    await expect(page.locator('.bb-mode-visual')).toBeVisible();

    // Help via Shift+F1 switches the overlay content.
    await page.keyboard.press('Shift+F1');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('.bb-help__search')).toBeVisible();
    await expect(page.locator('.bb-mode-visual')).toBeVisible();

    // Copilot via Alt+Shift+I.
    await page.keyboard.press('Alt+Shift+I');
    await expect(overlay).toBeVisible();
    await expect(page.locator('.bb-mode-visual')).toBeVisible();

    // Closing the overlay returns the panel to the (hidden) right pane.
    await page.getByRole('button', { name: 'Close overlay' }).click();
    await expect(overlay).toBeHidden();

    // Reopen Help, then switch to Code: the panel must be back in the right pane.
    await page.keyboard.press('Shift+F1');
    await expect(overlay).toBeVisible();
    await page.locator('#tb-mode-code').click();
    await expect(page.locator('.bb-mode-visual')).toHaveCount(0);
    await expect(overlay).toBeHidden();
    await expect(page.locator('#right-pane .bb-help__search')).toBeVisible();
  } finally {
    await electronApp.close();
  }
});

test('Fullscreen Visualizer opens from Visual and Code and Escape closes it', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const overlay = page.locator('#bb-viz-overlay-host .bb-viz--fullscreen');
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });

    await page.locator('#tb-fullscreen-viz').click();
    await expect(overlay).toBeVisible();
    await expect(page.locator('#tb-fullscreen-viz')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#bb-viz-root')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('.bb-mode-visual')).toBeVisible();

    await page.locator('#tb-mode-code').click();
    await page.keyboard.press('F11');
    await expect(overlay).toBeVisible();
    await expect(page.locator('#bb-viz-root')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('#tb-fullscreen-viz')).toHaveAttribute('aria-pressed', 'false');
  } finally {
    await electronApp.close();
  }
});

test('Toolbar fits the minimum window width by compacting', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    const toolbar = page.locator('.bb-toolbar');
    await expect(toolbar).toHaveAttribute('data-density', 'full');

    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.unmaximize();
      win.setSize(1024, 700);
    });
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1024);
    // Code mode adds Wrap / Fold, which no longer fit with labels at the minimum width.
    await page.locator('#tb-mode-code').click();
    await expect(toolbar).not.toHaveAttribute('data-density', 'full');
    await expect.poll(() => toolbar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    for (const id of ['#tb-settings', '#tb-theme', '#tb-fullscreen-viz', '#tb-verify', '#tb-wrap']) {
      await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('#tb-mode-visual')).toBeInViewport({ ratio: 1 });

    // Narrower than the window minimum (e.g. more exporters): Export folds into a menu.
    await page.evaluate(() => { document.getElementById('bb-toolbar-host')!.style.width = '640px'; });
    await expect(toolbar).toHaveAttribute('data-density', 'tight');
    await expect(page.locator('#tb-export-group')).toBeHidden();
    await page.locator('#tb-export-menu').click();
    const menu = page.getByRole('menu', { name: 'Export' });
    await expect(menu.getByRole('menuitem', { name: /JSON/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    await page.evaluate(() => { document.getElementById('bb-toolbar-host')!.style.width = ''; });
    await expect(toolbar).toHaveAttribute('data-density', 'compact');
  } finally {
    await electronApp.close();
  }
});

test('Channel mixer visibility is remembered per editing mode', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    const mixer = page.locator('.bb-channel-mixer');
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    await expect(mixer).toBeVisible();

    // The toggle chord is Ctrl+Shift+M on Linux/Windows but Cmd+Shift+M on macOS
    // (Monaco CtrlCmd + native CmdOrCtrl accelerator); switching to Code mode
    // focuses the editor, so only the platform chord reaches a handler.
    await page.locator('#tb-mode-code').click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+M' : 'Control+Shift+M');
    await expect(mixer).toBeHidden();

    await page.locator('#tb-mode-visual').click();
    await expect(mixer).toBeVisible();
    await page.locator('#tb-mode-code').click();
    await expect(mixer).toBeHidden();
  } finally {
    await electronApp.close();
  }
});

test('Settings → General → Editing mode switches the workspace', async () => {
  const { electronApp, page } = await launchDesktopApp([], {}, { editingMode: 'default' });
  try {
    await expect(page.locator('.bb-mode-visual')).toBeVisible({ timeout: 10_000 });
    await page.locator('#tb-settings').click();
    await page.getByRole('radio', { name: 'Code', exact: true }).check();
    await expect(page.locator('.bb-mode-visual')).toHaveCount(0);
    await expect(page.locator('#tb-mode-code')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('beatbax:ui.editingMode'))).toBe('code');
  } finally {
    await electronApp.close();
  }
});
