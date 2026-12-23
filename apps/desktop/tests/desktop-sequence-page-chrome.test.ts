/**
 * Spec 126: Sequence page mockup conformance — page chrome tests (T013).
 *
 * Covers: grid-tools row (Banks toggle, label, Follow chip, Zoom chip),
 * "Opened from Song" context bar, context menu presentation (separators,
 * shortcut column, danger delete, Copy/Paste entries), and drag refuse
 * presentation.
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { settingPatternGridAutoFollow } from '@beatbax/app-core/stores/settings.store';

import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
} from '../src/renderer/src/features/pattern-grid/DesktopPatternGrid';
import {
  createDesktopBankDrawer,
  type DesktopBankDrawerHandle,
} from '../src/renderer/src/features/bank-drawer/DesktopBankDrawer';
import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const SONG = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat melody = C4 D4 E4 F4',
  'pat harmony = E4 F4 G4 A4',
  'seq main = melody harmony',
  'channel 1 => inst lead seq main',
  'play',
  '',
].join('\n');

const DRAWER_SONG = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'inst kick type=noise env=14,down',
  'inst hat type=noise env=8,down',
  'pat melody = C4 D4 E4 F4',
  'pat unused_pat = C4 C4 C4 C4',
  'pat drums_a = kick . hat . snare . hat . . . hat . snare . hat .',
  'seq main = melody melody',
  'seq drums = drums_a drums_a',
  'channel 1 => inst lead seq main',
  'channel 4 => inst kick seq drums',
  'play',
  '',
].join('\n');

describe('Sequence page chrome (spec 126 T013)', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;

  beforeEach(async () => {
    localStorage.clear();
    settingPatternGridAutoFollow.set(true);
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onToggleBankDrawer: () => {},
        onReturnToSong: () => {},
      });
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });
  });

  afterEach(() => {
    act(() => grid.dispose());
    container.remove();
  });

  // ── Grid-tools row (FR-008, US1 scenario 6) ──────────────────────────────

  it('renders the grid-tools row with Banks toggle, label, Follow and Zoom chips', () => {
    const toolsRow = container.querySelector('.bb-pgrid__tools-row');
    expect(toolsRow).not.toBeNull();

    // Banks toggle
    const banksBtn = container.querySelector('.bb-pgrid__tools-row .bb-pgrid__chip');
    expect(banksBtn).not.toBeNull();
    expect(banksBtn!.textContent).toContain('Banks');

    // Follow chip
    const chips = Array.from(container.querySelectorAll('.bb-pgrid__tools-row .bb-pgrid__chip'));
    const followChip = chips.find((c) => c.textContent?.includes('Follow'));
    expect(followChip).toBeDefined();

    // Spec 127 (user decision): graphical S/M/L zoom presets replace the
    // −/Auto/Fit/+ cluster and the static Zoom chip; the tools-row label is gone.
    expect(container.querySelector('.bb-pgrid__tools-label')).toBeNull();
    const zoomSeg = container.querySelector('.bb-pgrid__tools-row .bb-pgrid__zoom-seg');
    expect(zoomSeg).not.toBeNull();
    const zoomButtons = zoomSeg!.querySelectorAll('button');
    expect(zoomButtons.length).toBe(3); // S / M / L graphical presets
    const pressed = Array.from(zoomButtons).filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed.length).toBe(1); // the preset nearest the effective scale
  });

  it('Follow chip reflects and toggles settingPatternGridAutoFollow', async () => {
    const findFollowChip = () =>
      Array.from(container.querySelectorAll('.bb-pgrid__tools-row .bb-pgrid__chip'))
        .find((c) => c.textContent?.includes('Follow')) as HTMLButtonElement;

    // Default: on
    expect(settingPatternGridAutoFollow.get()).toBe(true);
    let chip = findFollowChip();
    expect(chip.textContent).toContain('on');
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.classList.contains('bb-pgrid__chip--lit')).toBe(true);

    // Toggle off
    await act(async () => { chip.click(); });
    expect(settingPatternGridAutoFollow.get()).toBe(false);
    chip = findFollowChip();
    expect(chip.textContent).toContain('off');
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(chip.classList.contains('bb-pgrid__chip--lit')).toBe(false);

    // Toggle back on
    await act(async () => { chip.click(); });
    expect(settingPatternGridAutoFollow.get()).toBe(true);
  });

  it('Banks toggle fires onToggleBankDrawer', async () => {
    const onToggle = jest.fn();
    act(() => grid.dispose());
    container.remove();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, { onToggleBankDrawer: onToggle });
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });

    const banksBtn = Array.from(container.querySelectorAll('.bb-pgrid__tools-row .bb-pgrid__chip'))
      .find((c) => c.textContent?.includes('Banks')) as HTMLButtonElement;
    expect(banksBtn).toBeDefined();
    await act(async () => { banksBtn.click(); });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  // ── Context bar (FR-007, US1 scenario 5) ─────────────────────────────────

  it('context bar is hidden when no context is set', () => {
    expect(container.querySelector('.bb-pgrid__context-bar')).toBeNull();
  });

  it('context bar renders when context is set via setSequenceContext', async () => {
    await act(async () => {
      grid.setSequenceContext({ section: 'Chorus', role: 'mel', sequence: 'lead_hook' });
    });

    const bar = container.querySelector('.bb-pgrid__context-bar');
    expect(bar).not.toBeNull();
    expect(bar!.textContent).toContain('Opened from Song');
    expect(bar!.textContent).toContain('Chorus');
    expect(bar!.textContent).toContain('mel');
    expect(bar!.textContent).toContain('lead_hook');

    // Return button
    const returnBtn = bar!.querySelector('.bb-pgrid__context-bar-return');
    expect(returnBtn).not.toBeNull();
    expect(returnBtn!.textContent).toContain('Song');
  });

  it('context bar return button fires onReturnToSong', async () => {
    const onReturn = jest.fn();
    act(() => grid.dispose());
    container.remove();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, { onReturnToSong: onReturn });
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
      grid.setSequenceContext({ section: 'Chorus', role: 'mel', sequence: 'lead_hook' });
    });

    const returnBtn = container.querySelector('.bb-pgrid__context-bar-return') as HTMLButtonElement;
    expect(returnBtn).not.toBeNull();
    await act(async () => { returnBtn.click(); });
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it('context bar hides when context is cleared', async () => {
    await act(async () => {
      grid.setSequenceContext({ section: 'Chorus', role: 'mel', sequence: 'lead_hook' });
    });
    expect(container.querySelector('.bb-pgrid__context-bar')).not.toBeNull();

    await act(async () => { grid.setSequenceContext(null); });
    expect(container.querySelector('.bb-pgrid__context-bar')).toBeNull();
  });

  // ── Context menu presentation (FR-003, US2, T020) ────────────────────────

  const rightClickBlock = async () => {
    const block = container.querySelector<HTMLElement>('.bb-pgrid__block:not(.bb-pgrid__block--filler)');
    expect(block).not.toBeNull();
    await act(async () => {
      block!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 100, clientY: 100 }));
    });
  };

  it('context menu has separators grouping the commands', async () => {
    await rightClickBlock();
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();

    const separators = menu!.querySelectorAll('.bb-pgrid__context-menu-sep');
    expect(separators.length).toBeGreaterThanOrEqual(2);
  });

  it('context menu shows Copy and Paste after entries', async () => {
    await rightClickBlock();
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();

    const items = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'));
    const labels = items.map((i) => i.textContent);
    expect(labels.some((l) => l?.includes('Copy'))).toBe(true);
    expect(labels.some((l) => l?.includes('Paste after'))).toBe(true);
  });

  it('context menu Delete entry has danger styling', async () => {
    await rightClickBlock();
    const menu = container.querySelector('.bb-pgrid__context-menu');
    const deleteItem = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'))
      .find((i) => i.textContent?.includes('Delete'));
    expect(deleteItem).toBeDefined();
    expect(deleteItem!.classList.contains('bb-pgrid__context-menu-item--danger')).toBe(true);
  });

  it('context menu shows the provisional-shortcuts footer note', async () => {
    await rightClickBlock();
    const footer = container.querySelector('.bb-pgrid__context-menu-footer');
    expect(footer).not.toBeNull();
    expect(footer!.textContent).toContain('provisional');
  });

  it('context menu items show shortcut hints', async () => {
    await rightClickBlock();
    const shortcuts = container.querySelectorAll('.bb-pgrid__context-menu-shortcut');
    expect(shortcuts.length).toBeGreaterThan(0);
  });
});

// ── Bank drawer pattern presentation (FR-007 / T012) ───────────────────────

describe('Bank drawer pattern presentation (spec 126 T012)', () => {
  let container: HTMLDivElement;
  let drawer: DesktopBankDrawerHandle;

  beforeEach(async () => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    // The factory mounts its React root with flushSync — mount inside act()
    // so React does not log "not wrapped in act" warnings for the initial render.
    await act(async () => {
      drawer = createDesktopBankDrawer(container, {
        initialPage: 'sequence',
        getSource: () => DRAWER_SONG,
        getAst: () => parse(DRAWER_SONG),
        onApplySource: () => {},
        onOpenPattern: () => {},
        onPreviewPattern: () => {},
      });
      drawer.update(DRAWER_SONG, parse(DRAWER_SONG));
      drawer.open();
    });
  });

  afterEach(() => {
    act(() => drawer.dispose());
    container.remove();
  });

  it('shows a Patterns · N header', () => {
    const context = container.querySelector('.bb-bank-drawer__context');
    expect(context?.textContent).toMatch(/^Patterns · \d+$/);
  });

  it('renders pitch-contour mini-strips per pattern from the parsed AST', () => {
    const items = Array.from(container.querySelectorAll('.bb-bank-drawer__item'));
    const melodyItem = items.find((item) =>
      item.querySelector('.bb-bank-drawer__item-name')?.textContent === 'melody');
    expect(melodyItem).toBeDefined();

    const mini = melodyItem!.querySelector('.bb-bank-drawer__mini');
    expect(mini).not.toBeNull();
    const bars = Array.from(mini!.querySelectorAll('i'));
    expect(bars.length).toBe(4); // C4 D4 E4 F4 → 4 steps
    // Pitch contour (decision 2026-12): heights normalized within the pattern's
    // own range — C4 lowest (floor 15%), D4 40%, E4 80%, F4 100%.
    expect(bars.map((b) => b.style.height)).toEqual(['15%', '40%', '80%', '100%']);
  });

  it('renders noise-drum instrument tokens as mid-height contour bars', () => {
    // Regression: bare instrument tokens parse as kind 'token', not 'note' —
    // they have no pitch, so they sit at the fixed mid height (0.5).
    const items = Array.from(container.querySelectorAll('.bb-bank-drawer__item'));
    const drumsItem = items.find((item) =>
      item.querySelector('.bb-bank-drawer__item-name')?.textContent === 'drums_a');
    expect(drumsItem).toBeDefined();

    const mini = drumsItem!.querySelector('.bb-bank-drawer__mini');
    expect(mini).not.toBeNull();
    const bars = Array.from(mini!.querySelectorAll('i'));
    expect(bars.length).toBe(16);
    // kick . hat . snare . hat . . . hat . snare . hat . → 7 hits at the flat
    // mid height (rawContour's no-pitched-notes branch → 0.45), 9 rest gaps.
    expect(bars.filter((b) => b.style.height === '45%').length).toBe(7);
    expect(bars.filter((b) => b.style.height === '0%').length).toBe(9);
  });

  it('colors the mini-strip and item border via --bb-channel from the first consumer channel', () => {
    const items = Array.from(container.querySelectorAll('.bb-bank-drawer__item'));
    const melodyItem = items.find((item) =>
      item.querySelector('.bb-bank-drawer__item-name')?.textContent === 'melody') as HTMLElement;
    expect(melodyItem).toBeDefined();
    // channel 1 on gameboy → the FR-014 single source colour
    expect(melodyItem.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
  });

  it('shows Unused tags and step/usage meta per mockup 01', () => {
    const items = Array.from(container.querySelectorAll('.bb-bank-drawer__item'));
    const unused = items.find((item) =>
      item.querySelector('.bb-bank-drawer__item-name')?.textContent === 'unused_pat');
    expect(unused).toBeDefined();
    expect(unused!.querySelector('.bb-bank-drawer__item-tag--unused')).not.toBeNull();

    const melody = items.find((item) =>
      item.querySelector('.bb-bank-drawer__item-name')?.textContent === 'melody');
    expect(melody?.querySelector('.bb-bank-drawer__item-meta')?.textContent).toContain('4 st');
  });
});

// ── Context menu pattern picker (spec 127, user report 2026-12-23) ──────────
// "Insert pattern after…" / "Replace with…" used to render a <select> in the
// distant bottom arrange bar (easy to miss) and were suppressed entirely on
// mismatch targets while the menu item stayed enabled — the item looked like
// it did nothing. The picker is now a second page of the context menu itself.

describe('Context menu pattern picker (spec 127)', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;
  let applied: string[];

  const PICKER_SONG = [
    'chip gameboy',
    'bpm 120',
    'inst lead type=pulse1 duty=50 env=12,down',
    'pat melody = C4 D4 E4 F4',
    'pat fill = G4 A4 B4 C5',
    'seq main = melody melody fill',
    'channel 1 => inst lead seq main',
    'play',
    '',
  ].join('\n');

  beforeEach(async () => {
    localStorage.clear();
    applied = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onApplySource: (next) => { applied.push(next); },
      });
      const ast = parse(PICKER_SONG);
      grid.setSong(resolveSong(ast), ast, PICKER_SONG);
    });
  });

  afterEach(() => {
    act(() => grid.dispose());
    container.remove();
  });

  const rightClickFirstMelody = async () => {
    const block = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="melody"]');
    expect(block).not.toBeNull();
    await act(async () => {
      block!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 200, clientY: 100 }));
    });
  };

  const clickMenuItem = async (label: string) => {
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    const item = Array.from(menu!.querySelectorAll('.bb-pgrid__context-menu-item'))
      .find((i) => i.textContent?.includes(label)) as HTMLButtonElement | undefined;
    expect(item).toBeDefined();
    await act(async () => { item!.click(); });
  };

  const menuItemTexts = () => Array.from(
    container.querySelectorAll('.bb-pgrid__context-menu .bb-pgrid__context-menu-item'),
  ).map((i) => i.textContent);

  it('Insert pattern after… opens the pattern list as a second menu page', async () => {
    await rightClickFirstMelody();
    await clickMenuItem('Insert pattern after');

    // The menu stays open at the cursor and now lists the song's patterns.
    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    expect(menu!.querySelector('.bb-pgrid__context-menu-title')?.textContent).toContain('Insert pattern after');
    const items = menuItemTexts();
    expect(items.some((t) => t?.includes('← Back'))).toBe(true);
    expect(items.some((t) => t === 'melody')).toBe(true);
    expect(items.some((t) => t === 'fill')).toBe(true);
    // No picker in the distant arrange bar anymore.
    expect(container.querySelector('.bb-pgrid__arrange-select')).toBeNull();
  });

  it('choosing a pattern inserts it after the right-clicked block', async () => {
    await rightClickFirstMelody();
    await clickMenuItem('Insert pattern after');
    await clickMenuItem('fill');

    expect(container.querySelector('.bb-pgrid__context-menu')).toBeNull();
    expect(applied.length).toBe(1);
    expect(applied[0]).toMatch(/seq main = melody fill melody fill/);
  });

  it('Replace with… excludes the block’s own pattern and swaps on choice', async () => {
    await rightClickFirstMelody();
    await clickMenuItem('Replace with');

    const items = menuItemTexts();
    expect(items.some((t) => t === 'melody')).toBe(false);
    expect(items.some((t) => t === 'fill')).toBe(true);

    await clickMenuItem('fill');
    expect(applied.length).toBe(1);
    expect(applied[0]).toMatch(/seq main = fill melody fill/);
  });

  it('← Back returns to the command page without applying anything', async () => {
    await rightClickFirstMelody();
    await clickMenuItem('Insert pattern after');
    await clickMenuItem('← Back');

    const menu = container.querySelector('.bb-pgrid__context-menu');
    expect(menu).not.toBeNull();
    expect(menu!.querySelector('.bb-pgrid__context-menu-title')).toBeNull();
    expect(menuItemTexts().some((t) => t?.includes('Insert pattern after'))).toBe(true);
    expect(applied.length).toBe(0);
  });
});
