/// <reference path="./test-types.d.ts" />

/**
 * T041-T043: the step-editor knob bar (DesktopKnobBar) — pages from the knob
 * model, drag/keyboard input, one undo per completed drag, "this note only /
 * all ×N" prompt for shared named effects (T042), instrument knobs routed to
 * the shared session (T043/T043a).
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';

import { EventBus } from '@beatbax/app-core/utils/event-bus';
import { instrumentSessionDraft, instrumentSessionSelected } from '@beatbax/app-core/stores/instrument-session.store';

import { createDesktopTrackerPanel, type DesktopTrackerPanelHandle } from '../src/renderer/src/components/panels/DesktopTrackerPanel';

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
  'effect wob = vib:4,6',
  'pat melody = C4 wob E4 wob',
  'seq main = melody',
  'channel 1 => inst lead seq main',
  '',
].join('\n');

describe('DesktopKnobBar (T041-T043)', () => {
  let container: HTMLDivElement;
  let panel: DesktopTrackerPanelHandle;
  let applySource: jest.Mock;
  let bus: EventBus;
  let patches: Array<Record<string, unknown>>;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    bus = new EventBus();
    patches = [];
    instrumentSessionSelected.set('lead');
    instrumentSessionDraft.set({ type: 'pulse1', duty: '50', env: '12,down' });
    bus.on('instrument-editor:patch', ({ patch }) => patches.push(patch));
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        eventBus: bus,
        onVisibilityChange: () => undefined,
      });
      panel.setParseState(SONG, parse(SONG));
      panel.show();
    });
  });

  afterEach(async () => {
    await act(async () => panel.dispose());
    container.remove();
  });

  const knobBar = () => container.querySelector('[data-testid="knob-bar"]');
  const knobCanvas = (id: string) =>
    container.querySelector<HTMLCanvasElement>(`[data-knob="${id}"] canvas`);
  const key = async (canvas: HTMLCanvasElement, k: string) => {
    await act(async () => {
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    });
  };
  const clickTab = async (label: string) => {
    const tab = Array.from(container.querySelectorAll('.bb-knobbar__tab')).find((t) => t.textContent === label);
    expect(tab).toBeDefined();
    await act(async () => (tab as HTMLButtonElement).click());
  };

  it('shows note pages + instrument pages with 4 knobs max and target labels', async () => {
    expect(knobBar()).not.toBeNull();
    const tabs = Array.from(container.querySelectorAll('.bb-knobbar__tab')).map((t) => t.textContent);
    expect(tabs).toEqual(['NOTE', 'VIB', 'ARP', 'BEND', 'SOUND', 'SWEEP']); // shared vocabulary page names (SC-005)
    const knobs = Array.from(container.querySelectorAll('.bb-knobbar__knob')).map((k) => k.getAttribute('data-knob'));
    expect(knobs).toEqual(['note.pitch', 'note.length', 'note.inst', 'note.pan']);
    const target = container.querySelector('[data-knob="note.pitch"] .bb-knobbar__target');
    expect(target?.textContent).toBe('this note');

    await clickTab('SOUND');
    const soundTarget = container.querySelector('[data-knob="inst.duty"] .bb-knobbar__target');
    expect(soundTarget?.textContent).toMatch(/^instrument ×\d+$/);
  });

  it('keyboard turn commits one edit per keypress (pitch knob)', async () => {
    const canvas = knobCanvas('note.pitch');
    expect(canvas).not.toBeNull();
    await key(canvas!, 'ArrowUp'); // 50% -> 52% -> semitone 61 = C#4
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C#4 wob E4 wob');
  });

  it('a completed drag is a single undoable edit', async () => {
    const knobsRow = container.querySelector('.bb-knobbar__knobs')!;
    const canvas = knobCanvas('note.pitch')!;
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientY: 100 }));
      knobsRow.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientY: 60 })); // drag up ~40px -> +60%
      window.dispatchEvent(new MouseEvent('mousemove', { clientY: 40 })); // further -> +90%
      window.dispatchEvent(new MouseEvent('mouseup', {}));
    });
    expect(applySource).not.toHaveBeenCalled(); // nothing committed mid-drag
    await act(async () => {
      window.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    expect(applySource).toHaveBeenCalledTimes(1); // one undo per drag
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('pat melody =');
    expect(next).not.toContain('C4 wob');
  });

  it('T042: shared named effect knob asks "this note only / all ×N"', async () => {
    // Select the first wob hit step (step index 1).
    const cell = (n: string) => Array.from(container.querySelectorAll('button')).find((el) => el.textContent?.startsWith(n));
    await act(async () => cell('02')!.click()); // step index 1 = first wob hit
    await clickTab('VIB');
    const canvas = knobCanvas('vib.depth')!;
    await key(canvas, 'ArrowUp'); // 4 -> 6
    const prompt = container.querySelector('[data-testid="knob-named-prompt"]');
    expect(prompt).not.toBeNull();
    expect(prompt!.textContent).toContain('wob');
    expect(prompt!.textContent).toContain('×2');
    expect(applySource).not.toHaveBeenCalled();

    const allBtn = Array.from(prompt!.querySelectorAll('button')).find((b) => b.textContent === 'All ×2')!;
    await act(async () => allBtn.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('effect wob = vib:6,6'); // preset edited once
  });

  it('T042: "this note only" inlines the edited body on that step', async () => {
    const cell = (n: string) => Array.from(container.querySelectorAll('button')).find((el) => el.textContent?.startsWith(n));
    await act(async () => cell('02')!.click());
    await clickTab('VIB');
    await key(knobCanvas('vib.depth')!, 'ArrowUp');
    const prompt = container.querySelector('[data-testid="knob-named-prompt"]')!;
    const noteBtn = Array.from(prompt.querySelectorAll('button')).find((b) => b.textContent === 'This note only')!;
    await act(async () => noteBtn.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('C4 vib:6,6 E4 wob'); // only this step inlined
    expect(next).toContain('effect wob = vib:4,6'); // preset untouched
  });

  it('T043: instrument knob routes a patch to the shared session event', async () => {
    await clickTab('SOUND');
    const canvas = knobCanvas('inst.duty')!;
    // duty=50 is detent index 2 of [12.5,25,50,75] (66.7%); PageUp x2 -> index 3 = 75
    await key(canvas, 'PageUp');
    await key(canvas, 'PageUp');
    expect(patches.length).toBeGreaterThan(0);
    expect(patches.at(-1)).toEqual({ duty: '75' });
    expect(applySource).not.toHaveBeenCalled(); // instrument knobs don't touch pattern source
  });
});
