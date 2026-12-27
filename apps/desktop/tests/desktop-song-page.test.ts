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
});
