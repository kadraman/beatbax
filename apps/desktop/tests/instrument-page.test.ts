/// <reference path="./test-types.d.ts" />
/// <reference path="../src/renderer/src/env.d.ts" />

/**
 * Spec 128 T040/T052: page-presentation jsdom tests for the Visual Instrument
 * page after the 2027-01-01 maintainer redesign — no in-editor picker panel,
 * no chrome toolbar / identity row in Visual Mode (instrument management
 * lives in the Banks drawer, spec 131), Name/Type in the Properties identity
 * group. The modal presentation is the FR-006 regression case.
 */

import { act } from 'react';

import { parse } from '@beatbax/engine/parser';

import { EventBus } from '@beatbax/app-core/utils/event-bus';
import { instrumentSessionDraft, instrumentSessionLive, instrumentSessionSelected } from '@beatbax/app-core/stores/instrument-session.store';

import { createDesktopInstrumentEditor } from '../src/renderer/src/features/instrument-editor/DesktopInstrumentEditor';
import { createDesktopBankDrawer, type DesktopBankDrawerHandle } from '../src/renderer/src/features/bank-drawer/DesktopBankDrawer';
import { createDesktopTrackerPanel, type DesktopTrackerPanelHandle } from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no layout, so scrollTo is missing on elements.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => undefined;
}

// jsdom has no canvas 2d context; the tracker panel's knob bar only needs the
// method calls to exist (same stub as desktop-knob-bar.test.ts).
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
  'inst bass type=wave volume=50',
  'pat a = C4 inst lead E4',
  'channel 1 => inst lead seq a',
  '',
].join('\n');

describe('Instrument page presentation (spec 128)', () => {
  let bus: EventBus;
  let applied: string[];
  let editor: ReturnType<typeof createDesktopInstrumentEditor>;
  let pageHost: HTMLDivElement;

  const mountPage = async (resolvedAst?: unknown) => {
    localStorage.clear();
    instrumentSessionLive.set(false);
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
      bus.emit('parse:success', { ast: parse(SONG), resolvedAst, ephemeral: false });
    });
    pageHost = document.createElement('div');
    document.body.appendChild(pageHost);
    await act(async () => {
      editor.setPresentation('page');
      editor.place(pageHost);
      editor.show();
    });
    await act(async () => {
      editor.selectInstrument('lead');
    });
  };

  const selectInstrument = async (name: string) => {
    await act(async () => {
      editor.selectInstrument(name);
    });
  };

  beforeEach(async () => {
    await mountPage();
  });

  afterEach(async () => {
    if (editor) await act(async () => editor.dispose());
    document.body.replaceChildren();
  });

  it('shows no titles in Visual Mode (2027-01-01 maintainer review: both heads dropped)', () => {
    expect(pageHost.querySelector('.bb-inst-page__head')).toBeNull();
    expect(pageHost.querySelector('.bb-inst-editor-modal__header')).toBeNull();
    // The Properties identity group still carries Name and Type.
    const nameInput = pageHost.querySelector<HTMLInputElement>('.bb-inst-page__identity input');
    expect(nameInput?.value).toBe('lead');
    expect(pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type')?.value).toBe('pulse1');
  });

  it('hides the chrome toolbar and identity row in Visual Mode (2027-01-01 redesign)', () => {
    expect(pageHost.querySelector('.bb-inst-editor__chrome')).toBeNull();
    expect(pageHost.querySelector('.bb-inst-editor__toolbar')).toBeNull();
    expect(pageHost.querySelector('#bb-inst-picker')).toBeNull();
    expect(pageHost.querySelector('#bb-inst-type')).toBeNull();
    // No in-editor picker panel either — selection lives in the Banks drawer.
    expect(pageHost.querySelector('.bb-inst-page__picker')).toBeNull();
  });

  it('edits Type through the Properties identity group; Name is read-only', async () => {
    const nameInput = pageHost.querySelector<HTMLInputElement>('.bb-inst-page__identity input');
    expect(nameInput?.value).toBe('lead');
    expect(nameInput?.readOnly).toBe(true);

    const typeSelect = pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type');
    expect(typeSelect?.value).toBe('pulse1');
    // pulse1 has no wavetable yet.
    expect(pageHost.querySelector('.bb-inst-editor__wave-canvas')).toBeNull();

    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(typeSelect, 'wave');
      typeSelect?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect((instrumentSessionDraft.get() as { type?: string } | null)?.type).toBe('wave');
    // Wave fields swap in through the same draft path (US2.1): canvas, presets
    // and hex entry — no per-sample number grid (maintainer review round 3).
    expect(pageHost.querySelector('.bb-inst-editor__wave-canvas')).not.toBeNull();
    expect(pageHost.querySelector('.bb-inst-editor__wave-samples')).toBeNull();
    expect(pageHost.querySelector('#bb-inst-wave-hex')).not.toBeNull();
  });

  it('seeds the default wave table when switching type to wave (2027-01-01 maintainer decision)', async () => {
    const typeSelect = pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(typeSelect, 'wave');
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const draft = instrumentSessionDraft.get() as { type?: string; wave?: number[] };
    expect(draft.type).toBe('wave');
    // The GB wave blankContent table — the draft stays valid, so Live edit
    // keeps committing instead of blocking on the missing wave parameter.
    expect(draft.wave).toEqual(
      [0, 2, 5, 8, 11, 13, 14, 15, 15, 14, 13, 11, 8, 5, 2, 0, 0, 2, 5, 8, 11, 13, 14, 15, 15, 14, 13, 11, 8, 5, 2, 0],
    );
    expect(pageHost.querySelector('.bb-inst-editor__errors')).toBeNull();
  });

  it('keeps existing draft values when switching type (the seed only fills gaps)', async () => {
    const typeSelect = pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(typeSelect, 'pulse2');
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const draft = instrumentSessionDraft.get() as { type?: string; duty?: string; env?: string };
    expect(draft.type).toBe('pulse2');
    // pulse2 blank content is duty=50 env=15,flat — the draft's own
    // duty=50 env=12,down must win over the seed.
    expect(draft.duty).toBe('50');
    expect(draft.env).toBe('12,down');
  });

  it('live edit keeps committing through a type switch to wave (regression: stuck "Saving live")', async () => {
    await act(async () => { instrumentSessionLive.set(true); });
    const typeSelect = pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(typeSelect, 'wave');
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // The seeded wave table validates, so the live commit lands instead of
    // blocking with the footer stuck on "Saving live".
    expect(applied.length).toBe(1);
    expect(applied[0]).toContain('type=wave');
    expect(applied[0]).toContain('wave=');
    expect(pageHost.querySelector('.bb-inst-page__draft-state')?.textContent).toBe('No unsaved changes');
  });

  it('renders the FR-004 parameter vocabulary in page mode (T021)', () => {
    // Enums are named-choice selects in page mode (no radio choice row).
    expect(pageHost.querySelector('select#bb-inst-field-duty')).not.toBeNull();
    expect(pageHost.querySelector('.bb-inst-editor__choices')).toBeNull();
    // Label-above-control parameter blocks in a flex-wrap row.
    expect(pageHost.querySelector('.bb-inst-page__parameter')).not.toBeNull();
    // Wide integer ranges (gm 0–127) get a slider paired with an exact value.
    expect(pageHost.querySelector('.bb-inst-page__range input[type="range"]')).not.toBeNull();
    expect(pageHost.querySelector('.bb-inst-page__range input[type="number"]')).not.toBeNull();
  });

  it('keeps the commit footer docked with Live edit, draft state and Apply/Revert', async () => {
    const footer = pageHost.querySelector('.bb-inst-page__commit');
    expect(footer).not.toBeNull();
    expect(footer?.querySelector('.bb-inst-page__live input')).not.toBeNull();
    expect(footer?.querySelector('.bb-inst-page__draft-state')?.textContent).toBe('No unsaved changes');

    // Live off: a patch stays a draft until Apply.
    await act(async () => {
      bus.emit('instrument-editor:patch', { patch: { duty: '25' } });
    });
    expect(applied).toHaveLength(0);
    expect(footer?.querySelector('.bb-inst-page__draft-state')?.textContent).toBe(
      'Draft — not written to the song',
    );

    const applyBtn = footer?.querySelector<HTMLButtonElement>('.bb-settings-btn-primary');
    const revertBtn = footer?.querySelector<HTMLButtonElement>('.bb-settings-btn-secondary');
    expect(applyBtn?.disabled).toBe(false);
    expect(revertBtn?.disabled).toBe(false);

    await act(async () => {
      applyBtn?.click();
    });
    expect(applied).toHaveLength(1);
    expect(applied[0]).toContain('duty=25');

    await act(async () => {
      bus.emit('instrument-editor:patch', { patch: { duty: '75' } });
    });
    await act(async () => {
      revertBtn?.click();
    });
    expect(applied).toHaveLength(1); // Revert discards; nothing written.
    expect(footer?.querySelector('.bb-inst-page__draft-state')?.textContent).toBe('No unsaved changes');
  });

  it('shows imported instruments read-only with the Copy into song action', async () => {
    const parsed = parse(SONG) as unknown as Record<string, unknown>;
    const resolvedAst = {
      ...parsed,
      insts: {
        ...(parsed.insts as Record<string, unknown>),
        remote: { type: 'pulse2', duty: '25' },
      },
    };
    await act(async () => editor.dispose());
    document.body.replaceChildren();
    await mountPage(resolvedAst);
    await selectInstrument('remote');

    expect(instrumentSessionSelected.get()).toBe('remote');
    const banner = pageHost.querySelector('.bb-inst-editor__banner');
    expect(banner?.textContent).toContain('Imported instruments are read-only.');
    expect(banner?.textContent).toContain('Copy into song');
    // Write controls stay disabled for imported instruments.
    const typeSelect = pageHost.querySelector<HTMLSelectElement>('#bb-inst-page-type');
    expect(typeSelect?.disabled).toBe(true);
    const applyBtn = pageHost.querySelector<HTMLButtonElement>('.bb-inst-page__commit .bb-settings-btn-primary');
    expect(applyBtn?.disabled).toBe(true);
  });

  it('edits wave samples through the hex field on the same draft (no number grid)', async () => {
    await selectInstrument('bass'); // wave type — the waveform section applies
    // No per-sample number inputs (maintainer review round 3 dropped T023's grid).
    expect(pageHost.querySelector('.bb-inst-editor__wave-samples')).toBeNull();
    const hex = pageHost.querySelector<HTMLInputElement>('#bb-inst-wave-hex');
    expect(hex).not.toBeNull();

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(hex, 'F0000000000000000000000000000000');
      hex?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const wave = (instrumentSessionDraft.get() as { wave?: number[] } | null)?.wave;
    expect(wave).toHaveLength(32);
    expect(wave?.[0]).toBe(15);
  });

  it('leaves the modal presentation untouched (FR-006)', async () => {
    await act(async () => editor.dispose());
    document.body.replaceChildren();
    localStorage.clear();
    instrumentSessionLive.set(false);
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

    expect(document.querySelector('.bb-inst-page__picker')).toBeNull();
    expect(document.querySelector('.bb-inst-page__commit')).toBeNull();
    expect(document.querySelector('.bb-inst-page__identity')).toBeNull();
    expect(document.querySelector('.bb-inst-editor.bb-inst-page')).toBeNull();
    // The modal keeps its chrome toolbar, identity row, header and Live/Apply/Revert trio.
    expect(document.querySelector('.bb-inst-editor-modal__header')).not.toBeNull();
    expect(document.querySelector('.bb-inst-editor__chrome')).not.toBeNull()
    // FR-006/T021: the modal keeps its radio choice row and row-layout fields
    // (no page-mode parameter vocabulary).
    expect(document.querySelector('.bb-inst-editor__choices')).not.toBeNull();
    expect(document.querySelector('.bb-inst-page__parameter')).toBeNull();;
    expect(document.querySelector('#bb-inst-picker')).not.toBeNull();
    expect(document.querySelector('#bb-inst-type')).not.toBeNull();
    expect(document.querySelector('.bb-inst-editor__toolbar [aria-label="Live edit"]')).not.toBeNull();
  });
});

describe('instrument-editor:open event path (bank drawer selection)', () => {
  let bus: EventBus;
  let editor: ReturnType<typeof createDesktopInstrumentEditor>;
  let pageHost: HTMLDivElement;

  beforeEach(async () => {
    localStorage.clear();
    instrumentSessionLive.set(false);
    bus = new EventBus();
    await act(async () => {
      editor = createDesktopInstrumentEditor({
        eventBus: bus,
        getSource: () => SONG,
        applySource: () => {},
        revealInst: () => undefined,
        previewNote: () => undefined,
        stopPreview: () => undefined,
      });
      bus.emit('parse:success', { ast: parse(SONG), ephemeral: false });
    });
    pageHost = document.createElement('div');
    document.body.appendChild(pageHost);
    await act(async () => {
      editor.setPresentation('page');
      editor.place(pageHost);
      editor.show();
    });
    await act(async () => {
      editor.selectInstrument('lead');
    });
  });

  afterEach(async () => {
    if (editor) await act(async () => editor.dispose());
    document.body.replaceChildren();
  });

  it('selects the named instrument when instrument-editor:open is emitted (workspace bank wiring)', async () => {
    expect(instrumentSessionSelected.get()).toBe('lead');
    await act(async () => {
      bus.emit('instrument-editor:open', { name: 'bass' });
    });
    expect(instrumentSessionSelected.get()).toBe('bass');
    expect(pageHost.querySelector<HTMLInputElement>('.bb-inst-page__identity input')?.value).toBe('bass');
  });
});

describe('full chain: drawer row click → workspace listener → editor selection', () => {
  let bus: EventBus;
  let editor: ReturnType<typeof createDesktopInstrumentEditor>;
  let drawer: DesktopBankDrawerHandle;
  let tracker: DesktopTrackerPanelHandle;
  let pageHost: HTMLDivElement;
  let drawerHost: HTMLDivElement;
  let trackerHost: HTMLDivElement;

  beforeEach(async () => {
    localStorage.clear();
    instrumentSessionLive.set(false);
    bus = new EventBus();
    await act(async () => {
      editor = createDesktopInstrumentEditor({
        eventBus: bus,
        getSource: () => SONG,
        applySource: () => {},
        revealInst: () => undefined,
        previewNote: () => undefined,
        stopPreview: () => undefined,
      });
      bus.emit('parse:success', { ast: parse(SONG), ephemeral: false });
    });
    pageHost = document.createElement('div');
    document.body.appendChild(pageHost);
    await act(async () => {
      editor.setPresentation('page');
      editor.place(pageHost);
      editor.show();
      editor.selectInstrument('lead');
    });
    // Workspace listener (desktop-workspace.ts, registered after the editor):
    // Visual mode routes instrument-editor:open through requestVisualPage →
    // applyVisualPage → presentInstrument('page') + show().
    bus.on('instrument-editor:open', () => {
      editor.setPresentation('page');
      editor.place(pageHost);
      editor.show();
    });
    drawerHost = document.createElement('div');
    document.body.appendChild(drawerHost);
    await act(async () => {
      drawer = createDesktopBankDrawer(drawerHost, {
        initialPage: 'instrument',
        getSource: () => SONG,
        getAst: () => parse(SONG),
        onApplySource: () => {},
        onOpenPattern: () => {},
        onPreviewPattern: () => {},
        onOpenInstrument: (name) => {
          bus.emit('instrument-editor:open', { name });
        },
      });
      drawer.update(SONG, parse(SONG));
      drawer.open();
    });
    // The step-editor knob bar stays mounted (inside the hidden tracker
    // panel) while the Instrument page is shown — spec 118's session-follow
    // effect lived here and reverted drawer picks (maintainer report
    // 2027-01-01: "briefly flashes but returns to the original instrument").
    trackerHost = document.createElement('div');
    document.body.appendChild(trackerHost);
    await act(async () => {
      tracker = createDesktopTrackerPanel(trackerHost, {
        applySource: () => {},
        eventBus: bus,
      });
      tracker.setParseState(SONG, parse(SONG));
      tracker.show();
    });
  });

  afterEach(async () => {
    if (tracker) await act(async () => tracker.dispose());
    if (drawer) await act(async () => drawer.dispose());
    if (editor) await act(async () => editor.dispose());
    document.body.replaceChildren();
  });

  it('clicking a drawer instrument row changes the editor selection', async () => {
    expect(instrumentSessionSelected.get()).toBe('lead');
    const item = [...drawerHost.querySelectorAll<HTMLElement>('.bb-bank-drawer__item')].find(
      (el) => el.querySelector('.bb-bank-drawer__item-name')?.textContent === 'bass',
    );
    expect(item).toBeDefined();
    await act(async () => {
      item!.querySelector<HTMLElement>('.bb-bank-drawer__item-row')!.click();
    });
    expect(instrumentSessionSelected.get()).toBe('bass');
    expect(pageHost.querySelector<HTMLInputElement>('.bb-inst-page__identity input')?.value).toBe('bass');
  });

  it('keeps the drawer pick when the knob bar session-follow effect re-runs', async () => {
    // The knob bar's step instrument is lead (selectedStep 0); a drawer pick
    // of bass must not be reverted by the hidden knob bar re-running its
    // effect on the session change.
    await act(async () => {
      bus.emit('instrument-editor:open', { name: 'bass' });
    });
    expect(instrumentSessionSelected.get()).toBe('bass');
    // Flushing further renders/effects must not revert the selection.
    await act(async () => {});
    expect(instrumentSessionSelected.get()).toBe('bass');
  });
});

describe('page-mode macros and subpatterns (T040 remainder)', () => {
  const MACRO_SONG = [
    'chip gameboy',
    'inst lead type=pulse1 duty=50 env=12,down vol_env=[15,12,8,4]',
    'inst bass type=wave volume=50',
    'subpat body =',
    '  .',
    '  +0 vol:15',
    '  -2 vol:12 jump:5',
    '  -4 vol:8',
    '  halt',
    'pat a = C4 inst lead E4',
    'channel 1 => inst lead seq a',
    '',
  ].join('\n');

  let bus: EventBus;
  let editor: ReturnType<typeof createDesktopInstrumentEditor>;
  let pageHost: HTMLDivElement;

  const navButton = (label: string): HTMLButtonElement => {
    const btn = [...pageHost.querySelectorAll<HTMLButtonElement>('.bb-inst-editor__nav button')]
      .find((b) => b.textContent === label);
    if (!btn) throw new Error(`nav button ${label} not found`);
    return btn;
  };

  const draftMacroValues = (name: string): number[] => {
    const text = String((instrumentSessionDraft.get() as Record<string, unknown> | null)?.[name] ?? '');
    const inner = text.replace(/^\[/, '').replace(/\].*$/, '').split('|')[0];
    return inner.split(',').map((v) => Number(v.trim()));
  };

  beforeEach(async () => {
    localStorage.clear();
    instrumentSessionLive.set(false);
    bus = new EventBus();
    await act(async () => {
      editor = createDesktopInstrumentEditor({
        eventBus: bus,
        getSource: () => MACRO_SONG,
        applySource: () => {},
        revealInst: () => undefined,
        revealSubpat: () => undefined,
        previewNote: () => undefined,
        stopPreview: () => undefined,
      });
      bus.emit('parse:success', { ast: parse(MACRO_SONG), ephemeral: false });
    });
    pageHost = document.createElement('div');
    document.body.appendChild(pageHost);
    await act(async () => {
      editor.setPresentation('page');
      editor.place(pageHost);
      editor.show();
      editor.selectInstrument('lead');
    });
  });

  afterEach(async () => {
    if (editor) await act(async () => editor.dispose());
    document.body.replaceChildren();
  });

  it('edits a macro value through the Len field on the shared draft', async () => {
    await act(async () => { navButton('Macros').click(); });
    const block = pageHost.querySelector('section[aria-label="Volume"]');
    expect(block).not.toBeNull();
    const len = pageHost.querySelector<HTMLInputElement>('#bb-macro-len-vol_env');
    expect(len).not.toBeNull();
    expect(len?.value).toBe('4');
    expect(len?.disabled).toBe(false);

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(len, '6');
      len?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const values = draftMacroValues('vol_env');
    expect(values).toHaveLength(6);
    expect(values.slice(0, 4)).toEqual([15, 12, 8, 4]);
  });

  it('attaches a subpattern, locks software macros, and detaches again', async () => {
    await act(async () => { navButton('Subpattern').click(); });
    expect(pageHost.textContent).toContain('No subpattern attached');

    const attach = pageHost.querySelector<HTMLSelectElement>('select[aria-label="Attach subpattern"]');
    expect(attach).not.toBeNull();
    expect(attach?.disabled).toBe(false);
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(attach, 'body');
      attach?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const draft = instrumentSessionDraft.get() as Record<string, unknown> | null;
    expect(draft?.subpat).toBe('body');
    expect(Array.isArray(draft?.subpatRows) && (draft.subpatRows as unknown[]).length).toBeGreaterThan(0);

    // Attached subpat locks software macros.
    await act(async () => { navButton('Macros').click(); });
    expect(pageHost.textContent).toContain('Software macros are locked while subpat is set.');
    expect(pageHost.querySelector<HTMLInputElement>('#bb-macro-len-vol_env')?.disabled).toBe(true);

    // Detach unlocks them again.
    await act(async () => { navButton('Subpattern').click(); });
    const detach = [...pageHost.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent === 'Detach');
    expect(detach).toBeDefined();
    await act(async () => { detach!.click(); });
    expect((instrumentSessionDraft.get() as Record<string, unknown> | null)?.subpat).toBeUndefined();

    await act(async () => { navButton('Macros').click(); });
    expect(pageHost.querySelector<HTMLInputElement>('#bb-macro-len-vol_env')?.disabled).toBe(false);
  });
});
