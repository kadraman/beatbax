import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  clearPlaybackRange,
  playbackLoopEnabled,
  setPlaybackLoopRange,
} from '@beatbax/app-core/stores/playback-range.store';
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
 * Spec 127 (user decision 2026-12-23) — ruler/sections head row labels:
 * "Bars" / "Sections" (was a bare floating ✕ and "Seq"), with the ruler ✕
 * cell structured last in its row so the CSS right-aligns it into the lane
 * M/S column. jsdom: DOM structure + text contracts, not computed layout.
 */
describe('Pattern Grid row labels (spec 127)', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;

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
    'pat melody_line_01 = C4 D4 E4 F4',
    'seq main = melody_line_01 melody_line_01',
    'channel 1 => inst lead seq main',
    'play',
    '',
  ].join('\n');

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      // onPlaySlice opts into the sections lane (showSectionLane).
      grid = createDesktopPatternGrid(container, { onPlaySlice: () => {}, onExitSectionFocus: () => {} });
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });
  });

  afterEach(async () => {
    await act(async () => grid.dispose());
    container.remove();
    clearPlaybackRange();
    playbackLoopEnabled.set(false);
  });

  it('labels the ruler head "Bars" and keeps the clear cell as the row last child (right-aligned column)', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 4 });
      playbackLoopEnabled.set(true);
    });
    const row = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row--ruler');
    expect(row).not.toBeNull();
    const heading = row!.querySelector<HTMLElement>('.bb-pgrid__section-heading');
    expect(heading).not.toBeNull();
    expect(heading!.textContent).toBe('Bars');
    // Structure the right-align CSS relies on: label first, controls cell last.
    expect(row!.firstElementChild).toBe(heading);
    const controls = row!.lastElementChild;
    expect(controls!.classList.contains('bb-pgrid__controls--ruler')).toBe(true);
    expect(controls!.querySelector('button[aria-label="Clear loop range"]')).not.toBeNull();
  });

  it('labels the sections head "Sections" (was "Seq") with its clear cell last', () => {
    const row = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row--sections');
    expect(row).not.toBeNull();
    const heading = row!.querySelector<HTMLElement>('.bb-pgrid__section-heading');
    expect(heading).not.toBeNull();
    expect(heading!.textContent).toBe('Sections');
    expect(row!.firstElementChild).toBe(heading);
    expect(row!.lastElementChild!.classList.contains('bb-pgrid__controls')).toBe(true);
  });

  it('renders full pattern names on blocks — CSS ellipsis truncates only on overflow', () => {
    // 14 chars — the old JS pre-shortening (maxLen 9) would have cut this.
    const label = container.querySelector<HTMLElement>('.bb-pgrid__block-label');
    expect(label).not.toBeNull();
    expect(label!.textContent).toBe('melody_line_01');
  });

  it('renders the steps len label as "N steps" or "N st" depending on block width', () => {
    // Spec 127 (user request 2026-12-23): wide blocks spell out "steps",
    // narrow ones keep "st" — the tier follows zoom, so jsdom asserts the form.
    const len = container.querySelector<HTMLElement>('.bb-pgrid__block-len');
    expect(len).not.toBeNull();
    expect(len!.textContent).toMatch(/^4 (st|steps)$/);
  });

  it('renders the exit-focus ✕ inside the Sections row clear cell while focus is active', async () => {
    const FOCUS = {
      window: { startStep: 0, endStep: 4 },
      sectionLabel: 'Verse',
      channels: [],
      seqDefinitionLines: [],
      primarySeqName: 'main',
      channelItemIndex: null,
    };
    await act(async () => {
      grid.setSectionFocus(FOCUS);
    });
    const row = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row--sections');
    const button = row!.querySelector<HTMLButtonElement>('button[aria-label="Exit section focus"]');
    expect(button).not.toBeNull();
    expect(button!.closest('.bb-pgrid__controls')).toBe(row!.lastElementChild);
  });
});
