import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { getChannelColor, getChannelMeta } from '@beatbax/ui-tokens/channel-meta';
import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
} from '../src/renderer/src/features/pattern-grid/DesktopPatternGrid';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

/**
 * Spec 127 T024 — vocabulary adoption assertions for the Sequence-page grid
 * (jsdom: class + custom property contracts, not computed styles).
 */
describe('Pattern Grid vocabulary (spec 127 T020-T023)', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;

  // jsdom reports clientWidth 0, which forces the grid's compact-block mode
  // (4px/step fallback). Patch a readable viewport so full block anatomy
  // (steps label + contour strip) renders as it would in the app.
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() { return 1920; },
    });
  });

  const SONG = [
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
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {});
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });
  });

  afterEach(async () => {
    await act(async () => grid.dispose());
    container.remove();
  });

  it('gutter rows render a chnum chip and channel name from channel-meta (T020)', () => {
    const chip = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row .bb-pgrid__chnum');
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toBe('1');
    const name = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row .bb-pgrid__lane-name');
    expect(name).not.toBeNull();
    expect(name!.textContent).toBe(getChannelMeta('gameboy', 1).label);
    const row = chip!.closest<HTMLElement>('.bb-pgrid__gutter-row');
    expect(row).not.toBeNull();
    expect(row!.style.getPropertyValue('--ch')).toBe(getChannelColor('gameboy', 1));
  });

  it('blocks carry --ch and no inline colour styles (T021, FR-001)', () => {
    const block = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="melody"]');
    expect(block).not.toBeNull();
    expect(block!.style.getPropertyValue('--ch')).toBe(getChannelColor('gameboy', 1));
    expect(block!.style.background).toBe('');
    expect(block!.style.borderColor).toBe('');
  });

  it('blocks render a steps label and a pitch-contour notes strip (T021/T022)', () => {
    const block = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="melody"]');
    expect(block).not.toBeNull();
    const len = block!.querySelector<HTMLElement>('.bb-pgrid__block-len');
    expect(len).not.toBeNull();
    // Spec 127 (user request 2026-12-23): "N steps" on wide blocks, "N st"
    // on narrow ones — jsdom's patched viewport renders wide blocks here.
    expect(len!.textContent).toMatch(/^4 (st|steps)$/);
    const notes = block!.querySelector<HTMLElement>('.bb-pgrid__block-notes');
    expect(notes).not.toBeNull();
    expect(notes!.querySelectorAll('i').length).toBeGreaterThan(0);
  });

  it('ruler track renders bar numbers from stepsPerBar, trailing append bar included (T023/T032)', () => {
    const bars = Array.from(container.querySelectorAll<HTMLElement>('.bb-pgrid__track--ruler .bb-pgrid__ruler-bar'));
    // 12 musical steps + one 4-step trailing append bar = 16 rendered steps / 4 stepsPerBar.
    expect(bars.length).toBe(4);
    expect(bars.map((bar) => bar.textContent)).toEqual(['1', '2', '3', '4']);
  });

  it('every lane renders one bar of trailing append space after its last block (T032)', () => {
    // The only lane is also the longest — its filler is exactly the trailing bar.
    const fillers = Array.from(container.querySelectorAll<HTMLElement>('.bb-pgrid__block--filler'));
    expect(fillers.length).toBeGreaterThan(0);
    for (const filler of fillers) {
      // Spec 127 px geometry: 4 trailing steps at the auto-fit scale for this
      // fixture (1920px viewport / 16 rendered steps = 120 px/step) = 480px.
      expect(filler.style.flex).toBe('0 0 480px');
    }
  });

  it('clicking the channel head cell selects that lane for + Insert (spec 127 user request)', async () => {
    const row = container.querySelector<HTMLElement>(
      '.bb-pgrid__gutter-row:not(.bb-pgrid__gutter-row--ruler):not(.bb-pgrid__gutter-row--sections)',
    );
    expect(row).not.toBeNull();
    expect(row!.classList.contains('bb-pgrid__gutter-row--lane-selected')).toBe(false);
    await act(async () => {
      row!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(row!.classList.contains('bb-pgrid__gutter-row--lane-selected')).toBe(true);
    // Spec 127 (user decision 2026-12-23): the whole lane highlights, not just the head.
    const laneRow = container.querySelector<HTMLElement>(
      '.bb-pgrid__row:not(.bb-pgrid__row--ruler):not(.bb-pgrid__row--sections)',
    );
    expect(laneRow).not.toBeNull();
    expect(laneRow!.classList.contains('bb-pgrid__row--lane-selected')).toBe(true);
  });

  it('M/S buttons in the head cell keep their own action and do not select the lane', async () => {
    const mute = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row .bb-pgrid__btn--mute');
    expect(mute).not.toBeNull();
    await act(async () => {
      mute!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    const row = mute!.closest<HTMLElement>('.bb-pgrid__gutter-row')!;
    expect(row.classList.contains('bb-pgrid__gutter-row--lane-selected')).toBe(false);
    expect(mute!.getAttribute('aria-pressed')).toBe('true');
  });

  it('lane selection is a native focusable button with an accessible name and aria-pressed (PR 319 review fix)', async () => {
    const row = container.querySelector<HTMLElement>(
      '.bb-pgrid__gutter-row:not(.bb-pgrid__gutter-row--ruler):not(.bb-pgrid__gutter-row--sections)',
    )!;
    const select = row.querySelector<HTMLButtonElement>('button.bb-pgrid__lane-select');
    expect(select).not.toBeNull();
    expect(select!.getAttribute('aria-label')).toBe('Select channel 1 for + Insert');
    expect(select!.getAttribute('aria-pressed')).toBe('false');
    // Keyboard activation of a native button dispatches a click event.
    await act(async () => {
      select!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(select!.getAttribute('aria-pressed')).toBe('true');
    expect(row.classList.contains('bb-pgrid__gutter-row--lane-selected')).toBe(true);
  });

  it('zoom changes repaint the focus column at the new scale immediately (PR 319 review fix)', async () => {
    await act(async () => {
      grid.setSectionFocus({
        window: { startStep: 2, endStep: 6 },
        sectionLabel: 'A',
        channels: [],
        seqDefinitionLines: [],
        primarySeqName: null,
      });
    });
    const focusColumn = (): HTMLElement => {
      const el = container.querySelector<HTMLElement>('.bb-pgrid__focus-column');
      expect(el).not.toBeNull();
      return el!;
    };
    const zoomButton = (label: string): HTMLElement => {
      const btn = Array.from(container.querySelectorAll('button')).find(
        (b) => b.getAttribute('aria-label') === label,
      );
      expect(btn).toBeDefined();
      return btn!;
    };

    // Each zoom must repaint the overlay from the NEW scale within the same
    // commit — the layout effect must not read the previous scale from the ref.
    await act(async () => {
      zoomButton('Large blocks').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(focusColumn().style.left).toBe('32px'); // 2 steps × 16px
    expect(focusColumn().style.width).toBe('64px'); // 4 steps × 16px

    await act(async () => {
      zoomButton('Small blocks').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(focusColumn().style.left).toBe('8px'); // 2 steps × 4px
    expect(focusColumn().style.width).toBe('16px'); // 4 steps × 4px
  });
});
