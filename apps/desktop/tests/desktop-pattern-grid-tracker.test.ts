import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
} from '../src/renderer/src/components/panels/DesktopPatternGrid';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe('DesktopPatternGrid ↔ Pattern Tracker coupling', () => {
  let container: HTMLDivElement;
  let grid: DesktopPatternGridHandle;
  let onNavigate: jest.Mock;
  let onSelectBlock: jest.Mock;
  let onOpenInTracker: jest.Mock;
  let onApplySource: jest.Mock;
  let onToggleTracker: jest.Mock;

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
    onNavigate = jest.fn();
    onSelectBlock = jest.fn();
    onOpenInTracker = jest.fn();
    onApplySource = jest.fn();
    onToggleTracker = jest.fn();
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onNavigate,
        onSelectBlock,
        onOpenInTracker,
        onApplySource,
        onToggleTracker,
      });
      const ast = parse(SONG);
      const song = resolveSong(ast);
      grid.setSong(song, ast, SONG);
    });
  });

  afterEach(async () => {
    await act(async () => grid.dispose());
    container.remove();
  });

  it('moves active selection across repeated occurrences of the same pattern and clears only on re-clicking the same block', async () => {
    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    expect(melodyBlocks).toHaveLength(2);

    await act(async () => {
      melodyBlocks[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(melodyBlocks[0].getAttribute('data-active-instance')).toBe('true');
    expect(onSelectBlock).toHaveBeenLastCalledWith(expect.objectContaining({
      patName: 'melody',
      startStep: 0,
      itemIndexInSeq: 0,
    }));

    // Clicking the second `melody` block switches active instance instead of clearing selection.
    await act(async () => {
      melodyBlocks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(melodyBlocks[0].getAttribute('data-active-instance')).toBeNull();
    expect(melodyBlocks[1].getAttribute('data-active-instance')).toBe('true');
    expect(onSelectBlock).toHaveBeenLastCalledWith(expect.objectContaining({
      patName: 'melody',
      startStep: 4,
      itemIndexInSeq: 1,
    }));

    // Clicking the same second block again clears selection.
    await act(async () => {
      melodyBlocks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(onNavigate).toHaveBeenLastCalledWith(null);
    expect(onSelectBlock).toHaveBeenLastCalledWith(null);
  });

  it('opens the Pattern Tracker on double-click without clearing selection, and via the Edit grip button', async () => {
    const fillBlock = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="fill"]')!;

    await act(async () => {
      fillBlock.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fillBlock.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      fillBlock.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    });

    expect(fillBlock.getAttribute('aria-pressed')).toBe('true');
    expect(onOpenInTracker).toHaveBeenCalledTimes(1);
    expect(onOpenInTracker).toHaveBeenLastCalledWith(expect.objectContaining({
      patName: 'fill',
      seqName: 'main',
      startStep: 8,
      endStep: 12,
      itemIndexInSeq: 2,
    }));

    const editBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Edit fill in Pattern Tracker"]');
    expect(editBtn).not.toBeNull();
    await act(async () => editBtn!.click());
    expect(onOpenInTracker).toHaveBeenCalledTimes(2);
  });

  it('reflects Tracker open state on the toolbar button and outlines blocks matching the open Tracker pattern', async () => {
    await act(async () => {
      grid.setTrackerState({ open: true, patName: 'melody' });
    });

    const toggleBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Toggle Pattern Tracker"]')!;
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');

    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    const fillBlock = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="fill"]')!;
    expect(melodyBlocks.every((el) => el.getAttribute('data-tracker-open') === 'true')).toBe(true);
    expect(fillBlock.getAttribute('data-tracker-open')).toBeNull();
    // Non-dimming tether: data-pat-select stays unset when no block was clicked.
    expect(container.querySelector('.bb-pgrid')?.getAttribute('data-pat-select')).toBeNull();
  });
});
