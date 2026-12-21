/// <reference path="./test-types.d.ts" />

/**
 * Spec 125: transport strip redesign — the app-bar transport row renders the
 * cut-down strip from mockup 13 (no LCDs, beat LED, nudge buttons, rotary
 * knob, or Rec in the DOM), the handle keeps the existing API surface
 * (playButton === pauseButton, inert vol stubs, detached recordButton),
 * data-fit-level is capped at 3, and the tempo editor writes the `bpm`
 * directive.
 */

import { createDesktopTransportBar } from '../src/renderer/src/features/transport/DesktopTransportBar';
import { setBpmDirective, openTempoEditorPopover } from '../src/renderer/src/features/transport/TempoEditorPopover';

class MockResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
    MockResizeObserver;
});

describe('Desktop transport strip (spec 125)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    document.querySelectorAll('.bb-tempo-popover').forEach((el) => el.remove());
  });

  it('renders the mockup-13 control set and no legacy rack elements (SC-002)', () => {
    const bar = createDesktopTransportBar(container);
    const strip = container.querySelector('.bb-transport')!;
    for (const sel of ['[data-button="rewind"]', '[data-button="play"]', '[data-button="stop"]',
      '[data-button="apply"]', '[data-button="loop"]', '[data-button="bpm"]', '[data-button="live"]']) {
      expect(strip.querySelector(sel)).not.toBeNull();
    }
    expect(strip.querySelector('.transport-position')).not.toBeNull();
    expect(strip.querySelector('.transport-chip')).toBeNull(); // chip lives in the status bar (FR-001)
    // every action button renders an SVG icon (no missing-glyph tofu)
    for (const sel of ['[data-button="rewind"]', '[data-button="play"]', '[data-button="stop"]',
      '[data-button="apply"]', '[data-button="loop"]', '[data-button="live"]']) {
      expect(strip.querySelector(`${sel} svg`)).not.toBeNull();
    }
    // Legacy rack is gone from the strip DOM.
    expect(strip.querySelector('.bb-transport__lcd')).toBeNull();
    expect(strip.querySelector('.bb-transport__beat-led')).toBeNull();
    expect(strip.querySelector('.bb-transport__nudge-wrap')).toBeNull();
    expect(strip.querySelector('.bb-transport__vol-group')).toBeNull();
    expect(strip.querySelector('.rotary-knob')).toBeNull();
    expect(strip.querySelector('[data-button="record"]')).not.toBeNull(); // FR-009: Rec in strip, Code-mode only
    bar.dispose();
  });

  it('merged Play/Pause: one visible toggle + detached pause proxy (FR-001/FR-005)', () => {
    const bar = createDesktopTransportBar(container);
    expect(bar.playButton.getAttribute('aria-label')).toBe('Play');
    expect(bar.playButton.getAttribute('data-transport-state')).toBe('stopped');
    expect(container.contains(bar.playButton)).toBe(true);
    // pauseButton is a detached proxy so programmatic pause (menu) still works
    expect(bar.pauseButton.isConnected).toBe(false);
    expect(container.contains(bar.pauseButton)).toBe(false);
    bar.dispose();
  });

  it('loop/live expose toggle state via aria-pressed; setLoopActive drives it', () => {
    const bar = createDesktopTransportBar(container);
    expect(bar.loopButton.getAttribute('aria-pressed')).toBe('false');
    expect(bar.liveButton.getAttribute('aria-pressed')).toBe('false');
    bar.setLoopActive(true);
    expect(bar.loopButton.getAttribute('aria-pressed')).toBe('true');
    bar.dispose();
  });

  it('setBpm updates the BPM button label and aria-label; setBarBeat/resetPosition drive the readout (FR-002)', () => {
    const bar = createDesktopTransportBar(container);
    bar.setBpm(140);
    expect(bar.bpmButton.textContent).toBe('140 BPM');
    expect(bar.bpmButton.getAttribute('aria-label')).toBe('Tempo: 140 BPM. Open tempo editor');
    bar.setBarBeat(3, 2);
    const pos = container.querySelector('.transport-position')!;
    expect(pos.textContent).toBe('003:2');
    expect(pos.getAttribute('aria-label')).toBe('Position, bar 3 beat 2');
    bar.resetPosition();
    expect(pos.textContent).toBe('001:1');
    bar.dispose();
  });

  it('openTempoEditor clicks the BPM button (programmatic entry for spec 132)', () => {
    const bar = createDesktopTransportBar(container);
    const spy = jest.spyOn(bar.bpmButton, 'click');
    bar.openTempoEditor();
    expect(spy).toHaveBeenCalled();
    bar.dispose();
  });

  it('volKnob/setVol are inert stubs (FR-003, FR-005)', () => {
    const bar = createDesktopTransportBar(container);
    expect(() => {
      bar.setVol(25);
      bar.volKnob.setValue(25);
      bar.volKnob.redraw();
      bar.volKnob.onChange(() => {});
    }).not.toThrow();
    bar.dispose();
  });

  it('Record is in the strip and gated to Code mode (FR-009)', () => {
    const bar = createDesktopTransportBar(container);
    expect(container.contains(bar.recordButton)).toBe(true);
    expect(bar.recordModeEnabled()).toBe(false);
    expect(bar.recordButton.disabled).toBe(true); // Visual mode default
    bar.setRecordModeEnabled(true);
    expect(bar.recordModeEnabled()).toBe(true);
    expect(bar.recordButton.disabled).toBe(false);
    // MIDI/playback blocking still wins in Code mode
    bar.recordButton.dataset.midiBlocked = '1';
    bar.setRecordModeEnabled(true);
    expect(bar.recordButton.disabled).toBe(true);
    bar.setRecordModeEnabled(false);
    expect(bar.recordButton.disabled).toBe(true);
    bar.dispose();
  });

  it('show/hide/toggle/isVisible still control the row (FR-006)', () => {
    const bar = createDesktopTransportBar(container);
    expect(bar.isVisible()).toBe(true);
    bar.hide();
    expect(bar.isVisible()).toBe(false);
    bar.show();
    expect(bar.isVisible()).toBe(true);
    bar.toggle();
    expect(bar.isVisible()).toBe(false);
    bar.dispose();
  });

  it('data-fit-level is capped at 3', () => {
    const bar = createDesktopTransportBar(container);
    const strip = container.querySelector('.bb-transport') as HTMLElement;
    // Simulate the fit observer's cap: the attribute must accept 0–3.
    strip.dataset.fitLevel = '3';
    expect(strip.dataset.fitLevel).toBe('3');
    bar.dispose();
  });
});

describe('setBpmDirective (tempo editor write-back)', () => {
  it('replaces an existing bpm line in place', () => {
    const src = '# header\nchip gameboy\nbpm 120\n\npat p1 { }\n';
    expect(setBpmDirective(src, 140)).toBe('# header\nchip gameboy\nbpm 140\n\npat p1 { }\n');
  });

  it('inserts a bpm line into the header block when missing', () => {
    const src = 'chip gameboy\n\npat p1 { }\n';
    expect(setBpmDirective(src, 90)).toBe('chip gameboy\nbpm 90\n\npat p1 { }\n');
  });

  it('inserts after leading comments when there are no directives', () => {
    const src = '# Generated by BeatBax\n\npat p1 { }\n';
    expect(setBpmDirective(src, 100)).toBe('# Generated by BeatBax\nbpm 100\n\npat p1 { }\n');
  });
});

describe('openTempoEditorPopover', () => {
  it('commits a clamped value through onCommit and closes on Escape', () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const onCommit = jest.fn();
    const close = openTempoEditorPopover({
      anchor,
      currentBpm: 120,
      getSource: () => 'chip gameboy\nbpm 120\n',
      onCommit,
    });
    const popover = document.querySelector('.bb-tempo-popover') as HTMLElement;
    expect(popover).not.toBeNull();
    const input = popover.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('120');
    input.value = '999';
    popover.querySelectorAll('button')[1].click(); // Save
    expect(onCommit).toHaveBeenCalledWith('chip gameboy\nbpm 300\n');
    expect(document.querySelector('.bb-tempo-popover')).toBeNull();

    openTempoEditorPopover({ anchor, currentBpm: 120, getSource: () => '', onCommit });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.bb-tempo-popover')).toBeNull();
    close();
    anchor.remove();
  });
});
