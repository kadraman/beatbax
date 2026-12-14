/**
 * FR-008 auto-follow (spec 118, T051): selecting a block scrolls it into view,
 * but only when auto-follow is on and the user has not scrolled manually in
 * the last 750ms. Scroll-only: zoom is untouched.
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';

import { resolveSong } from '@beatbax/engine';

import { settingPatternGridAutoFollow } from '@beatbax/app-core/stores/settings.store';

import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
  type SelectedPatternBlock,
} from '../src/renderer/src/features/pattern-grid/DesktopPatternGrid';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe('DesktopPatternGrid auto-follow (T051)', () => {
  // 160 steps total; with the no-op ResizeObserver the viewport width stays 0,
  // so pxPerStep falls back to 4 and the content width is 160 * 4 = 640.
  const SONG = [
    'chip gameboy',
    'bpm 120',
    'inst lead type=pulse1 duty=50 env=12,down',
    'pat melody = C4 D4 E4 F4',
    'seq main = melody*40',
    'channel 1 => inst lead seq main',
    'play',
    '',
  ].join('\n');

  const VIEW = 200;
  const PX = 4;

  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;
  let scroller: HTMLDivElement;
  let scrollLeftValue: number;
  let now: number;
  let dateNowSpy: jest.SpyInstance;

  const block = (startStep: number): SelectedPatternBlock => ({
    channelId: 1,
    patName: 'melody',
    seqName: 'main',
    startStep,
    endStep: startStep + 4,
    channelItemIndex: 0,
    repeatIndex: Math.floor(startStep / 4),
    itemIndexInSeq: 0,
  });

  beforeEach(async () => {
    localStorage.clear();
    settingPatternGridAutoFollow.set(true);
    now = 1_000_000;
    dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);

    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      grid = createDesktopPatternGrid(container, {});
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });

    scroller = container.querySelector<HTMLDivElement>('.bb-pgrid__scroller')!;
    expect(scroller).not.toBeNull();
    scrollLeftValue = 0;
    Object.defineProperty(scroller, 'scrollLeft', {
      configurable: true,
      get: () => scrollLeftValue,
      set: (v: number) => {
        scrollLeftValue = v;
      },
    });
    Object.defineProperty(scroller, 'clientWidth', {
      configurable: true,
      get: () => VIEW,
    });
  });

  afterEach(async () => {
    dateNowSpy.mockRestore();
    await act(async () => grid.dispose());
    settingPatternGridAutoFollow.set(true);
    container.remove();
  });

  const select = async (b: SelectedPatternBlock) => {
    await act(async () => grid.setSelectedBlock(b, true));
  };

  it('scrolls a newly selected out-of-view block into view (scroll only)', async () => {
    await select(block(152)); // left = 608, right = 624
    // right(624) > cur(0) + view(200) - margin(16) -> scroll to 624 - 200 + 16 = 440
    expect(scrollLeftValue).toBe(152 * PX + 4 * PX - VIEW + 4 * PX);
    expect(scrollLeftValue).toBe(440);
  });

  it('does not scroll when the selected block is already visible', async () => {
    await select(block(0)); // left = 0, right = 16, fully inside [0, 200)
    expect(scrollLeftValue).toBe(0);
  });

  it('never overrides a recent manual scroll, and resumes following afterwards', async () => {
    await select(block(152));
    expect(scrollLeftValue).toBe(440);

    // 200ms later a user scroll event counts as manual (>150ms after programmatic).
    now += 200;
    await act(async () => {
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    expect(scrollLeftValue).toBe(440);

    // Selecting a block to the left within 750ms of the manual scroll: no follow.
    await select(block(8)); // would scroll to 8*4 - 16 = 16
    expect(scrollLeftValue).toBe(440);

    // After the manual-scroll grace window, following resumes.
    now += 800;
    await select(block(8));
    expect(scrollLeftValue).toBe(8 * PX - 4 * PX);
  });

  it('stays put when the auto-follow setting is off', async () => {
    await act(async () => {
      settingPatternGridAutoFollow.set(false);
    });
    await select(block(152));
    expect(scrollLeftValue).toBe(0);
  });
});
