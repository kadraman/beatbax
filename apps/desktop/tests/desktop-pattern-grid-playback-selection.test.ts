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
 * Spec 127 (user decision 2026-12-23) — each head row owns its clear ✕:
 * the Bars row clears the loop range / start marker, the Sections row exits
 * section focus; the loop range is drawn dimmed while section focus overrides
 * it (spec 014 play precedence). jsdom: class + aria contracts.
 */
describe('Pattern Grid playback-selection clear controls (spec 127)', () => {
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

  const barsButton = (label: string): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>(`.bb-pgrid__gutter-row--ruler button[aria-label="${label}"]`);
  const sectionsButton = (label: string): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>(`.bb-pgrid__gutter-row--sections button[aria-label="${label}"]`);

  beforeEach(async () => {
    exitFocusCalls = 0;
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onPlaySlice: () => {},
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

  it('keeps the clear-loop ✕ on the Bars row when only a loop range is set', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 8 });
      playbackLoopEnabled.set(true);
    });
    expect(barsButton('Clear loop range')).not.toBeNull();
    expect(barsButton('Clear start marker')).toBeNull();
    expect(sectionsButton('Exit section focus')).toBeNull();
  });

  it('keeps the clear-start ✕ on the Bars row when only a start marker is set', async () => {
    await act(async () => {
      setPlaybackStartStep(4);
    });
    expect(barsButton('Clear start marker')).not.toBeNull();
    expect(barsButton('Clear loop range')).toBeNull();
    expect(sectionsButton('Exit section focus')).toBeNull();
  });

  it('shows the exit-focus ✕ on the Sections row while section focus is active', async () => {
    await act(async () => {
      grid.setSectionFocus(FOCUS);
    });
    const button = sectionsButton('Exit section focus');
    expect(button).not.toBeNull();
    // The Bars row keeps its own meaning: nothing to clear there.
    expect(barsButton('Clear loop range')).toBeNull();
    expect(barsButton('Clear start marker')).toBeNull();
    expect(barsButton('Exit section focus')).toBeNull();
    await act(async () => {
      button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(exitFocusCalls).toBe(1);
  });

  it('gives each row its own ✕ when focus and a loop range coexist, and dims the overridden loop', async () => {
    await act(async () => {
      setPlaybackLoopRange({ startStep: 0, endStep: 8 });
      playbackLoopEnabled.set(true);
      grid.setSectionFocus(FOCUS);
    });
    // Bars row clears the loop range; Sections row exits the focus.
    expect(barsButton('Clear loop range')).not.toBeNull();
    expect(sectionsButton('Exit section focus')).not.toBeNull();
    expect(barsButton('Exit section focus')).toBeNull();
    // The overridden loop range is drawn dimmed, with the reason in the tooltip.
    const rulerLoop = container.querySelector<HTMLElement>('.bb-pgrid__ruler-loop');
    expect(rulerLoop).not.toBeNull();
    expect(rulerLoop!.classList.contains('bb-pgrid__ruler-loop--inactive')).toBe(true);
    expect(rulerLoop!.title).toContain('section focus');
    const navChip = container.querySelector<HTMLElement>('.bb-pgrid__nav-chip--loop');
    expect(navChip).not.toBeNull();
    expect(navChip!.classList.contains('bb-pgrid__nav-chip--inactive')).toBe(true);
    expect(navChip!.title).toContain('section focus takes precedence');

    // After focus exits, the loop range is in charge again at full strength.
    await act(async () => {
      grid.setSectionFocus(null);
    });
    expect(sectionsButton('Exit section focus')).toBeNull();
    expect(barsButton('Clear loop range')).not.toBeNull();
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
