import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  createDesktopSongPage,
  type DesktopSongPageHandle,
} from '../src/renderer/src/features/song-page/DesktopSongPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopSongPage', () => {
  let container: HTMLDivElement;
  let songPage: DesktopSongPageHandle;
  let applySource: jest.Mock;

  const FORM_SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat a = C4',
    'pat b = D4',
    'pat c = E4',
    'pat d = F4',
    'section verse {',
    '  mel = a b',
    '  bass = c',
    '}',
    'section chorus {',
    '  mel = d',
    '  bass = c',
    '}',
    'form main = verse, chorus, verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  /** Consecutive identical form entries (FixBrief review fix, PR #337). */
  const CONSECUTIVE_SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat a = C4',
    'pat b = D4',
    'pat c = E4',
    'section verse {',
    '  mel = a b',
    '}',
    'section chorus {',
    '  mel = c',
    '}',
    'form main = verse, verse, chorus',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    await act(async () => {
      songPage = createDesktopSongPage(container, { onApplySource: applySource });
    });
  });

  afterEach(async () => {
    await act(async () => songPage.dispose());
    container.remove();
  });

  async function open(source: string): Promise<void> {
    await act(async () => {
      songPage.update(source, parse(source));
    });
  }

  async function keyDown(target: HTMLElement | null, key: string, init: KeyboardEventInit = {}): Promise<void> {
    expect(target).not.toBeNull();
    await act(async () => {
      target!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...init }));
    });
  }

  function buttonByText(text: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find((el) => el.textContent === text);
  }

  it('renders sections, form and the vertical channel list', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
    expect(container.querySelector('[data-section-name="chorus"]')).not.toBeNull();
    expect(container.querySelector('.bb-song-page__form')?.textContent).toContain('verse');
    // Channel list: all 4 Game Boy hardware channels shown as rows
    const rows = container.querySelectorAll('.bb-song-page__channel-row');
    expect(rows.length).toBe(4);
    // Channel 1 is bound explicitly (role mel + instrument lead).
    // Channel 2 picks up role "bass" positionally (2nd role in section verse).
    // Channels 3-4 have no role and no instrument — unbound.
    expect(container.querySelector('.bb-song-page__channel-row[data-channel-id="1"]')).not.toBeNull();
    expect(container.querySelectorAll('.bb-song-page__channel-row--unbound').length).toBe(2);
    // No item-level editing chips
    expect(container.querySelector('[data-song-clip-role]')).toBeNull();
  });

  it('creates a rest-backed first section on a classic song without converting channels', async () => {
    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq main = a',
      'channel 1 => seq main',
      '',
    ].join('\n');
    await open(classic);
    expect(container.textContent).toContain('no sections');
    await act(async () => buttonByText('Create first section')!.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toMatch(/pat \w+_rest = \./);
    expect(next).toMatch(/section intro \{/);
    expect(next).toMatch(/form main = intro/);
    // Existing classic channel binding is preserved, not converted.
    expect(next).toContain('channel 1 => seq main');
  });

  it('clones the selected section with + New section', async () => {
    await open(FORM_SONG);
    await act(async () => buttonByText('+ New section')!.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('section verse_copy {');
    expect(next).toContain('form main = verse, verse_copy, chorus');
  });

  it('reorders the form with arrow keys', async () => {
    await open(FORM_SONG);
    const formChip = container.querySelector<HTMLElement>('[data-form-index="0"]');
    await keyDown(formChip, 'ArrowRight');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('form main = chorus, verse');
  });

  it('resolves form drop gaps by horizontal position, not vertical half', async () => {
    await open(FORM_SONG);
    const form = container.querySelector<HTMLElement>('.bb-song-page__form');
    expect(form).not.toBeNull();
    const chips = Array.from(form!.querySelectorAll<HTMLElement>('[data-form-index]'));
    expect(chips.length).toBe(3);
    // One flex row: every chip shares the same vertical band (top 0, bottom 40).
    chips.forEach((chip, i) => {
      chip.getBoundingClientRect = () =>
        ({ left: i * 110, width: 100, top: 0, height: 40, right: i * 110 + 100, bottom: 40, x: i * 110, y: 0, toJSON: () => ({}) }) as DOMRect;
    });
    // Drag chip 0 and hover the UPPER half of the row over chip 2's left half.
    await act(async () => {
      chips[0]!.dispatchEvent(new MouseEvent('dragstart', { bubbles: true }));
    });
    await act(async () => {
      form!.dispatchEvent(new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 250, clientY: 10 }));
    });
    // The gap must resolve before chip 2 (index 2) — the old upper-half match
    // returned index 0 regardless of horizontal position.
    const wraps = form!.querySelectorAll('.bb-song-page__form-chip-wrap');
    expect(wraps[0]!.querySelector('.bb-song-page__form-insert-marker')).toBeNull();
    expect(wraps[2]!.querySelector('.bb-song-page__form-insert-marker')).not.toBeNull();
    // Dropping moves chip 0 to gap 2: verse, chorus, verse → chorus, verse, verse.
    await act(async () => {
      form!.querySelector<HTMLElement>('[data-form-index="2"]')!
        .dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 250, clientY: 10 }));
    });
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('form main = chorus, verse, verse');
  });

  it('duplicates and removes form entries from the keyboard', async () => {
    await open(FORM_SONG);
    const formChip = container.querySelector<HTMLElement>('[data-form-index="0"]');
    await keyDown(formChip, 'd', { ctrlKey: true });
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('form main = verse, verse, chorus');

    // Form now has three entries; delete the second (the duplicate).
    await keyDown(container.querySelector<HTMLElement>('[data-form-index="1"]'), 'Delete');
    expect(applySource).toHaveBeenCalledTimes(2);
    expect(applySource.mock.calls[1][0]).toContain('form main = verse, chorus');
  });

  it('switches sections with arrow keys on the section tabs', async () => {
    await open(FORM_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await keyDown(tab, 'ArrowRight');
    expect(container.querySelector('[data-section-name="chorus"]')?.getAttribute('aria-selected')).toBe('true');
  });

  it('F2 on a section tab starts inline rename; Enter commits', async () => {
    await open(FORM_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await keyDown(tab, 'F2');
    const input = container.querySelector<HTMLInputElement>('.bb-song-page__rename');
    expect(input).not.toBeNull();

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter!.call(input, 'intro');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await keyDown(input, 'Enter');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('section intro {');
  });

  it('Escape cancels inline rename without changes', async () => {
    await open(FORM_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await keyDown(tab, 'F2');
    const input = container.querySelector<HTMLInputElement>('.bb-song-page__rename');
    await keyDown(input, 'Escape');
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__rename')).toBeNull();
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
  });

  it('Delete key on a section tab deletes the section', async () => {
    await open(FORM_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="chorus"]');
    await keyDown(tab, 'Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).not.toContain('section chorus {');
    expect(next).toContain('form main = verse');
  });

  it('opens section context menu with Shift+F10', async () => {
    await open(FORM_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await keyDown(tab, 'F10', { shiftKey: true });
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    expect(menu!.textContent).toContain('Rename');
    expect(menu!.textContent).toContain('Delete');
  });

  it('clears sections and shows empty state when the document is emptied (review #290 finding 5)', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();

    await act(async () => {
      songPage.update('', null);
    });

    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
  });

  it('accepts a valid section-free document after a section song without stale content (review #290)', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();

    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq main = a',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n');
    await open(classic);

    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();

    // A subsequent source-backed edit does not restore stale content.
    await open(classic.replace('pat a = C4 D4', 'pat a = E4 F4'));
    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
  });

  it('keeps the last good model only when the document does not parse (review #290)', async () => {
    await open(FORM_SONG);
    await act(async () => {
      songPage.update('section verse {', null); // unparseable mid-edit
    });
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
  });

  // ── Spec 124: Song metadata editor ──

  const META_SONG = [
    'chip gameboy',
    'song name "Grassland Dash"',
    'song artist "The BeatBax Team"',
    'song tags "original, platformer"',
    'song description "An upbeat theme."',
    'inst lead type=pulse1',
    'pat a = C4',
    'section verse {',
    '  mel = a',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    const proto = input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('renders metadata values from ast.metadata in the read view', async () => {
    await open(META_SONG);
    expect(container.querySelector('[data-metadata-value="name"]')?.textContent).toBe('Grassland Dash');
    expect(container.querySelector('[data-metadata-value="artist"]')?.textContent).toBe('The BeatBax Team');
    expect(container.querySelector('[data-metadata-value="tags"]')?.textContent).toBe('original, platformer');
    expect(container.querySelector('[data-metadata-value="description"]')?.textContent).toBe('An upbeat theme.');
  });

  it('shows "not set" for absent metadata fields', async () => {
    await open(FORM_SONG);
    const notSet = container.querySelectorAll('.bb-song-page__not-set');
    expect(notSet.length).toBeGreaterThan(0);
  });

  it('Edit button opens the in-place form with all four fields', async () => {
    await open(META_SONG);
    const editBtn = container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn');
    expect(editBtn).not.toBeNull();
    await act(async () => editBtn!.click());

    expect(container.querySelector('[data-metadata-field="name"]')).not.toBeNull();
    expect(container.querySelector('[data-metadata-field="artist"]')).not.toBeNull();
    expect(container.querySelector('[data-metadata-field="tags"]')).not.toBeNull();
    expect(container.querySelector('[data-metadata-field="description"]')).not.toBeNull();
    // Form is pre-filled with current values.
    expect((container.querySelector('[data-metadata-field="name"]') as HTMLInputElement).value).toBe('Grassland Dash');
    // Read view is hidden while editing.
    expect(container.querySelector('.bb-song-page__metadata-fields')).toBeNull();
  });

  it('Save commits each changed field as a separate onApplySource call (one undo per field)', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'New Title');
    setInputValue(container.querySelector('[data-metadata-field="artist"]') as HTMLInputElement, 'New Artist');

    await act(async () => buttonByText('Save changes')!.click());

    // Two changed fields = two onApplySource calls = two undo steps.
    expect(applySource).toHaveBeenCalledTimes(2);
    expect(applySource.mock.calls[0][0]).toContain('song name "New Title"');
    expect(applySource.mock.calls[1][0]).toContain('song artist "New Artist"');
    // Form closed after save.
    expect(container.querySelector('.bb-song-page__metadata-form')).toBeNull();
  });

  it('Save with no changes does not call onApplySource', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());
    await act(async () => buttonByText('Save changes')!.click());
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__metadata-form')).toBeNull();
  });

  it('Cancel discards pending edits without calling onApplySource', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'Discarded');
    await act(async () => buttonByText('Cancel')!.click());

    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__metadata-form')).toBeNull();
    // Read view restored with original values.
    expect(container.querySelector('[data-metadata-value="name"]')?.textContent).toBe('Grassland Dash');
  });

  it('Saving an emptied field removes its song line (FR-003)', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="artist"]') as HTMLInputElement, '');
    await act(async () => buttonByText('Save changes')!.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).not.toContain('song artist');
    expect(next).toContain('song name "Grassland Dash"');
  });

  it('Saving a previously-absent key inserts a new song line', async () => {
    await open(FORM_SONG); // no metadata lines
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'Brand New');
    await act(async () => buttonByText('Save changes')!.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('song name "Brand New"');
  });

  it('Tags field normalizes comma-separated input on save', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="tags"]') as HTMLInputElement, '  rock ,  pop ,,');
    await act(async () => buttonByText('Save changes')!.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('song tags "rock, pop"');
  });

  it('retains the draft and keeps the form open when onApplySource fails', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'Should Persist');

    // Make onApplySource reject the edit.
    applySource.mockReturnValue(false);
    await act(async () => buttonByText('Save changes')!.click());

    // Form stays open with the draft intact.
    expect(container.querySelector('.bb-song-page__metadata-form')).not.toBeNull();
    expect((container.querySelector('[data-metadata-field="name"]') as HTMLInputElement).value).toBe('Should Persist');
    // Notice is shown.
    expect(container.querySelector('.bb-song-page__notice')?.textContent).toContain('text changed');
  });

  it('retains remaining unsaved fields when a later write fails', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'First Change');
    setInputValue(container.querySelector('[data-metadata-field="artist"]') as HTMLInputElement, 'Second Change');

    // First call succeeds, second fails.
    applySource.mockReturnValueOnce(true).mockReturnValueOnce(false);
    await act(async () => buttonByText('Save changes')!.click());

    // Form stays open — the user can retry the remaining fields.
    expect(container.querySelector('.bb-song-page__metadata-form')).not.toBeNull();
    expect((container.querySelector('[data-metadata-field="name"]') as HTMLInputElement).value).toBe('First Change');
    expect((container.querySelector('[data-metadata-field="artist"]') as HTMLInputElement).value).toBe('Second Change');
  });

  it('retains the draft when the value cannot be represented in the grammar', async () => {
    await open(META_SONG);
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());

    // Multiline value containing """ cannot be serialized — upsertSongMeta
    // returns ok:false, and the form must retain the draft.
    setInputValue(container.querySelector('[data-metadata-field="description"]') as HTMLTextAreaElement, 'Line one\nHas """ inside');
    await act(async () => buttonByText('Save changes')!.click());

    // Form stays open with the draft intact and an error notice.
    expect(container.querySelector('.bb-song-page__metadata-form')).not.toBeNull();
    expect((container.querySelector('[data-metadata-field="description"]') as HTMLTextAreaElement).value).toBe('Line one\nHas """ inside');
    expect(container.querySelector('.bb-song-page__notice')?.textContent).toContain('not supported');
    expect(applySource).toHaveBeenCalledTimes(0);
  });

  // ── Spec 132: Song settings editor ──

  const SETTINGS_SONG = [
    'chip nes ntsc',
    'bpm 140',
    'stepsPerBar 4',
    'scale C major warn',
    'inst lead type=pulse1',
    'pat a = C4',
    'section verse {',
    '  mel = a',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  function settingsPanel(): HTMLElement {
    const panel = container.querySelector<HTMLElement>('.bb-song-page__settings-panel');
    expect(panel).not.toBeNull();
    return panel!;
  }

  async function openSettingsForm(): Promise<void> {
    await act(async () => {
      settingsPanel().querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click();
    });
  }

  function setSelectValue(select: HTMLSelectElement, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setter!.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function setStepsInput(value: string): Promise<void> {
    await act(async () => {
      setInputValue(settingsPanel().querySelector('[data-setting-field="stepsPerBar"]') as HTMLInputElement, value);
    });
  }

  async function setSettingSelect(field: string, value: string): Promise<void> {
    await act(async () => {
      setSelectValue(settingsPanel().querySelector(`[data-setting-field="${field}"]`) as HTMLSelectElement, value);
    });
  }

  it('summarizes current directive values below metadata', async () => {
    await open(SETTINGS_SONG);
    const panel = settingsPanel();
    expect(panel.querySelector('[data-setting-value="steps"]')?.textContent).toBe('4');
    expect(panel.querySelector('[data-setting-value="scale"]')?.textContent).toBe('C major (warn)');
    expect(panel.querySelector('[data-setting-value="region"]')?.textContent).toBe('NTSC');
    expect(panel.textContent).toContain('140');
    expect(panel.textContent).toContain('nes');
    // No fields open by default.
    expect(panel.querySelector('.bb-song-page__settings-form')).toBeNull();
  });

  it('shows the effective steps-per-bar default in the summary when the directive is absent', async () => {
    await open(FORM_SONG); // no stepsPerBar line
    // Summary always shows steps per bar (parser default 4), not only when set.
    expect(settingsPanel().querySelector('[data-setting-value="steps"]')?.textContent).toBe('4');
  });

  it('Edit settings opens the in-place form pre-filled from the AST', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();
    const panel = settingsPanel();
    expect(panel.querySelector('.bb-song-page__settings-summary')).toBeNull();
    expect((panel.querySelector('[data-setting-field="stepsPerBar"]') as HTMLInputElement).value).toBe('4');
    expect((panel.querySelector('[data-setting-field="scaleRoot"]') as HTMLSelectElement).value).toBe('C');
    expect((panel.querySelector('[data-setting-field="scaleMode"]') as HTMLSelectElement).value).toBe('major');
    expect((panel.querySelector('[data-setting-field="scaleEnforcement"]') as HTMLSelectElement).value).toBe('warn');
    expect((panel.querySelector('[data-setting-field="region"]') as HTMLSelectElement).value).toBe('ntsc');
    expect(panel.querySelector('[data-setting-field="tempo"]')?.textContent).toBe('140 BPM');
    // Chip identity is read-only (FR-005) — explained via the label's info tooltip.
    expect(panel.querySelector('[data-setting-field="chip"]')?.textContent).toBe('nes');
    expect(panel.querySelector('select[data-setting-field="chip"]')).toBeNull();
    expect(panel.querySelector('.bb-song-page__info-icon[aria-label*="read-only"]')).not.toBeNull();
  });

  it('shows a not-set root placeholder instead of scale controls when the song has no scale', async () => {
    await open(FORM_SONG);
    // Summary shows the scale as not set.
    expect(settingsPanel().querySelector('[data-setting-value="scale"]')?.textContent).toBe('not set');
    await openSettingsForm();
    const panel = settingsPanel();
    expect(panel.querySelector('[data-setting-field="region"]')).toBeNull();
    // The root select itself carries the opt-in: a "not set" placeholder.
    const root = panel.querySelector<HTMLSelectElement>('[data-setting-field="scaleRoot"]');
    expect(root).not.toBeNull();
    expect(root!.value).toBe('');
    expect(root!.querySelector('option[value=""]')?.textContent).toBe('not set');
    // Mode/enforcement stay hidden until a root is picked.
    expect(panel.querySelector('[data-setting-field="scaleMode"]')).toBeNull();
    expect(panel.querySelector('[data-setting-field="scaleEnforcement"]')).toBeNull();
    await setSettingSelect('scaleRoot', 'C');
    expect((panel.querySelector('[data-setting-field="scaleMode"]') as HTMLSelectElement).value).toBe('major');
    expect((panel.querySelector('[data-setting-field="scaleEnforcement"]') as HTMLSelectElement).value).toBe('warn');
    // Steps per bar still edits (effective default 4).
    expect((panel.querySelector('[data-setting-field="stepsPerBar"]') as HTMLInputElement).value).toBe('4');
  });

  it('adds a scale directive from visual mode in the same undoable save', async () => {
    await open(FORM_SONG);
    await openSettingsForm();
    await setSettingSelect('scaleRoot', 'C');
    await setSettingSelect('scaleMode', 'minor');
    await act(async () => buttonByText('Save settings')!.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('scale C minor');
    // Summary refreshes from the new source.
    expect(settingsPanel().querySelector('[data-setting-value="scale"]')?.textContent).toBe('C minor (warn)');
  });

  it('does not write a scale when the root stays not set', async () => {
    await open(FORM_SONG);
    await openSettingsForm();
    await act(async () => buttonByText('Save settings')!.click());
    expect(applySource).toHaveBeenCalledTimes(0);
  });

  it('routes tempo edits to onEditTempo instead of a duplicate bpm field', async () => {
    const onEditTempo = jest.fn();
    const c2 = document.createElement('div');
    document.body.appendChild(c2);
    let page2: DesktopSongPageHandle | null = null;
    await act(async () => {
      page2 = createDesktopSongPage(c2, { onApplySource: jest.fn(), onEditTempo });
    });
    await act(async () => {
      page2!.update(SETTINGS_SONG, parse(SETTINGS_SONG));
    });
    const panel = c2.querySelector<HTMLElement>('.bb-song-page__settings-panel')!;
    await act(async () => {
      panel.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click();
    });
    // No bpm input inside the settings form (FR-002).
    expect(panel.querySelector('input[data-setting-field="bpm"]')).toBeNull();
    await act(async () => {
      panel.querySelector<HTMLButtonElement>('[data-setting-action="edit-tempo"]')!.click();
    });
    expect(onEditTempo).toHaveBeenCalledTimes(1);
    await act(async () => page2!.dispose());
    c2.remove();
  });

  it('saves changed directives in one undoable edit', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();

    await setStepsInput('3');
    await setSettingSelect('scaleEnforcement', 'error');
    await setSettingSelect('region', 'pal');

    await act(async () => buttonByText('Save settings')!.click());

    // FR-009: one onApplySource call for the whole save.
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('stepsPerBar 3');
    expect(next).toContain('scale C major error');
    expect(next).toContain('chip nes pal');
    expect(next).toContain('bpm 140');
    // Form closed, summary refreshed from the new source.
    expect(container.querySelector('.bb-song-page__settings-form')).toBeNull();
    expect(settingsPanel().querySelector('[data-setting-value="steps"]')?.textContent).toBe('3');
    expect(settingsPanel().querySelector('[data-setting-value="region"]')?.textContent).toBe('PAL');
  });

  it('Save with no changes does not call onApplySource', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();
    await act(async () => buttonByText('Save settings')!.click());
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__settings-form')).toBeNull();
  });

  it('Cancel discards the draft without writing to source', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();
    await setStepsInput('7');
    await act(async () => buttonByText('Cancel')!.click());

    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__settings-form')).toBeNull();
    expect(settingsPanel().querySelector('[data-setting-value="steps"]')?.textContent).toBe('4');
  });

  it('rejects an invalid stepsPerBar value and keeps the form open', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();
    await setStepsInput('0');
    await act(async () => buttonByText('Save settings')!.click());

    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__settings-form')).not.toBeNull();
    expect(container.querySelector('.bb-song-page__notice')?.textContent).toContain('positive integer');
  });

  it('retains the draft and keeps the form open when onApplySource fails', async () => {
    await open(SETTINGS_SONG);
    await openSettingsForm();
    await setStepsInput('6');

    applySource.mockReturnValue(false);
    await act(async () => buttonByText('Save settings')!.click());

    expect(container.querySelector('.bb-song-page__settings-form')).not.toBeNull();
    expect((settingsPanel().querySelector('[data-setting-field="stepsPerBar"]') as HTMLInputElement).value).toBe('6');
    expect(container.querySelector('.bb-song-page__notice')?.textContent).toContain('text changed');
  });

  it('inserts a stepsPerBar directive when the song has none', async () => {
    await open(FORM_SONG); // no stepsPerBar line
    await openSettingsForm();
    await setStepsInput('3');
    await act(async () => buttonByText('Save settings')!.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('stepsPerBar 3');
  });

  // ── Spec 140: Song page compact overview ──

  const OVERVIEW_KEY = 'beatbax:song-page:overview-expanded';

  const OVERVIEW_SONG = [
    'chip nes ntsc',
    'song name "Grassland Dash"',
    'bpm 150',
    'scale C major warn',
    'inst lead type=pulse1',
    'pat a = C4',
    'section verse {',
    '  mel = a',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  function summaryBar(): HTMLElement {
    const bar = container.querySelector<HTMLElement>('.bb-song-page__summary-bar');
    expect(bar).not.toBeNull();
    return bar!;
  }

  function chevron(): HTMLButtonElement {
    const btn = container.querySelector<HTMLButtonElement>('.bb-song-page__summary-chevron');
    expect(btn).not.toBeNull();
    return btn!;
  }

  function overviewDiv(): HTMLElement {
    const div = container.querySelector<HTMLElement>('#bb-song-page-overview');
    expect(div).not.toBeNull();
    return div!;
  }

  async function clickChevron(): Promise<void> {
    await act(async () => chevron().click());
  }

  afterEach(() => {
    localStorage.removeItem(OVERVIEW_KEY);
  });

  it('renders name, tempo, chip and scale in the summary bar (FR-001)', async () => {
    await open(OVERVIEW_SONG);
    const bar = summaryBar();
    const items = bar.querySelectorAll('.bb-song-page__summary-item');
    expect(items.length).toBe(4);
    // Song name leads, bold, with the full name as hover tooltip.
    const name = bar.querySelector<HTMLElement>('.bb-song-page__summary-name')!;
    expect(name.textContent).toBe('Grassland Dash');
    expect(name.title).toBe('Grassland Dash');
    expect(bar.textContent).toContain('150 BPM');
    expect(bar.textContent).toContain('nes');
    expect(bar.textContent).toContain('C major');
    // Field labels are the small uppercase tags.
    const labels = Array.from(bar.querySelectorAll('.bb-song-page__summary-item b')).map((b) => b.textContent);
    expect(labels).toEqual(['Tempo', 'Chip', 'Scale']);
  });

  it('shows "Untitled" when the song has no name', async () => {
    await open(FORM_SONG);
    expect(summaryBar().querySelector('.bb-song-page__summary-name')?.textContent).toBe('Untitled');
  });

  it('shows "none" for the scale value when no scale is declared, styled like the other values', async () => {
    await open(FORM_SONG);
    const bar = summaryBar();
    const scaleItem = Array.from(bar.querySelectorAll<HTMLElement>('.bb-song-page__summary-item'))
      .find((el) => el.querySelector('b')?.textContent === 'Scale');
    expect(scaleItem).toBeDefined();
    expect(scaleItem!.textContent).toContain('none');
    expect(scaleItem!.textContent).not.toContain('no scale');
    // Maintainer UX review: no muted styling — the value matches the other entries.
    expect(bar.querySelector('.bb-song-page__summary-muted')).toBeNull();
  });

  it('omits tempo from the summary bar when no bpm directive is present', async () => {
    await open(FORM_SONG);
    const bar = summaryBar();
    expect(bar.textContent).not.toContain('BPM');
    // name · chip · scale remain.
    expect(bar.querySelectorAll('.bb-song-page__summary-item').length).toBe(3);
  });

  it('defaults to collapsed with the chevron reflecting state (FR-003, FR-006)', async () => {
    await open(OVERVIEW_SONG);
    expect(overviewDiv().className).toContain('bb-song-page__overview--collapsed');
    expect(chevron().getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem(OVERVIEW_KEY)).toBeNull();
    // Sections lead directly below the summary bar in the collapsed order.
    const children = Array.from(container.querySelector('.bb-song-page')!.children).map((el) => el.className);
    expect(children[0]).toContain('bb-song-page__summary-bar');
    expect(children[1]).toContain('bb-song-page__overview--collapsed');
    expect(children[2]).toContain('bb-song-page__block');
  });

  it('chevron expands and collapses the panels, persisting each state (FR-002, FR-006)', async () => {
    await open(OVERVIEW_SONG);
    await clickChevron();
    expect(overviewDiv().className).not.toContain('bb-song-page__overview--collapsed');
    expect(chevron().getAttribute('aria-expanded')).toBe('true');
    expect(localStorage.getItem(OVERVIEW_KEY)).toBe('true');

    await clickChevron();
    expect(overviewDiv().className).toContain('bb-song-page__overview--collapsed');
    expect(chevron().getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem(OVERVIEW_KEY)).toBe('false');
  });

  it('restores the expanded state from localStorage on mount (FR-006)', async () => {
    localStorage.setItem(OVERVIEW_KEY, 'true');
    const c2 = document.createElement('div');
    document.body.appendChild(c2);
    let page2: DesktopSongPageHandle | null = null;
    await act(async () => {
      page2 = createDesktopSongPage(c2, { onApplySource: jest.fn() });
    });
    await act(async () => {
      page2!.update(OVERVIEW_SONG, parse(OVERVIEW_SONG));
    });
    expect(c2.querySelector('#bb-song-page-overview')!.className).not.toContain('bb-song-page__overview--collapsed');
    expect(c2.querySelector('.bb-song-page__summary-chevron')!.getAttribute('aria-expanded')).toBe('true');
    await act(async () => page2!.dispose());
    c2.remove();
  });

  it('collapsing during metadata edit discards the draft (FR-008)', async () => {
    await open(META_SONG);
    await clickChevron(); // expand
    await act(async () => container.querySelector<HTMLButtonElement>('.bb-song-page__panel-edit-btn')!.click());
    setInputValue(container.querySelector('[data-metadata-field="name"]') as HTMLInputElement, 'Discarded');
    expect(container.querySelector('.bb-song-page__metadata-form')).not.toBeNull();

    await clickChevron(); // collapse mid-edit
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__metadata-form')).toBeNull();

    // Re-expanding shows the untouched read view.
    await clickChevron();
    expect(container.querySelector('[data-metadata-value="name"]')?.textContent).toBe('Grassland Dash');
  });

  it('collapsing during settings edit discards the draft (FR-008)', async () => {
    await open(SETTINGS_SONG);
    await clickChevron(); // expand
    await openSettingsForm();
    await setStepsInput('7');
    expect(container.querySelector('.bb-song-page__settings-form')).not.toBeNull();

    await clickChevron(); // collapse mid-edit
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.querySelector('.bb-song-page__settings-form')).toBeNull();

    await clickChevron(); // re-expand
    expect(settingsPanel().querySelector('[data-setting-value="steps"]')?.textContent).toBe('4');
  });

  it('chevron is a native button with an accessible name (FR-009)', async () => {
    await open(OVERVIEW_SONG);
    const btn = chevron();
    // Native buttons activate on Enter/Space in the browser; e2e covers the
    // actual key presses (jsdom does not implement key activation behavior).
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.type).toBe('button');
    expect(btn.getAttribute('aria-label')).toBe('Expand metadata and settings');
    expect(btn.getAttribute('aria-controls')).toBe('bb-song-page-overview');
    await clickChevron();
    expect(btn.getAttribute('aria-label')).toBe('Collapse metadata and settings');
  });

  it('renders the summary bar above the classic empty state', async () => {
    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq main = a',
      'channel 1 => seq main',
      '',
    ].join('\n');
    await open(classic);
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
    const children = Array.from(container.querySelector('.bb-song-page')!.children).map((el) => el.className);
    expect(children[0]).toContain('bb-song-page__summary-bar');
    // The chevron still expands Metadata/Settings below the bar.
    await clickChevron();
    expect(container.querySelector('#bb-song-page-overview')!.className).not.toContain('bb-song-page__overview--collapsed');
  });

  describe('playback visualisation (spec 139)', () => {
    async function pushPlayback(state: {
      sectionName: string | null;
      formEntryIndex: number | null;
      channelPatterns: Record<number, string>;
      channelPatternIndex?: Record<number, number>;
      channelInstruments?: Record<number, string>;
    } | null): Promise<void> {
      await act(async () => {
        songPage.setPlayback(
          state
            ? { channelPatternIndex: {}, channelInstruments: {}, ...state }
            : null,
        );
      });
    }

    function sectionButton(name: string): HTMLElement {
      const el = container.querySelector<HTMLElement>(`[data-section-name="${name}"]`);
      expect(el).not.toBeNull();
      return el!;
    }

    function formChip(index: number): HTMLElement {
      const el = container.querySelector<HTMLElement>(`[data-form-index="${index}"]`);
      expect(el).not.toBeNull();
      return el!;
    }

    function rowChips(channelId: number): HTMLElement[] {
      const row = container.querySelector<HTMLElement>(`.bb-song-page__channel-row[data-channel-id="${channelId}"]`);
      expect(row).not.toBeNull();
      return Array.from(row!.querySelectorAll<HTMLElement>('.bb-song-page__pattern-chip'));
    }

    function playingChips(channelId: number): string[] {
      return rowChips(channelId)
        .filter((chip) => chip.className.includes('bb-song-page__pattern-chip--playing'))
        .map((chip) => chip.textContent ?? '');
    }

    function playingChipIndex(channelId: number): number {
      return rowChips(channelId).findIndex((chip) =>
        chip.className.includes('bb-song-page__pattern-chip--playing'),
      );
    }

    function playingInstLabels(): string[] {
      return Array.from(container.querySelectorAll<HTMLElement>('.bb-song-page__channel-playing-inst'))
        .map((el) => el.textContent ?? '');
    }

    it('renders the indicator classes from setPlayback and clears them on null (T033)', async () => {
      await open(FORM_SONG);
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'a', 2: 'c' },
        channelPatternIndex: { 1: 0, 2: 0 },
        channelInstruments: { 1: 'lead', 2: 'lead' },
      });

      expect(sectionButton('verse').className).toContain('bb-song-page__section--playing');
      expect(sectionButton('chorus').className).not.toContain('bb-song-page__section--playing');
      expect(formChip(0).className).toContain('bb-song-page__form-clip--playing');
      expect(formChip(1).className).not.toContain('bb-song-page__form-clip--playing');
      expect(formChip(2).className).not.toContain('bb-song-page__form-clip--playing');
      expect(playingChips(1)).toEqual(['a']);
      expect(playingChips(2)).toEqual(['c']);
      // Sounding-instrument labels appear by the chips while playing.
      expect(playingInstLabels()).toEqual(['lead', 'lead']);
      // Unbound rows (3-4) never render indicators.
      expect(playingChips(3)).toEqual([]);
      expect(playingChips(4)).toEqual([]);

      await pushPlayback(null);
      expect(container.querySelector('.bb-song-page__section--playing')).toBeNull();
      expect(container.querySelector('.bb-song-page__form-clip--playing')).toBeNull();
      expect(container.querySelector('.bb-song-page__pattern-chip--playing')).toBeNull();
      expect(playingInstLabels()).toEqual([]);
    });

    it('never indicates unbound rows even when the playback state carries their id (T033)', async () => {
      await open(FORM_SONG);
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'a', 3: 'a', 4: 'a' },
        channelPatternIndex: { 1: 0, 3: 0, 4: 0 },
      });
      expect(playingChips(3)).toEqual([]);
      expect(playingChips(4)).toEqual([]);
      expect(container.querySelectorAll('.bb-song-page__channel-row--unbound .bb-song-page__pattern-chip--playing').length).toBe(0);
    });

    it('renders whole-song chips in playback order and highlights only the sounding occurrence', async () => {
      await open(FORM_SONG);
      // form main = verse, chorus, verse — channel 1 (role mel) renders
      // verse(a, b) + chorus(d) + verse(a, b) as one timeline.
      expect(rowChips(1).map((chip) => chip.textContent)).toEqual(['a', 'b', 'd', 'a', 'b']);
      expect(rowChips(1).map((chip) => chip.getAttribute('data-chip-section'))).toEqual([
        'verse', 'verse', 'chorus', 'verse', 'verse',
      ]);

      // First verse, first pattern: occurrence 0 — not the same-name chip at 3.
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'a' },
        channelPatternIndex: { 1: 0 },
      });
      expect(playingChips(1)).toEqual(['a']);
      expect(playingChipIndex(1)).toBe(0);

      // Second verse entry (form entry 2): the master pattern "a" sounds
      // again — only its own occurrence chip (global index 3) highlights.
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 2,
        channelPatterns: { 1: 'a' },
        channelPatternIndex: { 1: 3 },
      });
      expect(playingChips(1)).toEqual(['a']);
      expect(playingChipIndex(1)).toBe(3);
    });

    it('follow playback moves the displayed section to the sounding section (T030b)', async () => {
      await open(FORM_SONG);
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');

      await pushPlayback({
        sectionName: 'chorus',
        formEntryIndex: 1,
        channelPatterns: { 1: 'd', 2: 'c' },
        channelPatternIndex: { 1: 2, 2: 1 },
      });
      // Follow: the selected section moved to the playing section...
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');
      expect(sectionButton('verse').className).not.toContain('bb-song-page__section--active');
      // ...the channel rows keep the whole-song timeline (they no longer
      // re-render per selected section) and the sounding chip is highlighted.
      expect(rowChips(1).map((chip) => chip.textContent)).toEqual(['a', 'b', 'd', 'a', 'b']);
      expect(playingChips(1)).toEqual(['d']);
      expect(playingChipIndex(1)).toBe(2);
      expect(formChip(1).className).toContain('bb-song-page__form-clip--playing');
    });

    it('advances the sounding chip within a row as the playback state changes (T041)', async () => {
      await open(FORM_SONG);
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'a', 2: 'c' },
        channelPatternIndex: { 1: 0, 2: 0 },
      });
      expect(playingChips(1)).toEqual(['a']);
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'b', 2: 'c' },
        channelPatternIndex: { 1: 1, 2: 0 },
      });
      expect(playingChips(1)).toEqual(['b']);
      expect(playingChipIndex(1)).toBe(1);
      expect(playingChips(2)).toEqual(['c']);
    });

    it('manual section click overrides follow until the next boundary, then follow resumes (T030b/T041)', async () => {
      await open(FORM_SONG);
      await pushPlayback({
        sectionName: 'chorus',
        formEntryIndex: 1,
        channelPatterns: { 1: 'd', 2: 'c' },
        channelPatternIndex: { 1: 2, 2: 1 },
      });
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');

      // Manual click on verse while chorus is playing → override.
      await act(async () => {
        sectionButton('verse').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');
      // The channel rows are whole-song timelines: the selection no longer
      // changes them, and the sounding chip keeps its highlight.
      expect(rowChips(1).map((chip) => chip.textContent)).toEqual(['a', 'b', 'd', 'a', 'b']);
      expect(playingChips(1)).toEqual(['d']);

      // Same-section push (pattern boundary inside chorus): override holds.
      await pushPlayback({
        sectionName: 'chorus',
        formEntryIndex: 1,
        channelPatterns: { 1: 'd', 2: 'c' },
        channelPatternIndex: { 1: 2, 2: 1 },
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');

      // Next section boundary (playback crosses into verse): override clears
      // and follow resumes — selection tracks the playing section.
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 2,
        channelPatterns: { 1: 'a', 2: 'c' },
        channelPatternIndex: { 1: 3, 2: 2 },
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');
      expect(playingChips(1)).toEqual(['a']);
      expect(playingChipIndex(1)).toBe(3);

      // Follow is active again: the next boundary moves the selection.
      await pushPlayback({
        sectionName: 'chorus',
        formEntryIndex: 1,
        channelPatterns: { 1: 'd', 2: 'c' },
        channelPatternIndex: { 1: 2, 2: 1 },
      });
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');
      expect(playingChips(1)).toEqual(['d']);
    });

    it('resumes follow at a repeated-section boundary (consecutive identical entries)', async () => {
      await open(CONSECUTIVE_SONG);
      // First verse plays (form entry 0).
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'a' },
        channelPatternIndex: { 1: 0 },
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');

      // Manual click on chorus during the FIRST verse → override.
      await act(async () => {
        sectionButton('chorus').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');

      // Same occurrence (pattern boundary inside the first verse): the
      // override holds.
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 0,
        channelPatterns: { 1: 'b' },
        channelPatternIndex: { 1: 1 },
      });
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');

      // Next boundary: the SECOND verse (form entry 1) — same section name,
      // new occurrence. Follow must resume here; name-only tracking kept
      // the override until the chorus (FixBrief review finding, PR #337).
      await pushPlayback({
        sectionName: 'verse',
        formEntryIndex: 1,
        channelPatterns: { 1: 'a' },
        channelPatternIndex: { 1: 2 },
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');
      expect(sectionButton('chorus').className).not.toContain('bb-song-page__section--active');
    });

    it('stop ends follow and keeps the selection (T030b)', async () => {
      await open(FORM_SONG);
      await pushPlayback({
        sectionName: 'chorus',
        formEntryIndex: 1,
        channelPatterns: { 1: 'd', 2: 'c' },
        channelPatternIndex: { 1: 2, 2: 1 },
      });
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');

      await pushPlayback(null);
      // Indicators cleared, selection kept.
      expect(container.querySelector('.bb-song-page__section--playing')).toBeNull();
      expect(sectionButton('chorus').className).toContain('bb-song-page__section--active');

      // Follow has ended: a manual selection now stays put (no override
      // lingers from before the stop).
      await act(async () => {
        sectionButton('verse').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(sectionButton('verse').className).toContain('bb-song-page__section--active');
    });
  });
});
