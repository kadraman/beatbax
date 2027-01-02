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
import { settingTrackerLengthShrink } from '@beatbax/app-core/stores/settings.store';

import { createDesktopTrackerPanel, type DesktopTrackerPanelHandle } from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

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
    settingTrackerLengthShrink.set('rests');
    localStorage.removeItem('ui.tracker.lengthShrink');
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

  it('shows note pages with note-level knobs only (no SOUND/SWEEP — those live in the Instrument Editor)', async () => {
    expect(knobBar()).not.toBeNull();
    const tabs = Array.from(container.querySelectorAll('.bb-knobbar__tab')).map((t) => t.textContent);
    expect(tabs).toEqual(['NOTE', 'VIB', 'ARP', 'BEND']); // shared vocabulary page names (SC-005); no Edit-instrument action (spec 121: INST lane owns that)
    const knobs = Array.from(container.querySelectorAll('.bb-knobbar__knob')).map((k) => k.getAttribute('data-knob'));
    expect(knobs).toEqual(['note.pitch', 'note.length', 'note.pan']);
    const target = container.querySelector('[data-knob="note.pitch"] .bb-knobbar__target');
    expect(target?.textContent).toBe('this note');
    // VIB page has only Depth/Rate; ARP only offsets (no malformed arp:,7 knobs)
    await clickTab('VIB');
    expect(Array.from(container.querySelectorAll('.bb-knobbar__knob')).map((k) => k.getAttribute('data-knob')))
      .toEqual(['vib.depth', 'vib.rate']);
    await clickTab('ARP');
    expect(Array.from(container.querySelectorAll('.bb-knobbar__knob')).map((k) => k.getAttribute('data-knob')))
      .toEqual(['arp.offsets']);
  });

  it('has no "Edit instrument" action in the tab row — the INST lane owns that (spec 121)', async () => {
    const btn = Array.from(container.querySelectorAll('.bb-knobbar__tab'))
      .find((b) => b.textContent?.includes('Edit instrument'));
    expect(btn).toBeUndefined();
    expect(container.querySelector('.bb-knobbar__tab--action')).toBeNull();
  });

  it('Game Boy pan knob writes gb:pan L/C/R detents (not numeric pan=)', async () => {
    await key(knobCanvas('note.pan')!, 'PageUp'); // no pan yet -> detent 0 = L
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('gb:pan:L');
    expect(applySource.mock.calls[0][0]).not.toContain('pan=');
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
    const cell = (n: string) => container.querySelector(`[data-step="${parseInt(n, 10)}"]`) as HTMLButtonElement | null ?? undefined;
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
    const cell = (n: string) => container.querySelector(`[data-step="${parseInt(n, 10)}"]`) as HTMLButtonElement | null ?? undefined;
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

  it('length shrink follows the Shrink toggle: rests by default, Delete removes cells', async () => {
    const LONG = [
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat melody = C4:4 D4 E4 F4',
      'seq main = melody',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n');
    await act(async () => panel.setParseState(LONG, parse(LONG)));

    const toggle = container.querySelector('[data-testid="knob-length-shrink"]');
    expect(toggle).not.toBeNull();
    // Footer row: left-aligned label + segmented Rests|Delete group (spec 121).
    expect(toggle!.querySelector('.bb-knobbar__shrink-label')?.textContent).toBe('Shrink');
    expect(toggle!.querySelector('.bb-knobbar__opts')?.getAttribute('role')).toBe('group');
    const opt = (label: string) => Array.from(toggle!.querySelectorAll('button'))
      .find((b) => b.textContent === label) as HTMLButtonElement;
    expect(opt('Rests').getAttribute('aria-pressed')).toBe('true');

    // Default: the freed cell becomes a rest and the pattern keeps its length.
    await key(knobCanvas('note.length')!, 'ArrowDown'); // length 4 -> 3 (one detent per arrow)
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat melody = C4:3 . D4 E4 F4');

    // Switch to Delete: the freed cell is removed and later cells shift left.
    await act(async () => opt('Delete').click());
    expect(settingTrackerLengthShrink.get()).toBe('delete');
    expect(opt('Delete').getAttribute('aria-pressed')).toBe('true');
    // Reopen the untouched pattern and shrink again with Delete selected.
    await act(async () => panel.setParseState(LONG, parse(LONG)));
    await key(knobCanvas('note.length')!, 'ArrowDown'); // length 4 -> 3, cell deleted
    expect(applySource).toHaveBeenCalledTimes(2);
    // Cells were removed, not released: the pattern line lost a step.
    const patternLine = (applySource.mock.calls[1][0] as string).match(/pat melody = .*/)?.[0];
    expect(patternLine).toBe('pat melody = C4:3 D4 E4 F4');
  });

  it('sits as a sibling of the step canvas in the editor region, never inside the scrolling steps', async () => {
    const editor = container.querySelector('.bb-tracker-panel__editor');
    expect(editor).not.toBeNull();
    expect(knobBar()!.parentElement).toBe(editor);
    expect(editor!.querySelector('.bb-tracker-panel__canvas [data-testid="knob-bar"]')).toBeNull();
    expect(editor!.querySelector('.bb-tracker-panel__steps')).not.toBeNull();
  });

  it('stacks tabs and the target caption above the knobs, with each knob value (mockup 06)', async () => {
    const bar = knobBar()!;
    const head = bar.querySelector('.bb-knobbar__head');
    expect(head).not.toBeNull();
    // Tabs stay in the head row, never beside the knobs: switching pages cannot
    // shift the knob row.
    expect(head!.querySelectorAll('.bb-knobbar__tab').length).toBeGreaterThanOrEqual(4);
    expect(bar.querySelector('.bb-knobbar__knobs')!.previousElementSibling).toBe(head);

    const caption = bar.querySelector('[data-testid="knob-target-caption"]');
    expect(caption!.textContent).toContain('this note');
    expect(caption!.textContent).toContain('step 1, C4');

    const value = (id: string) => bar.querySelector(`[data-testid="knob-value-${id}"]`)?.textContent;
    expect(value('note.pitch')).toBe('C4');
    expect(value('note.length')).toBe('1');
  });

  it('a keyboard turn commits immediately and is not requeued for a later drag', async () => {
    // Keyboard turn on the pitch knob: one committed edit, nothing left pending.
    await key(knobCanvas('note.pitch')!, 'ArrowUp');
    expect(applySource).toHaveBeenCalledTimes(1);

    // A later drag on the length knob commits once on release — and must not
    // replay the already-committed keyboard value (extra undo, wrong target).
    const knobsRow = container.querySelector('.bb-knobbar__knobs')!;
    const canvas = knobCanvas('note.length')!;
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientY: 100 }));
      knobsRow.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientY: 40 })); // drag up -> longer note
      window.dispatchEvent(new MouseEvent('mouseup', {}));
    });
    await act(async () => {
      window.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    expect(applySource).toHaveBeenCalledTimes(2); // keyboard + one drag, no stale replay
    const dragNext = applySource.mock.calls[1][0] as string;
    expect(dragNext).toMatch(/pat melody = C#4:\d+ wob/); // the drag changed length, not pitch again
  });

  it('drops a named-effect confirmation when the selection changes while it is open', async () => {
    const cell = (n: string) => container.querySelector(`[data-step="${parseInt(n, 10)}"]`) as HTMLButtonElement | null ?? undefined;
    await act(async () => cell('02')!.click()); // step index 1, the wob hit
    await clickTab('VIB');
    await key(knobCanvas('vib.depth')!, 'ArrowUp');
    const prompt = container.querySelector('[data-testid="knob-named-prompt"]');
    expect(prompt).not.toBeNull();
    expect(applySource).not.toHaveBeenCalled();

    // Selecting another cell while the prompt is open invalidates it: confirming
    // must not apply the edit to the new selection.
    await act(async () => cell('01')!.click());
    expect(container.querySelector('[data-testid="knob-named-prompt"]')).toBeNull();
    expect(applySource).not.toHaveBeenCalled();
  });

  it('no instrument knobs remain: turning every page never emits an instrument patch', async () => {
    for (const tab of ['NOTE', 'VIB', 'ARP', 'BEND']) {
      await clickTab(tab);
      for (const knobEl of Array.from(container.querySelectorAll('.bb-knobbar__knob canvas'))) {
        await key(knobEl as HTMLCanvasElement, 'ArrowUp');
      }
    }
    expect(patches).toHaveLength(0); // instrument sound is edited in the Instrument Editor only
  });

  it('pulls the shared session on pattern/channel changes at the same step index, ignoring session-only changes', async () => {
    // `a` sounds on channel 1 (lead), `b` on channel 2 (bass).
    const TWO = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat a = C4 . E4 .',
      'pat b = G3 . B3 .',
      'seq sa = a',
      'seq sb = b',
      'channel 1 => inst lead seq sa',
      'channel 2 => inst bass seq sb',
      '',
    ].join('\n');
    // Same patterns, but the channel bindings are swapped: `b` now sounds on
    // channel 1 (lead) and `a` on channel 2 (bass).
    const SWAPPED = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat a = C4 . E4 .',
      'pat b = G3 . B3 .',
      'seq sa = a',
      'seq sb = b',
      'channel 1 => inst lead seq sb',
      'channel 2 => inst bass seq sa',
      '',
    ].join('\n');
    const selects: string[] = [];
    bus.on('instrument-editor:select', ({ name }) => selects.push(name));
    await act(async () => panel.setParseState(TWO, parse(TWO)));
    // activePattern 'a', selectedStep 0, session 'lead' (beforeEach) — no emit on load.
    expect(selects).toEqual([]);

    // A session-only change (e.g. a Banks drawer pick) must not be answered
    // by the knob bar (spec 128 amendment 2027-01-01: no revert of drawer picks).
    await act(async () => { instrumentSessionSelected.set('bass'); });
    expect(selects).toEqual([]);
    await act(async () => { instrumentSessionSelected.set('lead'); });
    expect(selects).toEqual([]);

    // Same step index (0) in a different pattern: the session follows pattern
    // b's instrument even though the step index did not change.
    await act(async () => { panel.selectPattern('b'); });
    expect(selects).toEqual(['bass']);

    // Session-only change again — still ignored.
    await act(async () => { instrumentSessionSelected.set('bass'); });
    expect(selects).toEqual(['bass']);

    // Same pattern + step, but the channel binding changed (b now on channel
    // 1 / lead): the session follows the new channel's instrument.
    await act(async () => { panel.setParseState(SWAPPED, parse(SWAPPED)); });
    expect(selects).toEqual(['bass', 'lead']);
  });
});
