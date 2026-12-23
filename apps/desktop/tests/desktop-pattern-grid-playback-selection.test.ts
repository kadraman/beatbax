import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  clearPlaybackRange,
  playbackLoopEnabled,
  setPlaybackLoopRange,
  setPlaybackStartStep,
} from '@beatbax/app-core/stores/playback-range.store';
import type { SectionFocusInfo } from '@beatbax/app-core/editor/arrangement-slice';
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
 * Spec 127 (user request) — the ruler-cell ✕ peels the spec-014 play-precedence
 * stack (section focus → loop range → start marker), and the loop range is drawn
 * dimmed while section focus overrides it. jsdom: class + aria contracts.
 */
describe('Pattern Grid playback-selection clear control (spec 127)', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;
  let exitFocusCalls: number;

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

  const FOCUS: SectionFocusInfo = {
    window: { startStep: 0, endStep: 8 },
    sectionLabel: 'Verse',
    channels: [],
    seqDefinitionLines: [],
    primarySeqName: 'main',
    channelItemIndex: null,
  };

  const clearButton = (label: string): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>(`.bb-pgrid__controls--ruler button[aria-label="${label}"]`);

  beforeEach(async () => {
    exitFocusCalls = 0;
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onExitSectionFocus: () => { exitFocusCalls += 1; },
      });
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

  it('keeps the clear-loop ✕ when only a loop range is set', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 8 });
      playbackLoopEnabled.set(true);
    });
    expect(clearButton('Clear loop range')).not.toBeNull();
    expect(clearButton('Exit section focus')).toBeNull();
    expect(clearButton('Clear start marker')).toBeNull();
  });

  it('keeps the clear-start ✕ when only a start marker is set', async () => {
    await act(async () => {
      setPlaybackStartStep(4);
    });
    expect(clearButton('Clear start marker')).not.toBeNull();
    expect(clearButton('Clear loop range')).toBeNull();
    expect(clearButton('Exit section focus')).toBeNull();
  });

  it('shows an exit-focus ✕ while section focus is active and calls onExitSectionFocus', async () => {
    await act(async () => {
      grid.setSectionFocus(FOCUS);
    });
    const button = clearButton('Exit section focus');
    expect(button).not.toBeNull();
    expect(clearButton('Clear loop range')).toBeNull();
    await act(async () => {
      button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(exitFocusCalls).toBe(1);
  });

  it('peels focus before the loop range and dims the overridden loop', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 8 });
      playbackLoopEnabled.set(true);
      grid.setSectionFocus(FOCUS);
    });
    // The ✕ removes what Play would follow first: the section focus.
    expect(clearButton('Exit section focus')).not.toBeNull();
    expect(clearButton('Clear loop range')).toBeNull();
    // The overridden loop range is drawn dimmed, with the reason in the tooltip.
    const rulerLoop = container.querySelector<HTMLElement>('.bb-pgrid__ruler-loop');
    expect(rulerLoop).not.toBeNull();
    expect(rulerLoop!.classList.contains('bb-pgrid__ruler-loop--inactive')).toBe(true);
    expect(rulerLoop!.title).toContain('section focus');
    const navChip = container.querySelector<HTMLElement>('.bb-pgrid__nav-chip--loop');
    expect(navChip).not.toBeNull();
    expect(navChip!.classList.contains('bb-pgrid__nav-chip--inactive')).toBe(true);
    expect(navChip!.title).toContain('section focus takes precedence');

    // After focus exits, the loop range is in charge again: full-strength draw
    // and the ✕ falls through to clearing the loop.
    await act(async () => {
      grid.setSectionFocus(null);
    });
    expect(clearButton('Clear loop range')).not.toBeNull();
    expect(clearButton('Exit section focus')).toBeNull();
    expect(rulerLoop!.classList.contains('bb-pgrid__ruler-loop--inactive')).toBe(false);
    expect(navChip!.classList.contains('bb-pgrid__nav-chip--inactive')).toBe(false);
  });

  it('attributes the dim to Loop-off (not focus) when the loop is already off', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 8 });
      playbackLoopEnabled.set(false);
      grid.setSectionFocus(FOCUS);
    });
    const rulerLoop = container.querySelector<HTMLElement>('.bb-pgrid__ruler-loop');
    expect(rulerLoop).not.toBeNull();
    expect(rulerLoop!.classList.contains('bb-pgrid__ruler-loop--inactive')).toBe(true);
    expect(rulerLoop!.title).toContain('off — turn Loop on');
  });
});
