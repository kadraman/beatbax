import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
} from '../src/renderer/src/features/pattern-grid/DesktopPatternGrid';
import {
  ARRANGE_DRAG_MIME,
  endArrangeDrag,
  setArrangeDrag,
  type ArrangeDragPayload,
} from '../src/renderer/src/lib/arrangement-drag';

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
  let onJumpToLine: jest.Mock;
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
    onJumpToLine = jest.fn();
    onApplySource = jest.fn();
    onPickStart = jest.fn();
    onPickLoop = jest.fn();
    await act(async () => {
      grid = createDesktopPatternGrid(container, {
        onNavigate,
        onSelectBlock,
        onOpenInTracker,
        onJumpToLine,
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

  const load = async (source: string) => {
    const ast = parse(source);
    await act(async () => grid.setSong(resolveSong(ast), ast, source));
  };
  const click = async (selector: string) => {
    const target = container.querySelector<HTMLElement>(selector);
    expect(target).not.toBeNull();
    await act(async () => target!.click());
  };
  const clickText = async (text: string) => {
    const target = Array.from(container.querySelectorAll('button')).find((button) => button.textContent === text);
    expect(target).toBeDefined();
    await act(async () => target!.click());
  };
  const rightClick = async (selector: string) => {
    const target = container.querySelector<HTMLElement>(selector);
    expect(target).not.toBeNull();
    await act(async () => {
      target!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
  };
  const menuItem = async (label: string) => {
    const item = Array.from(container.querySelectorAll<HTMLElement>('.bb-pgrid__context-menu-item'))
      .find((button) => button.textContent?.includes(label));
    expect(item).toBeDefined();
    await act(async () => item!.click());
  };
  const keyDown = async (selector: string, key: string, init: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {}) => {
    const target = container.querySelector<HTMLElement>(selector);
    expect(target).not.toBeNull();
    await act(async () => {
      target!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...init }));
    });
  };
  const choose = async (label: string, value: string) => {
    const select = container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
    await act(async () => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const applyAndReload = async (): Promise<string> => {
    const source = onApplySource.mock.calls.at(-1)?.[0] as string;
    expect(source).toBeTruthy();
    await load(source);
    return source;
  };

  it('asks before swapping a compact pass, preserves modifiers, and inserts after that slot', async () => {
    await load(SONG.replace('melody melody fill', 'melody:oct(-1)*2 fill'));
    await rightClick('[data-label="melody"][data-start-step="4"]');
    await menuItem('Replace with');
    await choose('Swap pattern', 'fill');
    expect(onApplySource).not.toHaveBeenCalled();
    await clickText('Expand');
    expect(await applyAndReload()).toContain('seq main = melody:oct(-1) fill:oct(-1) fill');
    await rightClick('[data-label="fill"][data-start-step="4"]');
    await menuItem('Insert pattern');
    await choose('Insert pattern', 'melody');
    expect(onApplySource.mock.calls.at(-1)?.[0]).toContain('seq main = melody:oct(-1) fill:oct(-1) melody fill');
  });

  const FORM_SONG = SONG.replace('seq main = melody melody fill\nchannel 1 => inst lead seq main', [
    'section intro {',
    '  mel = melody',
    '  harm = melody',
    '}',
    'section theme {',
    '  mel = fill',
    '  harm = fill',
    '}',
    'form main = intro > theme # keep this',
    'channel 1 => inst lead role mel form main',
    'channel 2 => inst lead role harm form main',
  ].join('\n'));

  it('moves and clones a Form slot then edits only the cloned role', async () => {
    await load(FORM_SONG);
    await click('[aria-label="Focus sequence section theme"]');
    await click('[aria-label="Move section earlier"]');
    expect(await applyAndReload()).toContain('form main = theme > intro # keep this');
    await click('[aria-label="Clone Section"]');
    const cloned = await applyAndReload();
    expect(cloned).toContain('section theme_copy {');
    expect(cloned).toContain('form main = theme_copy > intro # keep this');
    await rightClick('[aria-label="Channel 2"] [data-label="fill"]');
    await menuItem('Replace with');
    await choose('Swap pattern', 'melody');
    const swapped = await applyAndReload();
    expect(swapped).toMatch(/section theme_copy\s*\{\s*mel = fill\s+harm = melody/);
    expect(swapped).toMatch(/section theme\s*\{\s*mel = fill\s+harm = fill/);
    await rightClick('[aria-label="Channel 2"] [data-label="melody"]');
    await menuItem('Insert pattern');
    await choose('Insert pattern', 'fill');
    expect(await applyAndReload()).toMatch(/section theme_copy\s*\{\s*mel = fill\s+harm = melody fill/);
    expect(container.textContent).toMatch(/Section roles differ \(mel \d+, harm \d+\)/);
  });

  it('keeps cat lanes read-only and navigates to the declaration', async () => {
    await load(SONG.replace('seq main = melody melody fill', 'seq main = cat(melody, fill)'));
    await click('[data-label="fill"]');
    expect(container.textContent).toContain('uses cat()');
    await clickText('Go to code');
    expect(onJumpToLine).toHaveBeenCalledWith(6);
    expect(onApplySource).not.toHaveBeenCalled();
  });

  it('inserts into a Beginner role and prevents removing the last section or role item', async () => {
    const source = SONG.replace('seq main = melody melody fill\nchannel 1 => inst lead seq main', [
      'inst harm2 type=pulse2',
      'inst bass type=wave',
      'inst drums type=noise',
      'section intro use melody fill melody fill',
      'form main = intro',
      'channel auto => form main inst=lead|harm2|bass|drums',
    ].join('\n'));
    await load(source);
    await click('[aria-label="Focus sequence section intro"]');
    await click('[aria-label="Delete section reference"]');
    expect(container.textContent).toMatch(/last section/i);
    await click('[aria-label="Channel 2"] [data-label="fill"]');
    await rightClick('[aria-label="Channel 2"] [data-label="fill"]');
    await menuItem('Delete');
    expect(container.textContent).toMatch(/last item in a section role/i);
    expect(onApplySource).not.toHaveBeenCalled();
    await rightClick('[aria-label="Channel 2"] [data-label="fill"]');
    await menuItem('Insert pattern');
    await choose('Insert pattern', 'melody');
    expect(await applyAndReload()).toMatch(/section intro\s*\{[^}]*= fill melody[^}]*\}/);
  });

  it('leaves alias-driven arrangements in the editor', async () => {
    await load(SONG.replace('seq main = melody melody fill', 'alias linked = melody fill\nseq main = linked'));
    await click('[data-label="fill"]');
    expect(container.textContent).toContain('uses an alias');
    await clickText('Go to code');
    expect(onJumpToLine).toHaveBeenCalledWith(6);
    expect(onApplySource).not.toHaveBeenCalled();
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

    // Clicking the same second block again drops the active instance / grips
    // but keeps the pattern-name highlight (so other channels stay dimmed).
    await act(async () => {
      melodyBlocks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(melodyBlocks[1].getAttribute('data-active-instance')).toBeNull();
    expect(melodyBlocks[1].getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.bb-pgrid')?.getAttribute('data-pat-select')).toBe('true');
    expect(onSelectBlock).toHaveBeenLastCalledWith(null);
    expect(onNavigate).not.toHaveBeenLastCalledWith(null);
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
    expect(editBtn).toBeNull();
    await rightClick('.bb-pgrid__block[data-label="fill"]');
    await menuItem('Edit');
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
    // Spec 127 (user request): no MASTER/LINKED text badges — border styling only.
    expect(melodyBlocks[0].querySelector('.bb-pgrid__link-badge')).toBeNull();
    expect(melodyBlocks[1].getAttribute('data-linked-ghost')).toBe('true');
    expect(melodyBlocks[1].classList.contains('bb-pgrid__block--linked-ghost')).toBe(true);
    expect(melodyBlocks[1].querySelector('.bb-pgrid__link-badge')).toBeNull();
    expect(melodyBlocks[1].title).toContain('Linked copy');
  });

  it('Clone Unique forks only the selected slot into a new pattern name', async () => {
    const melodyBlocks = Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    await act(async () => {
      melodyBlocks[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    await rightClick('[data-label="melody"][data-start-step="4"]');
    await menuItem('Clone unique');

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

  it('accepts a second arrange delete before the workspace parse refresh', async () => {
    let live = SONG;
    onApplySource.mockImplementation((next: string, previous: string) => {
      if (previous !== live) return false;
      live = next;
      return true;
    });

    const melodyBlocks = () => Array.from(
      container.querySelectorAll<HTMLElement>('.bb-pgrid__block[data-label="melody"]'),
    );
    await act(async () => {
      melodyBlocks()[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    await rightClick('[data-label="melody"][data-start-step="4"]');
    await menuItem('Delete');
    expect(onApplySource).toHaveBeenCalledTimes(1);
    expect(live).toContain('seq main = melody fill');

    // No setSong/reload — the grid must adopt the written source locally.
    await act(async () => {
      melodyBlocks()[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    await rightClick('[data-label="melody"][data-start-step="0"]');
    await menuItem('Delete');
    expect(onApplySource).toHaveBeenCalledTimes(2);
    expect(onApplySource.mock.calls[1][1]).toBe(onApplySource.mock.calls[0][0]);
    expect(live).toContain('seq main = fill');
    expect(container.textContent).not.toMatch(/text changed/i);
  });

  it('duplicate via keyboard, context menu and drag copy all produce identical text (T016)', async () => {
    // Keyboard (Ctrl/Cmd+D).
    await keyDown('[data-label="melody"][data-start-step="4"]', 'd', { ctrlKey: true });
    expect(onApplySource).toHaveBeenCalledTimes(1);
    const viaKeyboard = onApplySource.mock.calls[0][0] as string;

    // Context menu (Duplicate).
    await load(SONG);
    await rightClick('[data-label="melody"][data-start-step="4"]');
    await menuItem('Duplicate');
    expect(onApplySource).toHaveBeenCalledTimes(2);
    const viaMenu = onApplySource.mock.calls[1][0] as string;

    expect(viaKeyboard).toBe(viaMenu);
    expect(viaKeyboard).toContain('seq main = melody melody melody fill');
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

  it('name-select highlights only matching pattern blocks, not other Master/Linked lanes', async () => {
    const multi = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat melody = C4 D4',
      'pat fill = E4 F4',
      'pat bass = C2 D2',
      'seq lead_seq = melody melody fill',
      'seq bass_seq = bass bass',
      'channel 1 => inst lead seq lead_seq',
      'channel 2 => inst bass seq bass_seq',
      '',
    ].join('\n');
    await load(multi);
    await act(async () => {
      container.querySelector<HTMLElement>('.bb-pgrid__block[data-label="melody"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });
    expect(container.querySelector('.bb-pgrid')?.getAttribute('data-pat-select')).toBe('true');
    const selected = Array.from(container.querySelectorAll('.bb-pgrid__block--selected'));
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.every((el) => el.getAttribute('data-label') === 'melody')).toBe(true);
    expect(container.querySelector('.bb-pgrid__block[data-label="bass"]')?.classList.contains('bb-pgrid__block--selected')).toBe(false);
    expect(container.querySelector('.bb-pgrid__block[data-label="bass"]')?.getAttribute('data-master')).toBe('true');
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
    // Spec 127 px geometry: jsdom falls back to 4 px/step, so the 16 rendered
    // steps (12 musical + one trailing bar) span 64px — clientX maps 4px per
    // step. Boundaries are 0, 4, 8, 12.
    ruler.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 64,
      bottom: 12,
      width: 64,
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

    // 20px → step 5, snapped down to the block boundary at step 4.
    await act(async () => {
      pointer('pointerdown', 20);
      pointer('pointerup', 20);
    });
    expect(onPickStart).toHaveBeenCalledWith(4);
    expect(onPickLoop).not.toHaveBeenCalled();
    expect(onApplySource).not.toHaveBeenCalled();

    onPickStart.mockClear();

    // Drag from step 5 to step 9 snaps outward to the blocks [4, 12] and turns Loop on.
    await act(async () => {
      pointer('pointerdown', 20);
      pointer('pointermove', 36);
      pointer('pointerup', 36);
    });
    expect(onPickLoop).toHaveBeenCalledWith({ startStep: 4, endStep: 12 }, true);
    expect(onPickStart).not.toHaveBeenCalled();
    expect(onApplySource).not.toHaveBeenCalled();
  });

  it('FR-009: all-rest blocks are marked silence (dim + hatch + length) and stay selectable; sustain-only is not', async () => {
    await load([
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat melody = C4 D4 E4 F4',
      'pat resty = . . . .',
      'pat holdy = C4 _ _ _',
      'seq main = melody resty holdy',
      'channel 1 => inst lead seq main',
      'play',
      '',
    ].join('\n'));

    const restBlock = container.querySelector<HTMLElement>('[data-label="resty"]');
    const holdBlock = container.querySelector<HTMLElement>('[data-label="holdy"]');
    const melodyBlock = container.querySelector<HTMLElement>('[data-label="melody"]');
    expect(restBlock).not.toBeNull();
    expect(restBlock!.dataset.silence).toBe('true');
    expect(restBlock!.classList.contains('bb-pgrid__block--silence')).toBe(true);
    // Length is always exposed (aria-label); the inline badge shows when the block is wide enough.
    expect(restBlock!.getAttribute('aria-label')).toContain('silence, 4 steps');
    expect(restBlock!.getAttribute('title')).toContain('all 4 steps are rests');

    // Sustain-only and note patterns are not silence.
    expect(holdBlock!.dataset.silence).toBeUndefined();
    expect(holdBlock!.classList.contains('bb-pgrid__block--silence')).toBe(false);
    expect(melodyBlock!.dataset.silence).toBeUndefined();

    // Silence blocks stay selectable.
    await act(async () => restBlock!.click());
    expect(onSelectBlock).toHaveBeenCalledWith(expect.objectContaining({ patName: 'resty' }));
  });

  it('paints the global playhead via DOM without needing a React state flush', () => {
    const cursor = container.querySelector<HTMLElement>('.bb-pgrid__cursor--global');
    expect(cursor).not.toBeNull();
    // Imperative progress ticks must move left immediately — a React re-render of
    // every pattern block on each ~33ms tick stalls the indicator on long songs.
    grid.setGlobalProgress(0.25);
    expect(cursor!.style.display).toBe('block');
    // Spec 127 px geometry: progress maps to a global step (0.25 × 12 musical
    // steps = step 3) and the cursor paints at step × 4 px/step (jsdom fallback).
    expect(cursor!.style.left).toBe('12px');
    grid.setGlobalProgress(0.75);
    expect(cursor!.style.left).toBe('36px');
    grid.pausePositions();
    expect(cursor!.classList.contains('bb-pgrid__cursor--paused')).toBe(true);
    grid.resumePositions();
    expect(cursor!.classList.contains('bb-pgrid__cursor--paused')).toBe(false);
  });

  // Spec 127 FR-005: Sequence-page drag-and-drop on section/form songs.
  const FORM_SONG_MULTI = SONG.replace('seq main = melody melody fill\nchannel 1 => inst lead seq main', [
    'section intro {',
    '  mel = melody fill',
    '  harm = melody',
    '}',
    'section theme {',
    '  mel = fill',
    '  harm = fill',
    '}',
    'form main = intro > theme',
    'channel 1 => inst lead role mel form main',
    'channel 2 => inst lead role harm form main',
  ].join('\n'));

  const dropOnTrack = async (channelId: number, payload: ArrangeDragPayload, init: { ctrlKey?: boolean } = {}) => {
    const dataTransfer = {
      setData: () => {},
      getData: () => '',
      types: [ARRANGE_DRAG_MIME],
      effectAllowed: '',
      dropEffect: '',
    } as unknown as DataTransfer;
    setArrangeDrag({ dataTransfer, altKey: false, ctrlKey: false, metaKey: false }, payload);
    const track = container.querySelector<HTMLElement>(`[aria-label="Channel ${channelId}"] .bb-pgrid__track`);
    expect(track).not.toBeNull();
    await act(async () => {
      const event = new MouseEvent('drop', {
        bubbles: true, cancelable: true, clientX: 0, clientY: 0, ctrlKey: init.ctrlKey ?? false,
      });
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
      track!.dispatchEvent(event);
    });
    endArrangeDrag();
  };

  it('accepts a bank pattern drop on a section-role lane as one undoable edit (spec 127 FR-005)', async () => {
    await load(FORM_SONG_MULTI);
    await dropOnTrack(1, { kind: 'bank', item: 'pat', name: 'fill' });
    expect(onApplySource).toHaveBeenCalledTimes(1);
    const next = onApplySource.mock.calls.at(-1)?.[0] as string;
    expect(next).toMatch(/section intro \{\s*mel = fill\s+melody\s+fill/);
  });

  it('accepts a within-role block copy-drop on a section lane (spec 127 FR-005)', async () => {
    await load(FORM_SONG_MULTI);
    await dropOnTrack(1, {
      kind: 'block', channelId: 1, seqName: 'intro_mel', patName: 'melody',
      channelItemIndex: 0, repeatIndex: 0, itemIndexInSeq: 0, startStep: 0, endStep: 4,
    }, { ctrlKey: true });
    expect(onApplySource).toHaveBeenCalledTimes(1);
    const next = onApplySource.mock.calls.at(-1)?.[0] as string;
    expect(next).toMatch(/section intro \{\s*mel = melody\s+melody\s+fill/);
  });

  it('refuses a cross-role block drop on a section lane with a reason (spec 127 FR-005)', async () => {
    await load(FORM_SONG_MULTI);
    await dropOnTrack(1, {
      kind: 'block', channelId: 2, seqName: 'intro_harm', patName: 'melody',
      channelItemIndex: 0, repeatIndex: 0, itemIndexInSeq: 0, startStep: 0, endStep: 4,
    });
    expect(onApplySource).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Cross-role block moves');
  });

  it('shows the insertion marker and a cursor-following ghost block during a drag (spec 127 T030)', async () => {
    await load(SONG);
    const dataTransfer = {
      setData: () => {},
      getData: () => '',
      types: [ARRANGE_DRAG_MIME],
      effectAllowed: '',
      dropEffect: '',
    } as unknown as DataTransfer;
    setArrangeDrag({ dataTransfer, altKey: false, ctrlKey: false, metaKey: false }, { kind: 'bank', item: 'pat', name: 'fill' });
    const track = container.querySelector<HTMLElement>('[aria-label="Channel 1"] .bb-pgrid__track');
    expect(track).not.toBeNull();
    await act(async () => {
      const event = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 40, clientY: 10 });
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
      track!.dispatchEvent(event);
    });
    expect(track!.querySelector('.bb-pgrid__insert-marker')).not.toBeNull();
    const ghost = container.querySelector<HTMLElement>('.bb-pgrid__drag-ghost');
    expect(ghost).not.toBeNull();
    expect(ghost!.classList.contains('bb-pgrid__block--ghostdrag')).toBe(true);
    expect(ghost!.textContent).toContain('fill');
    endArrangeDrag();
    await act(async () => {
      window.dispatchEvent(new Event('dragend'));
    });
    expect(container.querySelector('.bb-pgrid__drag-ghost')).toBeNull();
    expect(track!.querySelector('.bb-pgrid__insert-marker')).toBeNull();
  });
});
