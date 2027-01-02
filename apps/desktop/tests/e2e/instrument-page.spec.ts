import { test, expect } from '@playwright/test';
import { launchDesktopApp } from './launch-desktop';

// Spec 128 T041 (SC-002): Visual Instrument page e2e — type switch, wave
// editing, audition (computer keys), subpattern attach/detach + macro
// locking, apply/revert.
//
// NOTE (2027-01-01): written from the agent shell, where Electron launches
// are blocked. Maintainer runs so far: (1) failed at the wave-canvas
// visibility assertion — the wave controls live behind the Waveform section
// tab and switching type does not change the active tab (sections are tab
// panels; non-active ones are display:none); (2) failed at the draft-state
// assertion — Live edit defaults ON (persistedBool default true) and
// disables Apply/Revert; (3) failed at #bb-macro-len-vol_env after subpat
// attach — the lock paragraph rendered but the Volume macro section was
// absent, i.e. the draft no longer carried vol_env (or the selection had
// moved to another instrument). Fixed forward: the test clicks the Waveform
// tab before touching wave controls, switches type from the Properties tab
// (the Type select lives in that panel), and explicitly unchecks Live edit
// at the start.
//
// Run 3 failed once at #bb-macro-len-vol_env after subpat attach (lock
// paragraph rendered, Volume macro section absent) and was never reproduced:
// runs 4–6 (instrumented spec single-file, --repeat-each=5, full suite) all
// passed under identical app code — a rare load-dependent timing flake around
// the debounced post-Apply re-parse. Per maintainer decision 2027-01-01 the
// test now waits for parse quiescence after Apply (see below); the stage
// assertions and diagnostics remain so a real draft loss still fails.
//
// Stage diagnostics: after every phase the test records the selected
// instrument name, the draft-state text, and the raw inst lines from the
// Monaco buffer (via window.__beatbax_editor.getValue()), and asserts the
// Volume macro section is still present. On failure the stage log plus
// console errors are appended to the error message, distinguishing
// "writeback dropped vol_env from the source line" (inst line dump) from
// "a parse:success reload dropped it from the draft" (source fine, section
// missing) from "the selection silently moved to another instrument" (name
// dump).

const E2E_SONG = [
  'chip gameboy',
  'inst lead type=pulse1 duty=50 env=12,down vol_env=[15,12,8,4]',
  'inst bass type=wave volume=50',
  'subpat body =',
  '  .',
  '  +0 vol:15',
  '  -2 vol:12 jump:5',
  '  -4 vol:8',
  '  halt',
  'pat a = C4 inst lead E4',
  'channel 1 => inst lead seq a',
  '',
].join('\n');

test('Visual Instrument page: type switch, wave edit, audition, subpat lock, apply/revert (T041)', async () => {
  test.setTimeout(180_000);
  const { electronApp, page, consoleErrors } = await launchDesktopApp([], {}, { editingMode: 'visual' });
  const diag: string[] = [];
  try {
    await page.evaluate((text) => {
      (window as unknown as { __beatbax_editor: { setValue: (v: string) => void } }).__beatbax_editor.setValue(text);
    }, E2E_SONG);

    // Open the Instrument page; the first instrument is selected.
    await page.getByRole('tab', { name: /Instrument$/ }).click();
    const nameInput = page.locator('.bb-inst-page__identity input');
    await expect(nameInput).toHaveValue('lead', { timeout: 15_000 });
    const draftState = page.locator('.bb-inst-page__draft-state');
    await expect(draftState).toHaveText('No unsaved changes');

    // Live edit defaults ON (app-core instrument-session store:
    // persistedBool default true) and disables Apply/Revert — the
    // draft/apply/revert flow below needs it OFF, so set it explicitly
    // rather than assuming the default.
    const liveToggle = page.locator('.bb-inst-page__live input[type="checkbox"]');
    if (await liveToggle.isChecked()) await liveToggle.uncheck();
    await expect(liveToggle).not.toBeChecked();

    // ── Stage diagnostics ────────────────────────────────────────────────
    // Record the selected instrument, draft state, and the raw inst lines
    // from the Monaco buffer at each stage. One non-waiting evaluate so
    // tab-hidden elements never stall the run.
    const snap = async (label: string) => {
      const info = await page.evaluate(() => {
        const w = window as unknown as { __beatbax_editor?: { getValue?: () => string } };
        const src = w.__beatbax_editor?.getValue?.() ?? '';
        const name = (document.querySelector('.bb-inst-page__identity input') as HTMLInputElement | null)?.value ?? '(input gone)';
        const state = document.querySelector('.bb-inst-page__draft-state')?.textContent ?? '(gone)';
        const insts = src.split('\n').filter((l) => /^\s*inst\s/.test(l)).join('  |  ');
        return { name, state: state.trim(), insts };
      });
      diag.push(`${label}: name=${info.name} state="${info.state}" insts: ${info.insts}`);
    };
    // Assert the Volume macro section (lead's vol_env) is still rendered,
    // then return to the tab the flow needs next. Tab switches are not
    // dirty-guarded, so this is safe mid-draft.
    const checkVolume = async (label: string, backTo: string) => {
      await page.locator('.bb-inst-editor__nav button', { hasText: 'Macros' }).click();
      const volSection = page.locator('.bb-inst-editor__macros section[aria-label="Volume"]');
      const addBtns = await page.locator('.bb-inst-editor__macro-add-btn').allTextContents();
      diag.push(`${label}: Volume section=${(await volSection.count()) ? 'present' : 'MISSING'} add-btns=[${addBtns.join(', ')}]`);
      await expect(volSection).toHaveCount(1);
      await page.locator('.bb-inst-editor__nav button', { hasText: backTo }).click();
    };

    await snap('A open');
    await checkVolume('A open', 'Properties');

    // Type switch swaps the schema fields (pulse → wave adds the Waveform
    // section tab; back removes it). Live is off, so this stays a draft.
    // The wave controls live behind the Waveform tab — switching type does
    // not change the active tab, and the Type select itself sits in the
    // Properties panel, so type switches happen from that tab.
    await page.selectOption('#bb-inst-page-type', 'wave');
    await expect(draftState).toHaveText('Draft — not written to the song');
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Waveform' }).click();
    await expect(page.locator('.bb-inst-editor__wave-canvas')).toBeVisible();
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Properties' }).click();
    await page.selectOption('#bb-inst-page-type', 'pulse1');
    await expect(page.locator('.bb-inst-editor__wave-canvas')).toHaveCount(0);
    await page.selectOption('#bb-inst-page-type', 'wave');
    await snap('B type switches');
    await checkVolume('B type switches', 'Properties');

    // Wave exact entry via the hex field, then Apply writes to the song.
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Waveform' }).click();
    await page.locator('#bb-inst-wave-hex').fill('F0000000000000000000000000000000');
    await expect(draftState).toHaveText('Draft — not written to the song');
    await snap('C hex fill');
    await checkVolume('C hex fill', 'Waveform');
    const applyBtn = page.locator('.bb-inst-page__commit .bb-settings-btn-primary');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();
    await expect(draftState).toHaveText('No unsaved changes');
    await expect(applyBtn).toBeDisabled();
    await snap('D after Apply');
    // Quiescence wait (maintainer decision 2027-01-01): Apply writes through
    // Monaco and the app re-parses on a debounce (full-ide-setup 600ms +
    // runParse 180ms ≈ 780ms). Let that parse:success land while the test is
    // paused so the rest of the flow runs against a settled AST instead of
    // racing the reload — a 1-in-8 load-dependent flake at
    // #bb-macro-len-vol_env (run 3) was never reproduced with diagnostics
    // attached. Every stage assertion below still runs, so a real draft loss
    // still fails the test; only the timing lottery is removed.
    await page.waitForTimeout(1200);
    await snap('D2 after re-parse');
    await checkVolume('D2 after re-parse', 'Waveform');

    // Canvas click-to-set paints a sample (draft again), Revert discards.
    await page.locator('.bb-inst-editor__wave-canvas').click({ position: { x: 12, y: 12 } });
    await expect(draftState).toHaveText('Draft — not written to the song');
    await page.getByRole('button', { name: 'Discard panel edits and reload from the editor' }).click();
    await expect(draftState).toHaveText('No unsaved changes');
    await snap('E after Revert');
    await checkVolume('E after Revert', 'Waveform');

    // Audition from the screen: pointer on a piano key sounds it…
    const whiteKey = page.locator('.bb-inst-editor__white').first();
    await whiteKey.dispatchEvent('pointerdown');
    await expect(whiteKey).toHaveClass(/is-active/);
    await whiteKey.dispatchEvent('pointerup');
    // …and computer keys preview while focus is inside the panel (not a field).
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Properties' }).click();
    await page.keyboard.down('a');
    await expect(page.locator('.bb-inst-editor__white.is-active, .bb-inst-editor__black.is-active').first()).toBeVisible();
    await page.keyboard.up('a');
    await snap('F after audition');
    await checkVolume('F after audition', 'Properties');

    // Subpattern attach locks software macros; detach unlocks them.
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Subpattern' }).click();
    await expect(page.locator('.bb-inst-editor__subpat')).toContainText('No subpattern attached');
    await page.selectOption('select[aria-label="Attach subpattern"]', 'body');
    await snap('G after attach');
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Macros' }).click();
    await expect(page.locator('.bb-inst-editor__macros')).toContainText('Software macros are locked while subpat is set.');
    await expect(page.locator('#bb-macro-len-vol_env')).toBeDisabled();
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Subpattern' }).click();
    await page.getByRole('button', { name: 'Detach', exact: true }).click();
    await page.locator('.bb-inst-editor__nav button', { hasText: 'Macros' }).click();
    await expect(page.locator('.bb-inst-editor__macros')).not.toContainText('Software macros are locked while subpat is set.');
    await expect(page.locator('#bb-macro-len-vol_env')).toBeEnabled();
    await snap('H after detach');

    expect(consoleErrors).toEqual([]);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `${message}\n\n--- stage diagnostics ---\n${diag.join('\n')}\n\n--- console errors ---\n${consoleErrors.join('\n') || '(none)'}`,
    );
  } finally {
    await electronApp.close();
  }
});
