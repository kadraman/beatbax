/// <reference path="./test-types.d.ts" />
/// <reference path="../src/renderer/src/env.d.ts" />

/**
 * T043a: the instrument session (selection / draft / baseline / Live) is one
 * shared store synced by the single DesktopInstrumentEditor instance, and
 * `instrument-editor:patch` events (knob bar) flow through the normal
 * draft → Live/Apply write path (spec 099).
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';

import { EventBus } from '@beatbax/app-core/utils/event-bus';
import {
  instrumentSessionBaseline,
  instrumentSessionDraft,
  instrumentSessionLive,
  instrumentSessionSelected,
} from '@beatbax/app-core/stores/instrument-session.store';

import { createDesktopInstrumentEditor } from '../src/renderer/src/features/instrument-editor/DesktopInstrumentEditor';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no layout, so scrollTo is missing on elements.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => undefined;
}

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat a = C4',
  'channel 1 => inst lead seq a',
  '',
].join('\n');

describe('shared instrument session (T043a)', () => {
  let bus: EventBus;
  let applied: string[];
  let editor: ReturnType<typeof createDesktopInstrumentEditor>;

  beforeEach(async () => {
    localStorage.clear();
    instrumentSessionLive.set(true);
    bus = new EventBus();
    applied = [];
    await act(async () => {
      editor = createDesktopInstrumentEditor({
        eventBus: bus,
        getSource: () => SONG,
        applySource: (next) => { applied.push(next); },
        revealInst: () => undefined,
        previewNote: () => undefined,
        stopPreview: () => undefined,
      });
      bus.emit('parse:success', { ast: parse(SONG), ephemeral: false });
    });
    await act(async () => {
      bus.emit('instrument-editor:open', { name: 'lead' });
    });
  });

  afterEach(async () => {
    await act(async () => editor.dispose());
    document.body.replaceChildren();
  });

  it('publishes selection, draft and baseline to the shared store', () => {
    expect(instrumentSessionSelected.get()).toBe('lead');
    expect(instrumentSessionDraft.get()?.duty).toBe('50');
    expect(instrumentSessionBaseline.get()?.duty).toBe('50');
    expect(instrumentSessionLive.get()).toBe(true);
  });

  it('applies a knob patch through the Live write path (one commit)', async () => {
    await act(async () => {
      bus.emit('instrument-editor:patch', { patch: { duty: '25' } });
    });
    expect(instrumentSessionDraft.get()?.duty).toBe('25');
    expect(applied).toHaveLength(1);
    expect(applied[0]).toContain('duty=25');
    expect(instrumentSessionBaseline.get()?.duty).toBe('25');
  });

  it('with Live off a knob patch stays a draft until Apply', async () => {
    await act(async () => {
      instrumentSessionLive.set(false);
    });
    // Flip via the editor's own toggle path so the commit-on-enable rule runs.
    await act(async () => {
      bus.emit('instrument-editor:patch', { patch: { duty: '75' } });
    });
    expect(instrumentSessionDraft.get()?.duty).toBe('75');
    expect(applied).toHaveLength(0); // Live off: draft only
  });
});
