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
  let onPickStart: jest.Mock;
  let onPickLoop: jest.Mock;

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
    onPickStart = jest.fn();
    onPickLoop = jest.fn();
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onNavigate,
        onSelectBlock,
        onOpenInTracker,
        onApplySource,
        onPickStart,
        onPickLoop,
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

  it('marks Master vs Linked instances of the same pattern on a channel lane', async () => {
    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    expect(melodyBlocks).toHaveLength(2);
    expect(melodyBlocks[0].getAttribute('data-master')).toBe('true');
    expect(melodyBlocks[0].getAttribute('data-linked-ghost')).toBeNull();
    expect(melodyBlocks[0].classList.contains('bb-pgrid__block--master')).toBe(true);
    expect(melodyBlocks[0].querySelector('.bb-pgrid__link-badge--master')?.textContent).toBe('Master');
    expect(melodyBlocks[1].getAttribute('data-linked-ghost')).toBe('true');
    expect(melodyBlocks[1].classList.contains('bb-pgrid__block--linked-ghost')).toBe(true);
    expect(melodyBlocks[1].querySelector('.bb-pgrid__link-badge--linked')?.textContent).toBe('Linked');
    expect(melodyBlocks[1].title).toContain('Linked copy');
  });

  it('Clone Unique forks only the selected slot into a new pattern name', async () => {
    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    await act(async () => {
      melodyBlocks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });

    const cloneBtn = Array.from(container.querySelectorAll('button')).find(
      (el) => el.textContent === 'Clone Unique',
    ) as HTMLButtonElement | undefined;
    expect(cloneBtn).toBeTruthy();
    await act(async () => cloneBtn!.click());

    expect(onApplySource).toHaveBeenCalledTimes(1);
    const next = onApplySource.mock.calls[0][0] as string;
    // `melody` → free name `melody_pat` via suggestClonePatternName.
    expect(next).toContain('pat melody_pat = C4 D4 E4 F4');
    expect(next).toContain('seq main = melody melody_pat fill');
    expect(onSelectBlock).toHaveBeenLastCalledWith(expect.objectContaining({
      itemIndexInSeq: 1,
      patName: 'melody_pat',
    }));
  });

  it('outlines blocks matching the open Tracker pattern without dimming unselected blocks', async () => {
    await act(async () => {
      grid.setTrackerState({ open: true, patName: 'melody' });
    });

    expect(container.querySelector('button[aria-label="Toggle Pattern Tracker"]')).toBeNull();

    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    const fillBlock = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="fill"]')!;
    expect(melodyBlocks.every((el) => el.getAttribute('data-tracker-open') === 'true')).toBe(true);
    expect(fillBlock.getAttribute('data-tracker-open')).toBeNull();
    // Non-dimming tether: data-pat-select stays unset when no block was clicked.
    expect(container.querySelector('.bb-pgrid')?.getAttribute('data-pat-select')).toBeNull();
  });

  it('navigates to the pattern on the first block click without rewriting source', async () => {
    const fillBlock = container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="fill"]')!;

    await act(async () => {
      fillBlock.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });

    expect(onNavigate).toHaveBeenCalledWith('fill');
    expect(onSelectBlock).toHaveBeenCalledWith(expect.objectContaining({ patName: 'fill', startStep: 8 }));
    expect(onApplySource).not.toHaveBeenCalled();
    expect(onPickStart).not.toHaveBeenCalled();
    expect(onPickLoop).not.toHaveBeenCalled();
  });

  it('seeks from a ruler click and sets a loop from a ruler drag without rewriting source', async () => {
    const ruler = container.querySelector<HTMLElement>('.bb-pgrid__track--ruler')!;
    expect(ruler).not.toBeNull();
    // 12 steps across 120px, so clientX maps 10px per step. Boundaries are 0, 4, 8, 12.
    ruler.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 120,
      bottom: 12,
      width: 120,
      height: 12,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const pointer = (type: 'pointerdown' | 'pointermove' | 'pointerup', clientX: number) => {
      const EventCtor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
      const event = new EventCtor(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        button: 0,
      });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      ruler.dispatchEvent(event);
    };

    // 50px → step 5, snapped down to the block boundary at step 4.
    await act(async () => {
      pointer('pointerdown', 50);
      pointer('pointerup', 50);
    });
    expect(onPickStart).toHaveBeenCalledWith(4);
    expect(onPickLoop).not.toHaveBeenCalled();
    expect(onApplySource).not.toHaveBeenCalled();

    onPickStart.mockClear();

    // Drag from step 5 to step 9 snaps outward to the blocks [4, 12] and turns Loop on.
    await act(async () => {
      pointer('pointerdown', 50);
      pointer('pointermove', 90);
      pointer('pointerup', 90);
    });
    expect(onPickLoop).toHaveBeenCalledWith({ startStep: 4, endStep: 12 }, true);
    expect(onPickStart).not.toHaveBeenCalled();
    expect(onApplySource).not.toHaveBeenCalled();
  });

  it('paints the global playhead via DOM without needing a React state flush', () => {
    const cursor = container.querySelector<HTMLElement>('.bb-pgrid__cursor--global');
    expect(cursor).not.toBeNull();
    // Imperative progress ticks must move left immediately — a React re-render of
    // every pattern block on each ~33ms tick stalls the indicator on long songs.
    grid.setGlobalProgress(0.25);
    expect(cursor!.style.display).toBe('block');
    expect(cursor!.style.left).toBe('25%');
    grid.setGlobalProgress(0.75);
    expect(cursor!.style.left).toBe('75%');
    grid.pausePositions();
    expect(cursor!.classList.contains('bb-pgrid__cursor--paused')).toBe(true);
    grid.resumePositions();
    expect(cursor!.classList.contains('bb-pgrid__cursor--paused')).toBe(false);
  });
});
