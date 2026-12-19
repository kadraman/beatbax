/// <reference path="./test-types.d.ts" />

/**
 * Spec 134: multi-cell selection + bulk edit in the step editor.
 * T010/T011/T012 (US1 selection gestures + rendering) and T020/T021/T022
 * (US2 bulk actions, one commit per batch, shared gate once, knob-bar
 * indeterminate state).
 */

import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { EventBus } from '@beatbax/app-core/utils/event-bus';
import {
  settingTrackerKnobLayout,
  settingTrackerStepRows,
} from '@beatbax/app-core/stores/settings.store';
import {
  createDesktopTrackerPanel,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no canvas 2d context; RotaryKnob only needs the method calls to exist.
const canvasCtxStub = new Proxy({}, {
  get: (_t, prop) => {
    if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
    return () => undefined;
  },
  set: () => true,
});
HTMLCanvasElement.prototype.getContext = (() => canvasCtxStub) as unknown as typeof HTMLCanvasElement.prototype.getContext;

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat melody = C4 D4 E4 F4 G4 A4 B4 C5',
  '',
].join('\n');

const SHARED_SONG = [
  'chip gameboy',
  'inst lead type=pulse1',
  'pat melody_pat = C5 E5 G5 C6',
  'seq lead_seq = melody_pat melody_pat',
  'channel 1 => inst lead seq lead_seq',
  '',
].join('\n');

describe('DesktopTrackerPanel multi-cell select + bulk edit (spec 134)', () => {
  let container: HTMLDivElement;
  let panel: DesktopTrackerPanelHandle;
  let applySource: jest.Mock;
  let onAuditionCell: jest.Mock;
  let bus: EventBus;

  beforeEach(async () => {
    localStorage.removeItem('beatbax.tracker.auditionOnClick');
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    onAuditionCell = jest.fn();
    bus = new EventBus();
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onAuditionCell,
        eventBus: bus,
      });
    });
  });

  afterEach(async () => {
    await act(async () => panel.dispose());
    container.remove();
    settingTrackerKnobLayout.set('auto');
    settingTrackerStepRows.set('wrap');
    localStorage.removeItem('ui.tracker.knobLayout');
    localStorage.removeItem('ui.tracker.stepRows');
  });

  async function open(source: string): Promise<void> {
    await act(async () => {
      panel.setParseState(source, parse(source));
      panel.show();
    });
  }

  function cell(stepNumber: number): HTMLButtonElement {
    const el = container.querySelector(`[data-step="${stepNumber}"]`);
    if (!el) throw new Error(`no cell data-step=${stepNumber}`);
    return el as HTMLButtonElement;
  }

  /** data-step numbers of cells currently carrying bb-stepcell--selected. */
  function selectedSteps(): number[] {
    return Array.from(container.querySelectorAll('.bb-stepcell.bb-stepcell--selected'))
      .map((el) => Number(el.querySelector('.bb-stepcell__face')?.getAttribute('data-step')))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
  }

  function pointerDown(el: HTMLElement, init: MouseEventInit = {}): Promise<void> {
    return act(async () => {
      el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, ...init }));
    });
  }

  function click(el: HTMLElement, init: MouseEventInit = {}): Promise<void> {
    return act(async () => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));
    });
  }

  function contextMenuOn(el: HTMLElement): Promise<void> {
    return act(async () => {
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
    });
  }

  function key(k: string, init: KeyboardEventInit = {}): Promise<void> {
    const panelEl = container.querySelector('[data-testid="desktop-tracker-panel"]') as HTMLDivElement;
    panelEl.focus();
    return act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
    });
  }

  function menuButton(label: string): HTMLButtonElement {
    const el = Array.from(document.querySelectorAll('.bb-tracker-contextmenu__item'))
      .find((b) => b.textContent?.includes(label));
    if (!el) throw new Error(`no menu item ${label}`);
    return el as HTMLButtonElement;
  }

  it('click anchors a single cell; Shift+click selects the contiguous range (US1 1-2)', async () => {
    await open(SONG);
    expect(panel.getSelectedPattern()).toBe('melody');

    await click(cell(3));
    expect(selectedSteps()).toEqual([3]);

    await pointerDown(cell(7), { shiftKey: true });
    await click(cell(7), { shiftKey: true });
    expect(selectedSteps()).toEqual([3, 4, 5, 6, 7]);
  });

  it('Ctrl+click toggles a cell without moving the anchor (US1 3)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(5), { shiftKey: true });
    await click(cell(5), { shiftKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4, 5]);

    await click(cell(3), { ctrlKey: true });
    expect(selectedSteps()).toEqual([2, 4, 5]);

    await click(cell(3), { metaKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4, 5]);
  });

  it('click-drag selects the dragged range from the drag-start anchor (US1 4)', async () => {
    await open(SONG);

    // The drag tracks window-level pointermove + elementFromPoint (robust to
    // implicit pointer capture on the pointerdown cell), so stub hit-testing.
    const doc = document as Document & { elementFromPoint?: (x: number, y: number) => Element | null };
    const origEfp = doc.elementFromPoint;
    await pointerDown(cell(2));
    await click(cell(2));

    doc.elementFromPoint = () => cell(3);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    doc.elementFromPoint = () => cell(4);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    expect(selectedSteps()).toEqual([2, 3, 4]);

    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointerup'));
    });
    // After pointerup the drag no longer extends.
    doc.elementFromPoint = () => cell(6);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    expect(selectedSteps()).toEqual([2, 3, 4]);
    doc.elementFromPoint = origEfp;
  });

  it('dragging back to the anchor cell collapses the selection to just that cell', async () => {
    await open(SONG);

    const doc = document as Document & { elementFromPoint?: (x: number, y: number) => Element | null };
    const origEfp = doc.elementFromPoint;
    await pointerDown(cell(2));
    await click(cell(2));

    doc.elementFromPoint = () => cell(4);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    doc.elementFromPoint = () => cell(6);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    expect(selectedSteps()).toEqual([2, 3, 4, 5, 6]);

    // Drag back onto the anchor: the range collapses to the anchor alone.
    doc.elementFromPoint = () => cell(2);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    expect(selectedSteps()).toEqual([2]);

    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointerup'));
    });
    doc.elementFromPoint = origEfp;

    // A bulk edit now modifies only the anchor cell.
    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 . E4 F4 G4 A4 B4 C5');
  });

  it('Ctrl+click on the anchor cell removes its highlight; highlights match the bulk edit (US1 3)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(5), { shiftKey: true });
    await click(cell(5), { shiftKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4, 5]);

    // Ctrl+click the selectedStep cell (5): deselected, so no longer highlighted.
    await click(cell(5), { ctrlKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4]);

    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 . . . G4 A4 B4 C5');
  });

  it('Escape collapses a multi-selection back to the anchor cell (US1 5)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(6), { shiftKey: true });
    await click(cell(6), { shiftKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4, 5, 6]);

    await key('Escape');
    expect(selectedSteps()).toEqual([6]); // anchor = last shift+clicked cell's selectedStep
  });

  it('the append + cell is never selectable', async () => {
    await open(SONG);

    const append = container.querySelector('.bb-stepcell--append');
    expect(append).not.toBeNull();
    await click(cell(8));
    await pointerDown(cell(8), { shiftKey: true });
    await click(cell(8), { shiftKey: true });
    expect(append!.classList.contains('bb-stepcell--selected')).toBe(false);
    expect(append!.querySelector('[data-step]')).toBeNull();
  });

  it('Delete with a multi-selection is one bulk Set rest — one applySource call (US2 1, SC-002)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(5), { shiftKey: true });
    await click(cell(5), { shiftKey: true });
    expect(selectedSteps()).toEqual([2, 3, 4, 5]);

    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 . . . . A4 B4 C5');
  });

  it('keyboard note entry on a multi-selection is a bulk Set note (US2 2)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(4), { shiftKey: true });
    await click(cell(4), { shiftKey: true });

    await key('G');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 G4 G4 G4 G4 A4 B4 C5');
  });

  it('_ on a multi-selection is a bulk Clear (sustain) (US2 3)', async () => {
    await open(SONG);

    await click(cell(6));
    await pointerDown(cell(8), { shiftKey: true });
    await click(cell(8), { shiftKey: true });

    await key('_');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 D4 E4 F4 G4 _ _ _');
  });

  it('right-click on the selection opens the bulk menu; Set rest applies one batch (FR-003)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(5), { shiftKey: true });
    await click(cell(5), { shiftKey: true });
    await contextMenuOn(cell(4));

    const menu = document.querySelector('[data-testid="tracker-bulk-menu"]');
    expect(menu).not.toBeNull();
    expect(menu!.textContent).toContain('4 steps selected');

    await click(menuButton('Set rest'));
    expect(document.querySelector('[data-testid="tracker-bulk-menu"]')).toBeNull();
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 . . . . A4 B4 C5');
  });

  it('right-click on an unselected cell collapses to that cell and the menu acts on it', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(6), { shiftKey: true });
    await click(cell(6), { shiftKey: true });
    await contextMenuOn(cell(8)); // not in the selection

    const menu = document.querySelector('[data-testid="tracker-bulk-menu"]');
    expect(menu!.textContent).toContain('1 step selected');
    await click(menuButton('Set rest'));
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 D4 E4 F4 G4 A4 B4 .');
  });

  it('the shared-edit gate prompts once for a whole bulk batch (US2 4)', async () => {
    await open(SHARED_SONG);
    await act(async () => {
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody_pat',
        seqName: 'lead_seq',
        startStep: 0,
        endStep: 4,
        itemIndexInSeq: 0,
      });
    });

    await click(cell(1));
    await pointerDown(cell(3), { shiftKey: true });
    await click(cell(3), { shiftKey: true });
    expect(selectedSteps()).toEqual([1, 2, 3]);

    await key('Delete');
    // One prompt for the whole batch, no commit yet.
    expect(applySource).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="tracker-make-unique-dialog"]')).not.toBeNull();

    const editAll = document.querySelector('button[aria-label="Edit all linked uses"]') as HTMLButtonElement | null;
    expect(editAll).not.toBeNull();
    await click(editAll!);
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody_pat = . . . C6');
  });

  it('knob bar is indeterminate on a heterogeneous multi-selection and normal on a homogeneous one (FR-007)', async () => {
    await open(SONG);

    await click(cell(2));
    await pointerDown(cell(5), { shiftKey: true });
    await click(cell(5), { shiftKey: true });

    let knobBar = container.querySelector('[data-testid="knob-bar"]');
    expect(knobBar?.getAttribute('data-indeterminate')).toBe('true');
    expect(knobBar?.textContent).toContain('4 steps selected (mixed)');

    // Homogeneous selection: make steps 2-4 rests first, then select them.
    await key('Escape'); // collapse to anchor (cell 5)
    applySource.mockClear();
    await click(cell(2));
    await pointerDown(cell(4), { shiftKey: true });
    await click(cell(4), { shiftKey: true });
    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    const edited = applySource.mock.calls[0][0] as string;
    await act(async () => panel.setParseState(edited, parse(edited)));

    await click(cell(2));
    await pointerDown(cell(4), { shiftKey: true });
    await click(cell(4), { shiftKey: true });
    knobBar = container.querySelector('[data-testid="knob-bar"]');
    expect(knobBar?.getAttribute('data-indeterminate')).toBeNull();
  });

  it('Together mode: Shift/Ctrl+click on the editing row multi-selects local steps and bulk-edits once', async () => {
    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat lead_pat = C4 D4 E4 F4',
      'pat bass_pat = C3 D3',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat',
      '',
    ].join('\n');
    await act(async () => {
      panel.setParseState(song, parse(song), resolveSong(parse(song)));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: null, startStep: 0, endStep: 4 });
      panel.show();
    });
    const scopeBtn = (label: string) =>
      Array.from(container.querySelectorAll('button')).find((b) => b.textContent === label) as HTMLButtonElement;
    await act(async () => { scopeBtn('Together').click(); });

    const matrixCell = (label: string) =>
      container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
    const selectedMatrix = () => Array.from(container.querySelectorAll('.bb-tracker-slice .bb-stepcell--selected'))
      .map((el) => el.getAttribute('aria-label'));

    const c1 = matrixCell('Channel 1, song step 1: lead_pat, pattern step 1');
    const c3 = matrixCell('Channel 1, song step 3: lead_pat, pattern step 3');
    const c2 = matrixCell('Channel 1, song step 2: lead_pat, pattern step 2');
    expect(c1 && c3 && c2).toBeTruthy();

    await click(c1);
    expect(selectedMatrix()).toHaveLength(1);

    // Drag from c1 across to c3 selects the range (window pointermove + elementFromPoint).
    const doc = document as Document & { elementFromPoint?: (x: number, y: number) => Element | null };
    const origEfp = doc.elementFromPoint;
    await pointerDown(c1);
    doc.elementFromPoint = () => c3;
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointermove', { buttons: 1 }));
    });
    expect(selectedMatrix()).toHaveLength(3);
    await act(async () => {
      globalThis.dispatchEvent(new MouseEvent('pointerup'));
    });
    doc.elementFromPoint = origEfp;

    // Shift+click extends from the anchor (must not collapse to the clicked cell).
    await click(c3, { shiftKey: true });
    expect(selectedMatrix()).toHaveLength(3);
    // Ctrl+click toggles one cell out.
    await click(c2, { ctrlKey: true });
    expect(selectedMatrix()).toHaveLength(2);

    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    // Ctrl+click removed step 2 from the selection, so the batch rests steps 1 and 3.
    expect(applySource.mock.calls[0][0]).toContain('pat lead_pat = . D4 . F4');
  });

  it('single-cell behaviour is unchanged: plain click + Delete edits one cell, one commit', async () => {
    await open(SONG);

    await click(cell(3));
    expect(selectedSteps()).toEqual([3]);
    await key('Delete');
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4 D4 . F4 G4 A4 B4 C5');
  });
});
