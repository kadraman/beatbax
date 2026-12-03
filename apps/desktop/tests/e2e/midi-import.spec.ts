import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { appRoot, launchDesktopApp } from './launch-desktop';

const fixtures = path.resolve(appRoot, '../../packages/engine/tests/fixtures/midi');

async function stubNativePickers(app: ElectronApplication, picks: (string | null)[]) {
  await app.evaluate(({ dialog }, filenames) => {
    const queue = [...filenames];
    dialog.showOpenDialog = (async () => {
      if (!queue.length) throw new Error('Unexpected MIDI import picker');
      const file = queue.shift();
      return { canceled: !file, filePaths: file ? [file] : [] };
    }) as typeof dialog.showOpenDialog;
  }, picks);
}

async function openWizard(app: ElectronApplication, page: Page) {
  const file = page.getByRole('button', { name: 'File', exact: true });
  if (await file.isVisible()) {
    await file.click();
    await page.getByRole('menuitem', { name: 'Import MIDI…' }).click();
  } else {
    await app.evaluate(({ Menu, BrowserWindow }) => {
      const fileMenu = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File')?.submenu;
      const item = fileMenu?.items.find((entry) => entry.label === 'Import MIDI…');
      if (!item) throw new Error('Missing native Import MIDI menu item');
      item.click(item, BrowserWindow.getAllWindows()[0], {} as Electron.KeyboardEvent);
    });
  }
  const wizard = page.getByRole('dialog', { name: 'Import MIDI', exact: true });
  await expect(wizard).toBeVisible();
  return wizard;
}

function editorText(page: Page) {
  return page.evaluate(() => (window as Window & {
    __beatbax_editor?: { getValue(): string };
  }).__beatbax_editor?.getValue() ?? '');
}

test('imports without config, inspects tracks, and suggests an unsaved destination', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'beatbax-e2e-midi-'));
  const midi = path.join(dir, 'plain.mid');
  copyFileSync(path.join(fixtures, 'f02-gb-kit.mid'), midi);
  const { electronApp, page } = await launchDesktopApp();
  try {
    await stubNativePickers(electronApp, [midi]);
    const wizard = await openWizard(electronApp, page);
    await expect(wizard.getByText('None (automatic mapping)', { exact: false })).toBeVisible();
    await expect(wizard.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
    await wizard.getByText('Tracks', { exact: true }).click();
    await expect(wizard.getByRole('columnheader', { name: 'Program' })).toBeVisible();
    await expect(wizard.getByText('Tempos:', { exact: false })).toBeVisible();
    await wizard.getByLabel('Chip', { exact: true }).selectOption('gameboy');
    await wizard.getByLabel('Arrangement', { exact: true }).selectOption('form');
    await wizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(wizard).toBeHidden();
    await expect(page.locator('.status-document-name')).toHaveText('plain.bax');
    await expect.poll(() => editorText(page)).toMatch(/^form\b/m);
    await expect(page.getByText(/plain\.mid: MIDI import:.*chip gameboy/)).toBeVisible();
    await expect(page.getByText(/plain\.mid: Info: \[summary\]/)).toBeVisible();

    expect(existsSync(path.join(dir, 'plain.bax'))).toBe(false);
    await electronApp.evaluate(({ dialog }, target) => {
      dialog.showSaveDialog = (async (_window: Electron.BrowserWindow, options: Electron.SaveDialogOptions) => {
        if (options.defaultPath !== target) throw new Error(`Unexpected Save As suggestion: ${options.defaultPath}`);
        return { canceled: false, filePath: target };
      }) as typeof dialog.showSaveDialog;
    }, path.join(dir, 'plain.bax'));
    await page.locator('#tb-save').click();
    await expect.poll(() => existsSync(path.join(dir, 'plain.bax'))).toBe(true);
  } finally {
    await electronApp.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('config overrides remembered choices, clearing falls back, browse replaces, and explicit edits survive', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'beatbax-e2e-midi-config-'));
  const plain = path.join(dir, 'plain.mid');
  const sibling = path.join(dir, 'sibling.mid');
  const fallback = path.join(dir, 'fallback.mid');
  const explicit = path.join(dir, 'explicit.json');
  for (const midi of [plain, sibling, fallback]) copyFileSync(path.join(fixtures, 'f03-nes-kit.mid'), midi);
  copyFileSync(path.join(fixtures, 'f03-nes-kit.import.json'), path.join(dir, 'sibling.import.json'));
  writeFileSync(path.join(dir, 'fallback.import.json'), '{"chip":"nes","arrangement":"form"}');
  writeFileSync(explicit, '{"chip":"nes","quantize":{"mode":"ceil"},"arrangement":"beginner","title":"Explicit config"}');
  const { electronApp, page } = await launchDesktopApp();
  try {
    await stubNativePickers(electronApp, [plain, sibling, fallback, fallback, explicit]);
    let wizard = await openWizard(electronApp, page);
    await wizard.getByLabel('Chip', { exact: true }).selectOption('gameboy');
    await wizard.getByLabel('Quantize mode').selectOption('floor');
    await wizard.getByLabel('Title').fill('Do not remember me');
    await wizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(wizard).toBeHidden();

    wizard = await openWizard(electronApp, page);
    await expect(wizard.getByText('found next to the MIDI file')).toBeVisible();
    await expect(wizard.getByLabel('Chip', { exact: true })).toHaveValue('nes');
    await expect(wizard.getByLabel('Quantize mode')).toHaveValue('nearest');
    await expect(wizard.getByLabel('Title')).toHaveValue('');
    await expect(wizard.locator('[data-field=quantize]')).toContainText('from config');
    await wizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(wizard).toBeHidden();
    await expect.poll(() => editorText(page)).toContain('@nes/kick');

    wizard = await openWizard(electronApp, page);
    await expect(wizard.getByLabel('Quantize mode')).toHaveValue('floor');
    await expect(wizard.locator('[data-field=quantize]')).toContainText('last used');
    await expect(wizard.getByLabel('Arrangement')).toHaveValue('form');
    await wizard.getByRole('button', { name: 'Clear' }).click();
    await expect(wizard.getByLabel('Chip', { exact: true })).toHaveValue('gameboy');
    await expect(wizard.getByLabel('Arrangement')).toHaveValue('seqs');
    await wizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(wizard).toBeHidden();
    await expect.poll(() => editorText(page)).toMatch(/^chip gameboy\b/m);

    wizard = await openWizard(electronApp, page);
    await expect(wizard.getByText('found next to the MIDI file')).toBeVisible();
    await wizard.getByLabel('Title').fill('User title');
    await wizard.getByRole('button', { name: 'Browse…' }).click();
    await expect(wizard.getByText('Config: explicit.json')).toBeVisible();
    await expect(wizard.getByLabel('Title')).toHaveValue('User title');
    await expect(wizard.getByLabel('Quantize mode')).toHaveValue('ceil');
    await expect(wizard.getByLabel('Arrangement')).toHaveValue('beginner');
    await wizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(wizard).toBeHidden();
    await expect.poll(() => editorText(page)).toContain('User title');
  } finally {
    await electronApp.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('keeps the previous document on errors and displays successful import warnings', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'beatbax-e2e-midi-invalid-'));
  const midi = path.join(dir, 'bad.mid');
  const withWarnings = path.join(dir, 'tempos.mid');
  writeFileSync(midi, 'not a MIDI file');
  copyFileSync(path.join(fixtures, 'f12-tempo-window.mid'), withWarnings);
  writeFileSync(path.join(dir, 'bad.import.json'), '{"sectionBars":-1}');
  const { electronApp, page } = await launchDesktopApp();
  try {
    await stubNativePickers(electronApp, [midi, withWarnings]);
    const original = await editorText(page);
    const wizard = await openWizard(electronApp, page);
    const importButton = wizard.getByRole('button', { name: 'Import', exact: true });
    await expect(wizard.getByRole('alert')).toHaveText('Failed to parse config: sectionBars must be an integer >= 0 (0 = monolithic)');
    await expect(importButton).toBeDisabled();
    await wizard.getByRole('button', { name: 'Clear' }).click();
    await wizard.getByLabel('Chip', { exact: true }).selectOption('gameboy');
    await importButton.click();
    await expect(wizard.getByRole('alert')).toContainText('MIDI conversion failed:');
    await expect(wizard).toBeVisible();
    expect(await editorText(page)).toEqual(original);
    await wizard.getByRole('button', { name: 'Cancel' }).click();
    const warningWizard = await openWizard(electronApp, page);
    await expect(warningWizard.getByLabel('Chip', { exact: true })).toHaveValue('');
    await warningWizard.getByLabel('Chip', { exact: true }).selectOption('gameboy');
    await warningWizard.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(warningWizard).toBeHidden();
    await expect(page.getByText(/tempos\.mid: Warning: \[tempo_map_ignored\]/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Output\b/ }).locator('.bb-tab-badge')).toHaveText(/^[1-9]\d*$/);
  } finally {
    await electronApp.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
