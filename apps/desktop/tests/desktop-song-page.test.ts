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
    'form main = verse, chorus',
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

  function chip(role: string, index: number): HTMLElement | null {
    return container.querySelector(`[data-song-clip-role="${role}"][data-song-clip-index="${index}"]`);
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

  it('renders sections, form and role lanes', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
    expect(container.querySelector('[data-section-name="chorus"]')).not.toBeNull();
    expect(container.querySelector('.bb-song-page__form')?.textContent).toContain('verse');
    expect(chip('mel', 0)?.textContent).toContain('a');
    expect(chip('mel', 1)?.textContent).toContain('b');
    expect(chip('bass', 0)?.textContent).toContain('c');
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

  it('moves a role item left/right with arrow keys (one edit each)', async () => {
    await open(FORM_SONG);
    // mel = a b → move index 0 right → b a
    await keyDown(chip('mel', 0), 'ArrowRight');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('mel = b a');

    // At the start now, ArrowLeft is a no-op; moving index 1 left restores a b.
    await keyDown(chip('mel', 0), 'ArrowLeft');
    expect(applySource).toHaveBeenCalledTimes(1);
    await keyDown(chip('mel', 1), 'ArrowLeft');
    expect(applySource).toHaveBeenCalledTimes(2);
    expect(applySource.mock.calls[1][0]).toContain('mel = a b');
  });

  it('removes a role item with Delete and refuses the last item', async () => {
    await open(FORM_SONG);
    await keyDown(chip('mel', 0), 'Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('mel = b');

    // bass has a single item — Delete must be refused (no edit).
    applySource.mockClear();
    await keyDown(chip('bass', 0), 'Delete');
    expect(applySource).toHaveBeenCalledTimes(0);
    expect(container.textContent).toContain('Cannot delete the last item');
  });

  it('moves an item across roles with ArrowDown (single edit)', async () => {
    await open(FORM_SONG);
    // Move `a` from mel[0] down to bass at the same index → mel = b, bass = a c
    await keyDown(chip('mel', 0), 'ArrowDown');
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('mel = b');
    expect(next).toContain('bass = a c');
  });

  it('reorders the form with arrow keys', async () => {
    await open(FORM_SONG);
    const formChip = container.querySelector<HTMLElement>('[data-form-index="0"]');
    await keyDown(formChip, 'ArrowRight');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('form main = chorus, verse');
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
    expect(chip('mel', 0)?.textContent).toContain('d');
  });

  it('opens a role context menu with Shift+F10 and removes the item', async () => {
    await open(FORM_SONG);
    const melChip = chip('mel', 0);
    await keyDown(melChip, 'F10', { shiftKey: true });
    const remove = Array.from(container.querySelectorAll<HTMLElement>('[role="menu"] button'))
      .find((el) => el.textContent === 'Remove');
    expect(remove).toBeDefined();
    await act(async () => remove!.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('mel = b');
  });

  it('inserts a pattern or sequence into a role via the chooser', async () => {
    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'pat b = D4',
      'seq fill = a b',
      'section verse {',
      '  mel = a',
      '  bass = b',
      '}',
      'form main = verse',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(song);

    await keyDown(chip('mel', 0), 'F10', { shiftKey: true });
    const insertAfter = Array.from(container.querySelectorAll<HTMLElement>('[role="menu"] button'))
      .find((el) => el.textContent === 'Insert after…');
    expect(insertAfter).toBeDefined();
    await act(async () => insertAfter!.click());

    const select = container.querySelector<HTMLSelectElement>('select[aria-label="Insert pattern or sequence"]');
    expect(select).not.toBeNull();
    const optionValues = Array.from(select!.options).map((option) => option.value);
    expect(optionValues).toContain('a');
    expect(optionValues).toContain('fill'); // sequences are listed too

    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter!.call(select, 'fill');
      select!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('mel = a fill');
  });

  it('inserts at the front of a role with Insert before…', async () => {
    await open(FORM_SONG);
    await keyDown(chip('mel', 0), 'F10', { shiftKey: true });
    const insertBefore = Array.from(container.querySelectorAll<HTMLElement>('[role="menu"] button'))
      .find((el) => el.textContent === 'Insert before…');
    expect(insertBefore).toBeDefined();
    await act(async () => insertBefore!.click());

    const select = container.querySelector<HTMLSelectElement>('select[aria-label="Insert pattern or sequence"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter!.call(select, 'c');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('mel = c a b');
  });

  it('clears sections, clips and selection when the document is emptied (review #290 finding 5)', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
    expect(chip('mel', 0)).not.toBeNull();

    await act(async () => {
      songPage.update('', null);
    });

    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
    expect(container.querySelector('[data-song-clip-role]')).toBeNull();
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
  });

  it('accepts a valid section-free document after a section song without stale clips (review #290)', async () => {
    await open(FORM_SONG);
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
    expect(chip('mel', 0)).not.toBeNull();

    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq main = a',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n');
    await open(classic);

    // Model and source both switch to the section-free document.
    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
    expect(container.querySelector('[data-song-clip-role]')).toBeNull();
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
    expect(chip('mel', 0)).not.toBeNull();
  });
});
