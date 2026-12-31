import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  createDesktopSongPage,
  type DesktopSongPageHandle,
  type EditSequenceInfo,
} from '../src/renderer/src/features/song-page/DesktopSongPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopSongPage chrome (spec 133)', () => {
  let container: HTMLDivElement;
  let songPage: DesktopSongPageHandle;
  let applySource: jest.Mock;
  let editSequence: jest.Mock<void, [EditSequenceInfo]>;
  let editPattern: jest.Mock<void, [string]>;
  let navigateToSection: jest.Mock<void, [string]>;

  const META_SONG = [
    'chip gameboy',
    'bpm 140',
    'stepsPerBar 16',
    'scale C major warn',
    'song name "Crypt of Fallen Kings"',
    'song artist "BeatBax Team"',
    'song tags "demo, upbeat"',
    'song description "A fast-paced chiptune soundtrack."',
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

  const NES_SONG = [
    'chip nes ntsc',
    'bpm 120',
    'inst lead type=pulse1',
    'pat a = C4',
    'seq hook = a',
    'section verse {',
    '  mel = hook',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    editSequence = jest.fn();
    editPattern = jest.fn();
    navigateToSection = jest.fn();
    await act(async () => {
      songPage = createDesktopSongPage(container, {
        onApplySource: applySource,
        onEditSequence: editSequence,
        onEditPattern: editPattern,
        onNavigateToSection: navigateToSection,
      });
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

  // ── T012: metadata + settings display panels ───────────────────────────

  it('renders the metadata panel with name/artist/tags/description from ast.metadata', async () => {
    await open(META_SONG);
    const panel = container.querySelector('.bb-song-page__metadata-panel');
    expect(panel).not.toBeNull();
    expect(panel!.querySelector('[data-metadata-value="name"]')?.textContent).toBe('Crypt of Fallen Kings');
    expect(panel!.querySelector('[data-metadata-value="artist"]')?.textContent).toBe('BeatBax Team');
    expect(panel!.querySelector('[data-metadata-value="tags"]')?.textContent).toBe('demo, upbeat');
    expect(panel!.querySelector('[data-metadata-value="description"]')?.textContent).toBe('A fast-paced chiptune soundtrack.');
  });

  it('renders the settings summary with tempo/steps/scale/chip', async () => {
    await open(META_SONG);
    const panel = container.querySelector('.bb-song-page__settings-panel');
    expect(panel).not.toBeNull();
    const text = panel!.textContent ?? '';
    expect(text).toContain('Tempo');
    expect(text).toContain('140');
    expect(text).toContain('Steps per bar');
    expect(text).toContain('Scale');
    expect(text).toContain('Chip');
    expect(text).toContain('gameboy');
  });

  it('shows Region only for NES/SMS chips, not Game Boy', async () => {
    await open(META_SONG);
    const gbPanel = container.querySelector('.bb-song-page__settings-panel');
    expect(gbPanel!.textContent).not.toContain('Region');

    await open(NES_SONG);
    const nesPanel = container.querySelector('.bb-song-page__settings-panel');
    expect(nesPanel!.textContent).toContain('Region');
    expect(nesPanel!.textContent).toContain('NTSC');
  });

  // ── T014: vertical channel list (decision 14) ──────────────────────────

  it('renders all hardware channels as rows with label, description, and instrument select', async () => {
    await open(META_SONG);
    const rows = container.querySelectorAll<HTMLElement>('.bb-song-page__channel-row');
    // Game Boy has 4 hardware channels
    expect(rows.length).toBe(4);

    // Channel 1: Pulse 1, bound to role mel + instrument lead
    const ch1 = container.querySelector<HTMLElement>('.bb-song-page__channel-row[data-channel-id="1"]');
    expect(ch1).not.toBeNull();
    expect(ch1!.classList.contains('bb-song-page__channel-row--unbound')).toBe(false);
    expect(ch1!.querySelector('.bb-song-page__channel-chip')?.textContent).toBe('1');
    expect(ch1!.querySelector('.bb-song-page__channel-hw b')?.textContent).toBe('Pulse 1');
    expect(ch1!.querySelector('.bb-song-page__channel-hw small')?.textContent).toBeTruthy();
    // Role tag shown
    expect(ch1!.querySelector('.bb-song-page__channel-role-tag')?.textContent).toBe('mel');
    // Default Instrument label + select shows current value
    expect(ch1!.querySelector('.bb-song-page__channel-field-label')?.textContent).toBe('Default Instrument');
    const select = ch1!.querySelector<HTMLSelectElement>('.bb-song-page__instrument-select');
    expect(select).not.toBeNull();
    expect(select!.value).toBe('lead');
    // Channel colour via --bb-channel
    expect(ch1!.style.getPropertyValue('--bb-channel')).toBeTruthy();
  });

  it('shows pattern chips for the whole song in playback order', async () => {
    await open(META_SONG);
    const ch1 = container.querySelector<HTMLElement>('.bb-song-page__channel-row[data-channel-id="1"]');
    const chips = ch1!.querySelectorAll('.bb-song-page__pattern-chip');
    // form main = verse, verse; mel = hook (a single sequence) in section
    // verse → one chip per form entry, in playback order.
    expect(chips.length).toBe(2);
    expect(chips[0]!.textContent).toBe('hook');
    expect(chips[1]!.textContent).toBe('hook');
    expect(chips[0]!.getAttribute('data-chip-section')).toBe('verse');
    // No Edit sequence button, no counts text
    expect(ch1!.querySelector('.bb-song-page__edit-sequence')).toBeNull();
    expect(ch1!.querySelector('.bb-song-page__channel-plays')?.textContent).not.toContain('patterns ·');
  });

  it('greys out unbound channels and shows "Not bound in this song"', async () => {
    await open(META_SONG);
    // Channel 2 picks up role "bass" positionally (2nd role in section verse).
    const ch2 = container.querySelector<HTMLElement>('.bb-song-page__channel-row[data-channel-id="2"]');
    expect(ch2).not.toBeNull();
    expect(ch2!.classList.contains('bb-song-page__channel-row--unbound')).toBe(false);
    expect(ch2!.querySelector('.bb-song-page__channel-role-tag')?.textContent).toBe('bass');
    // bass = a b per form entry; form main = verse, verse → four chips.
    const ch2Chips = ch2!.querySelectorAll('.bb-song-page__pattern-chip');
    expect(ch2Chips.length).toBe(4);
    expect(ch2Chips[0]!.textContent).toBe('a');
    expect(ch2Chips[1]!.textContent).toBe('b');
    expect(ch2Chips[2]!.textContent).toBe('a');
    expect(ch2Chips[3]!.textContent).toBe('b');

    // Channels 3-4 have no role (positional or explicit) and no instrument
    for (const id of [3, 4]) {
      const row = container.querySelector<HTMLElement>(`.bb-song-page__channel-row[data-channel-id="${id}"]`);
      expect(row).not.toBeNull();
      expect(row!.classList.contains('bb-song-page__channel-row--unbound')).toBe(true);
      expect(row!.querySelector('.bb-song-page__channel-plays')?.textContent).toContain('Not bound');
      // Instrument select still present (user can bind from here)
      expect(row!.querySelector('.bb-song-page__instrument-select')).not.toBeNull();
      // No pattern chips for unbound channels
      expect(row!.querySelector('.bb-song-page__pattern-chip')).toBeNull();
    }
  });

  it('clicking a sequence chip calls onEditSequence with section/role/sequence', async () => {
    await open(META_SONG);
    const chip = container.querySelector<HTMLButtonElement>('.bb-song-page__channel-row[data-channel-id="1"] .bb-song-page__pattern-chip');
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toBe('hook');
    await act(async () => {
      chip!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(editSequence).toHaveBeenCalledTimes(1);
    expect(editSequence).toHaveBeenCalledWith({
      section: 'verse',
      role: 'mel',
      sequence: 'hook',
    });
  });

  it('clicking a pattern chip calls onEditPattern with the pattern name', async () => {
    await open(META_SONG);
    // Channel 2 has role "bass" with items [a, b] (both patterns)
    const chip = container.querySelector<HTMLButtonElement>('.bb-song-page__channel-row[data-channel-id="2"] .bb-song-page__pattern-chip');
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toBe('a');
    await act(async () => {
      chip!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(editPattern).toHaveBeenCalledTimes(1);
    expect(editPattern).toHaveBeenCalledWith('a');
  });

  it('instrument select change calls onApplySource with channel assignment', async () => {
    await open(META_SONG);
    // Channel 2 is unbound — select an instrument for it
    const select = container.querySelector<HTMLSelectElement>('.bb-song-page__channel-row[data-channel-id="2"] .bb-song-page__instrument-select');
    expect(select).not.toBeNull();
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter!.call(select, 'lead');
      select!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('channel 2 => inst lead');
  });

  // ── UX review: double-click navigation ─────────────────────────────────

  it('double-click on a section button calls onNavigateToSection', async () => {
    await open(META_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    expect(tab).not.toBeNull();
    await act(async () => {
      tab!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    expect(navigateToSection).toHaveBeenCalledTimes(1);
    expect(navigateToSection).toHaveBeenCalledWith('verse');
  });

  it('double-click on a form chip calls onNavigateToSection', async () => {
    await open(META_SONG);
    const chip = container.querySelector<HTMLElement>('[data-form-index="0"]');
    expect(chip).not.toBeNull();
    await act(async () => {
      chip!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    expect(navigateToSection).toHaveBeenCalledTimes(1);
    expect(navigateToSection).toHaveBeenCalledWith('verse');
  });

  // ── UX review: info icons ──────────────────────────────────────────────

  it('renders info icons with tooltip text instead of long helper spans', async () => {
    await open(META_SONG);
    const icons = container.querySelectorAll('.bb-song-page__info-icon');
    expect(icons.length).toBeGreaterThanOrEqual(3); // Sections, Form, Channels
    const sectionsIcon = icons[0]!;
    // Help text lives on the design-system Tooltip trigger (aria-label); the
    // native title attribute is intentionally absent (unreliable in Electron
    // on macOS) — the Tooltip component renders the popup on hover.
    expect(sectionsIcon.getAttribute('aria-label')).toContain('parts of this song');
    expect(sectionsIcon.getAttribute('title')).toBeNull();
  });

  // ── UX review: FORM title + inline form name ───────────────────────────

  it('renders FORM label with info icon above the inline form name row', async () => {
    await open(META_SONG);
    const labels = Array.from(container.querySelectorAll('.bb-song-page__label'));
    const formLabel = labels.find((el) => el.textContent?.startsWith('Form'));
    expect(formLabel).toBeDefined();
    expect(formLabel!.querySelector('.bb-song-page__info-icon')).not.toBeNull();
    // Form name is inline with chips, not a heading above them
    const formName = container.querySelector('.bb-song-page__form-name');
    expect(formName).not.toBeNull();
    expect(formName!.textContent).toBe('main');
    const formRow = container.querySelector('.bb-song-page__form-row');
    expect(formRow).not.toBeNull();
    expect(formRow!.contains(formName!)).toBe(true);
    expect(formRow!.querySelector('.bb-song-page__form')).not.toBeNull();
  });

  // ── T017: Sections/Form collapse (FR-008, decision 8) ─────────────────

  it('hides the Form row when form matches declaration order exactly', async () => {
    const redundant = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section verse { mel = a }',
      'section chorus { mel = a }',
      'form main = verse, chorus',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(redundant);
    expect(container.querySelector('.bb-song-page__form-row')).toBeNull();
    // Sections row still renders
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();
    expect(container.querySelector('[data-section-name="chorus"]')).not.toBeNull();
  });

  it('shows the Form row when the form has repeats', async () => {
    await open(META_SONG); // form main = verse, verse
    expect(container.querySelector('.bb-song-page__form-row')).not.toBeNull();
  });

  it('shows the Form row when form order differs from declaration order', async () => {
    const reordered = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section verse { mel = a }',
      'section chorus { mel = a }',
      'form main = chorus, verse',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(reordered);
    expect(container.querySelector('.bb-song-page__form-row')).not.toBeNull();
  });

  it('shows the Form row when the form omits a section', async () => {
    const partial = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section verse { mel = a }',
      'section chorus { mel = a }',
      'section bridge { mel = a }',
      'form main = verse, chorus',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(partial);
    expect(container.querySelector('.bb-song-page__form-row')).not.toBeNull();
  });

  it('shows a "Show form" toggle when the form is collapsed; clicking reveals the Form row', async () => {
    const redundant = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section verse { mel = a }',
      'section chorus { mel = a }',
      'form main = verse, chorus',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(redundant);
    // Form row is hidden, toggle button is visible
    expect(container.querySelector('.bb-song-page__form-row')).toBeNull();
    const toggle = container.querySelector<HTMLButtonElement>('.bb-song-page__section--toggle-form');
    expect(toggle).not.toBeNull();
    expect(toggle!.textContent).toBe('+ Show form');
    expect(toggle!.getAttribute('aria-expanded')).toBe('false');

    // Click to reveal
    await act(async () => {
      toggle!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('.bb-song-page__form-row')).not.toBeNull();
    expect(toggle!.textContent).toBe('− Hide form');
    expect(toggle!.getAttribute('aria-expanded')).toBe('true');

    // Click again to hide
    await act(async () => {
      toggle!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('.bb-song-page__form-row')).toBeNull();
    expect(toggle!.textContent).toBe('+ Show form');
  });

  it('does not show the toggle when the form is not redundant', async () => {
    await open(META_SONG); // form has repeats — not redundant
    expect(container.querySelector('.bb-song-page__section--toggle-form')).toBeNull();
    expect(container.querySelector('.bb-song-page__form-row')).not.toBeNull();
  });

  // ── UX review: context menus use shared vocabulary ─────────────────────

  it('section context menu uses bb-pgrid__context-menu vocabulary with shortcut hints', async () => {
    await open(META_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await act(async () => {
      tab!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    });
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    expect(menu!.querySelector('.bb-pgrid__context-menu-item')).not.toBeNull();
    // F2 shortcut hint on Rename
    const renameItem = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'))
      .find((el) => el.textContent?.includes('Rename'));
    expect(renameItem).toBeDefined();
    expect(renameItem!.querySelector('.bb-pgrid__context-menu-shortcut')?.textContent).toBe('F2');
    // Danger variant on Delete
    const deleteItem = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'))
      .find((el) => el.textContent?.includes('Delete'));
    expect(deleteItem!.classList.contains('bb-pgrid__context-menu-item--danger')).toBe(true);
  });

  it('form chip context menu uses bb-pgrid__context-menu with shortcut hints', async () => {
    await open(META_SONG);
    const chip = container.querySelector<HTMLElement>('[data-form-index="0"]');
    await act(async () => {
      chip!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    });
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    const dupItem = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'))
      .find((el) => el.textContent?.includes('Duplicate'));
    expect(dupItem).toBeDefined();
    expect(dupItem!.querySelector('.bb-pgrid__context-menu-shortcut')?.textContent).toBe('Ctrl+D');
  });

  // ── UX review: inline rename ───────────────────────────────────────────

  it('rename input renders in-place of the section button, not appended at row end', async () => {
    await open(META_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await act(async () => {
      tab!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    });
    const renameItem = Array.from(container.querySelectorAll<HTMLElement>('.bb-pgrid__context-menu-item'))
      .find((el) => el.textContent?.includes('Rename'));
    await act(async () => renameItem!.click());

    const input = container.querySelector<HTMLInputElement>('.bb-song-page__rename');
    expect(input).not.toBeNull();
    expect(input!.value).toBe('verse');
    // The input replaces the button in the sections row — same parent
    const sectionsRow = container.querySelector('.bb-song-page__sections');
    expect(sectionsRow!.contains(input!)).toBe(true);
    // The original button is gone (replaced by input)
    expect(container.querySelector('[data-section-name="verse"]')).toBeNull();
  });

  it('F2 key on a section button starts inline rename', async () => {
    await open(META_SONG);
    const tab = container.querySelector<HTMLElement>('[data-section-name="verse"]');
    await act(async () => {
      tab!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'F2' }));
    });
    const input = container.querySelector<HTMLInputElement>('.bb-song-page__rename');
    expect(input).not.toBeNull();
    expect(input!.value).toBe('verse');
  });

  // ── T011: classic empty state ──────────────────────────────────────────

  it('renders the classic empty state with Create first section for section-less songs', async () => {
    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq main = a',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n');
    await open(classic);
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
    expect(container.querySelector('.bb-song-page__empty-notice')).not.toBeNull();
    const btn = Array.from(container.querySelectorAll('button')).find((el) => el.textContent === 'Create first section');
    expect(btn).toBeDefined();
    // Metadata/settings panels still render above the empty state
    expect(container.querySelector('.bb-song-page__overview')).not.toBeNull();
  });
});
