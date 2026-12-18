import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  settingTrackerKnobLayout,
  settingTrackerStepRows,
} from '@beatbax/app-core/stores/settings.store';
import {
  createDesktopTrackerPanel,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopTrackerPanel', () => {
  let container: HTMLDivElement;
  let panel: DesktopTrackerPanelHandle;
  let applySource: jest.Mock;
  let onVisibilityChange: jest.Mock;
  let onPlayPattern: jest.Mock;
  let onStopPattern: jest.Mock;
  let onAuditionCell: jest.Mock;

  beforeEach(async () => {
    localStorage.removeItem('beatbax.tracker.auditionOnClick');
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    onVisibilityChange = jest.fn();
    onPlayPattern = jest.fn();
    onStopPattern = jest.fn();
    onAuditionCell = jest.fn();
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onPlayPattern,
        onStopPattern,
        onAuditionCell,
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

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll('button')).find((el) => el.textContent === label);
  }

  function byLabel(label: string): HTMLButtonElement | null {
    // Dialogs render through a portal on document.body, so query document-wide.
    return document.querySelector(`button[aria-label="${label}"]`);
  }

  function cell(stepNumber: string): HTMLButtonElement | undefined {
    // Spec 121: step numbers live on the ruler, cells carry data-step (1-based).
    return container.querySelector(`[data-step="${parseInt(stepNumber, 10)}"]`) as HTMLButtonElement | null ?? undefined;
  }

  async function setField(label: string, value: string): Promise<void> {
    const input = document.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function chooseEffect(id: string): Promise<void> {
    const select = document.querySelector('select[aria-label="Effect type"]') as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(select, id);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('exposes setAllChannels on the handle for Visual Mode', async () => {
    const source = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat lead_pat = C5 D5 E5 F5',
      'pat bass_pat = C3 D3',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat',
      '',
    ].join('\n');
    const ast = parse(source);
    await act(async () => {
      panel.setParseState(source, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: null, startStep: 0, endStep: 4 });
      panel.show();
    });
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
    await act(async () => panel.setAllChannels(true));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
    await act(async () => panel.setAllChannels(false));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
  });

  it('aligns the slice, switches channel at the local step, and falls back for an unused pattern', async () => {
    const source = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat lead_pat = C5 D5 E5 F5 G5 A5 B5 C6',
      'pat bass_pat = C3 D3',
      'pat reverse_pat = E3 F3',
      'pat spare = .',
      'seq bass_seq = bass_pat:oct(-1) reverse_pat:rev',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_seq',
      '',
    ].join('\n');
    const ast = parse(source);
    await act(async () => {
      panel.setParseState(source, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: null, startStep: 0, endStep: 8 });
      panel.show();
    });
    await act(async () => button('Together')!.click());
    const matrix = container.querySelector('[aria-label="All Channels step matrix"]')!;
    expect(matrix.querySelectorAll('.bb-tracker-slice__step')).toHaveLength(8);
    expect(matrix.textContent).toContain(':oct(-1):rev');
    expect(byLabel('Channel 2, song step 3: reverse_pat, pattern step 1, read-only')?.disabled).toBe(true);
    expect(matrix.querySelector('[aria-label="Channel 2 ends here"]')).not.toBeNull();
    await act(async () => panel.setSongStep(1));
    expect(matrix.querySelectorAll('[data-playhead="true"]')).toHaveLength(2);
    await act(async () => byLabel('Channel 2, song step 2: bass_pat, pattern step 2')!.click());
    expect(panel.getSelectedPattern()).toBe('bass_pat');
    expect(container.querySelectorAll('.bb-tracker-slice__step')).toHaveLength(8);
    await act(async () => button('G')!.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat bass_pat = C3 G4');
    await act(async () => panel.selectPattern('spare'));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
    expect(container.querySelector('[data-testid="tracker-pattern-context"]')?.textContent).toContain('Unused');
  });

  it('asks before unrolling a ghost repeat and clones just the chosen pass', async () => {
    const source = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat lead_pat = C5 D5 E5 F5',
      'pat bass_pat = C3 D3',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat*2',
      '',
    ].join('\n');
    const ast = parse(source);
    await act(async () => {
      panel.setParseState(source, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: null, startStep: 0, endStep: 4 });
      panel.show();
    });
    await act(async () => button('Together')!.click());
    await act(async () => panel.setSongStep(0));
    // Primary pass (step 1) and linked ghost pass (step 3) share local pattern step 1.
    expect(byLabel('Channel 2, song step 1: bass_pat, pattern step 1')?.getAttribute('data-playhead')).toBe('true');
    expect(byLabel('Channel 2, song step 3: bass_pat, pattern step 1, repeat')?.getAttribute('data-playhead')).toBe('true');
    await act(async () => byLabel('Channel 2, song step 3: bass_pat, pattern step 1, repeat')!.click());
    expect(button('Edit primary step')).toBeDefined();
    expect(applySource).not.toHaveBeenCalled();
    await act(async () => button('Clone / Unroll')!.click());
    expect(applySource).not.toHaveBeenCalled();
    await act(async () => button('Expand')!.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('pat bass2_pat = C3 D3');
    expect(applySource.mock.calls[0][0]).toContain('channel 2 => inst bass seq bass_pat bass2_pat');
  });

  it('renders nothing until shown and reports visibility changes', async () => {
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).toBeNull();
    await open('pat melody = C4 D4 E4 .\n');
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).not.toBeNull();
    expect(onVisibilityChange).toHaveBeenCalledWith(true);

    // No Close control any more (the tracker is always shown in Visual mode);
    // visibility is driven through the handle.
    expect(byLabel('Close Pattern Tracker')).toBeNull();
    await act(async () => panel.hide());
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).toBeNull();
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
  });

  it('shows pattern steps from the parse AST', async () => {
    await open('pat melody = C4 D4 E4 .\n');
    expect(cell('01')?.textContent).toContain('C4');
    expect(cell('02')?.textContent).toContain('D4');
    expect(cell('04')?.textContent).toContain('·'); // rest glyph (spec 121)
  });

  it('spec 121 T013: cells use the bb-stepcell class vocabulary, numbers on the ruler', async () => {
    await open('pat melody = C4 _ . E4\n');
    const faces = container.querySelectorAll('.bb-stepcell:not(.bb-stepcell--append) .bb-stepcell__face');
    expect(faces).toHaveLength(4);
    // One kind class per state (note / sustain / rest).
    expect(container.querySelectorAll('.bb-stepcell--note')).toHaveLength(2);
    expect(container.querySelectorAll('.bb-stepcell--sustain')).toHaveLength(1);
    expect(container.querySelectorAll('.bb-stepcell--rest')).toHaveLength(1);
    // Beat emphasis on every 4th cell from the row start.
    expect(container.querySelectorAll('.bb-stepcell--beat')).toHaveLength(1);
    // Token-only cell content; the step number moved to the ruler (FR-002).
    expect(faces[0].textContent).toBe('C4');
    expect(faces[2].textContent).toBe('·');
    const ruler = Array.from(container.querySelectorAll('.bb-stepruler span')).map((s) => s.textContent);
    expect(ruler).toEqual(['1', '2', '3', '4']);
  });

  it('spec 121 T013: selection and playhead land as cell classes', async () => {
    await open('pat melody = C4 D4 E4 .\n');
    await act(async () => cell('03')?.click());
    await act(async () => {
      panel.setPlayhead({ patternName: 'melody', stepIndex: 1, active: true, mode: 'once' });
    });
    const selected = container.querySelector('.bb-stepcell--selected');
    expect(selected?.querySelector('.bb-stepcell__face')?.getAttribute('data-step')).toBe('3');
    const playing = container.querySelector('[data-playhead="true"]');
    expect(playing?.closest('.bb-stepcell')?.className).toContain('bb-stepcell--playing');
    expect(playing?.textContent).toContain('D4');
  });

  it('spec 121 T013: all-rest pattern keeps the silence hatch (118 T050)', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'pat resty = . . . .',
      'channel 1 => inst lead seq resty',
      '',
    ].join('\n'));
    expect(container.querySelector('.bb-tracker-panel__steps--silence')).not.toBeNull();
    expect(container.querySelectorAll('.bb-stepcell--rest')).toHaveLength(4);
  });

  it('spec 121 T012/T022: FX chip on the cell and full bodies in the FX lane', async () => {
    await open('pat melody = C4<vib:4,6><trem:5,6>:4 D4\n');
    const fxChip = container.querySelector('button.bb-stepcell__fx[aria-label="Effects on step 1"]');
    expect(fxChip?.textContent).toBe('FX');
    expect(fxChip?.getAttribute('title')).toContain('vib:4,6');
    expect(fxChip?.getAttribute('title')).toContain('trem:5,6');
    // One lane chip per effect — every effect on the step stays visible.
    const laneChips = Array.from(container.querySelectorAll('.bb-fxlane .bb-fxchip'));
    expect(laneChips.map((c) => c.textContent)).toEqual(['vib:4,6', 'trem:5,6']);
    // The :4 span holds both effects — each sustain step shows one top-slotted tie
    // line per held effect (3 steps × 2 effects), not repeated chips.
    const fxLines = Array.from(container.querySelectorAll('.bb-fxlane .bb-fxline'));
    expect(fxLines).toHaveLength(6);
    expect(fxLines[0]?.getAttribute('aria-label')).toBe('Effect vib:4,6 held from step 1');
    // The plain D4 step stays an empty '+' cell.
    expect(container.querySelectorAll('.bb-fxlane .bb-laneadd')).toHaveLength(1);
    // The lane repeats the bodies read-only but clicking still opens the dialog.
    await act(async () => (laneChips[1] as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('spec 121: INST lane shows the covering instrument per step, temp-inst duration on the head', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat p = C4 D4 E4 inst(bass,2) F4 G4 . .',
      'channel 1 => inst lead seq p',
      '',
    ].join('\n'));
    const head = container.querySelector('.bb-instlane .bb-instchip');
    const cont = container.querySelector('.bb-instlane .bb-instchip--cont');
    // Head step shows name + duration; the held step shows a tie line, not the name again.
    expect(head?.textContent).toBe('bass×2');
    expect(head?.getAttribute('aria-label')).toBe('Instrument bass on step 4');
    expect(cont).not.toBeNull();
    expect(cont?.textContent).toBe('');
    // Empty lane cells show the '+' create affordance (8 steps, 3 covered: marker + 2 notes).
    expect(container.querySelectorAll('.bb-instlane .bb-laneadd')).toHaveLength(5);
    // The INS corner tag appears only on the head step, not on held cells.
    const instTags = container.querySelectorAll('.bb-stepcell__inst');
    expect(instTags).toHaveLength(1);
    expect(instTags[0].getAttribute('aria-label')).toBe('Instrument on step 4');
    // Clicking the tie line opens the instrument dialog at the marker head.
    await act(async () => (cont as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('spec 121: clicking an FX lane chip opens the dialog focused on that effect', async () => {
    await open('pat melody = C4<vib:4,6><trem:5,6>:4 D4\n');
    const chips = Array.from(container.querySelectorAll('.bb-fxlane .bb-fxchip')) as HTMLElement[];
    expect(chips.map((c) => c.textContent)).toEqual(['vib:4,6', 'trem:5,6']);
    await act(async () => chips[1].click()); // trem:5,6
    const tags = Array.from(document.querySelectorAll('.bb-tracker-dialog__tag'));
    const activeIndex = tags.findIndex((t) => t.classList.contains('bb-tracker-dialog__tag--active'));
    expect(activeIndex).toBe(1);
  });

  it('spec 121: clicking an empty FX/INST lane cell opens the dialog to create one', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'pat p = C4 . D4 .',
      'channel 1 => inst lead seq p',
      '',
    ].join('\n'));
    // Empty FX cell on a note step (step 3) opens the Effects dialog.
    const fxCells = container.querySelectorAll('.bb-fxlane .bb-stepcell');
    await act(async () => (fxCells[2] as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => (document.querySelector('[aria-label="Close"]') as HTMLElement | null)?.click()
      ?? document.querySelectorAll('.bb-tracker-dialog__btn')[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    // Empty FX cell on a rest step (step 2) only selects — effects need a note/hit.
    await act(async () => (fxCells[1] as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    // Empty INST cell opens the Instrument dialog.
    const instCells = container.querySelectorAll('.bb-instlane .bb-stepcell');
    await act(async () => (instCells[0] as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('spec 121: append cell stays in the cells row and all rows share the label column', async () => {
    await open('pat melody = C4 D4 E4 .\n');
    const page = container.querySelector('[data-step-page="0"]')!;
    // 4 cells + append '+' all inside one cells grid row (no wrap to a second row).
    const cellsRow = page.querySelector('.bb-steprow__cells')!;
    expect(cellsRow.querySelectorAll(':scope > .bb-stepcell')).toHaveLength(5);
    expect(cellsRow.querySelector('.bb-stepcell--append')).not.toBeNull();
    // Ruler, cells, FX and INST rows share the same fixed label column template.
    const templates = Array.from(page.querySelectorAll('.bb-steprow')).map((row) =>
      (row as HTMLElement).style.gridTemplateColumns || getComputedStyle(row as HTMLElement).gridTemplateColumns);
    expect(new Set(templates).size).toBe(1);
  });

  it('spec 121 T020/T024: header title line with channel chip, summary and segmented scope', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'pat lead_pat = C4 D4 E4 F4',
      'seq main = lead_pat lead_pat',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n'));
    const title = container.querySelector('.bb-tracker-panel__title');
    expect(title?.querySelector('.bb-chnum')?.textContent).toBe('1');
    const summary = container.querySelector('[data-testid="tracker-pattern-summary"]');
    expect(summary?.textContent).toContain('4 steps');
    // Placement / linked counts live once, in the header tags — not repeated in the title line.
    expect(summary?.textContent).not.toContain('linked');
    expect(container.querySelector('[data-testid="tracker-pattern-context"]')?.textContent).toContain('Used ×2');
    expect(container.querySelector('.bb-tracker-panel__chip--link')?.textContent).toContain('inst lead');
    const seg = container.querySelector('.bb-tracker-panel__seg[aria-label="Edit scope"]');
    expect(seg).not.toBeNull();
    const alone = Array.from(seg!.querySelectorAll('button')).find((b) => b.textContent === 'Alone');
    const together = Array.from(seg!.querySelectorAll('button')).find((b) => b.textContent === 'Together');
    expect(alone?.getAttribute('aria-pressed')).toBe('true');
    expect(together?.getAttribute('aria-pressed')).toBe('false');
  });

  it('spec 121 T021: step row label is the channel chip; name/state live in the header + tooltip', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'pat lead_pat = C4 D4',
      'channel 1 => inst lead seq lead_pat',
      '',
    ].join('\n'));
    const label = container.querySelector('.bb-steprow:not(.bb-steprow--ruler):not(.bb-fxlane) .bb-steprow__label');
    expect(label?.querySelector('.bb-chnum')?.textContent).toBe('1');
    // No repeated pattern name / 'editable' text in the row — header shows the name.
    expect(label?.querySelector('.bb-steprow__name')).toBeNull();
    expect(label?.getAttribute('title')).toContain('lead_pat');
    expect(label?.getAttribute('title')).toContain('editable');
  });

  it('spec 121 T023: resize handle stays a keyboard-operable separator', async () => {
    await open('pat melody = C4\n');
    const handle = container.querySelector('.bb-tracker-panel__resize');
    expect(handle?.getAttribute('role')).toBe('separator');
    expect(handle?.getAttribute('aria-label')).toBe('Resize step editor height');
    expect(handle?.getAttribute('tabindex')).toBe('0');
  });

  it('writes a flat edit straight through applySource without a flatten prompt', async () => {
    const source = 'pat melody = C4 D4 E4 .\n';
    await open(source);

    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());

    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C4 G4 E4 .');
  });

  it('disables tracker writeback while the current source fails to parse', async () => {
    await open('pat melody = C4 D4 E4 .\n');
    await act(async () => {
      panel.setParseState('pat melody = C4 ???\n', null);
    });
    // Last-valid cells may still be visible, but palette writeback must not fire.
    expect(button('G')).toBeUndefined();
    await act(async () => cell('02')?.click());
    expect(applySource).not.toHaveBeenCalled();

    await act(async () => {
      panel.setParseState('pat melody = C4 D4 E4 .\n', parse('pat melody = C4 D4 E4 .\n'));
    });
    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C4 G4 E4 .');
  });

  it('expands a compact pattern on first edit without a confirm dialog', async () => {
    await open('pat hook = (C4 E4)*2\n');
    expect(container.textContent).toContain('Repeats — first edit writes every step');

    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());

    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C4 G4 C4 E4');
  });

  it('keeps patterns with declaration modifiers read-only', async () => {
    await open('pat bass:oct(-1) = C3 E3 G3 .\n');
    expect(container.textContent).toContain('Read-only');
    expect(button('G')).toBeUndefined();
    expect(applySource).not.toHaveBeenCalled();
  });

  it('selectPattern switches the edited pattern', async () => {
    await open('pat a = C4 D4\npat b = E4 F4\n');
    await act(async () => panel.selectPattern('b'));
    expect(cell('01')?.textContent).toContain('E4');
  });

  it('FR-009: all-rest pattern shows a silence chip with its length; sustain-only does not', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'pat resty = . . . .',
      'pat holdy = C4 _ _ _',
      'seq main = resty holdy',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n'));

    await act(async () => panel.selectPattern('resty'));
    const chip = container.querySelector('[data-testid="tracker-silence-chip"]');
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toContain('Silence · 4 steps');
    expect(container.querySelector('.bb-tracker-panel')?.getAttribute('data-silence')).toBe('true');

    await act(async () => panel.selectPattern('holdy'));
    expect(container.querySelector('[data-testid="tracker-silence-chip"]')).toBeNull();
    expect(container.querySelector('.bb-tracker-panel')?.getAttribute('data-silence')).toBeNull();
  });

  it('plays and loops only the open pattern', async () => {
    await open('pat melody = C4 D4 E4 .\n');

    await act(async () => byLabel('Play pattern')?.click());
    expect(onPlayPattern).toHaveBeenCalledWith('melody', 'once');

    await act(async () => byLabel('Loop pattern')?.click());
    expect(onPlayPattern).toHaveBeenCalledWith('melody', 'loop');
  });

  it('highlights the sounding step, including a rest, and Stop clears the request', async () => {
    await open('pat melody = C4 D4 E4 .\n');

    await act(async () => {
      panel.setPlayhead({ patternName: 'melody', stepIndex: 3, active: true, mode: 'once' });
      panel.setPatternPreview({ patternName: 'melody', mode: 'once' });
    });
    expect(container.querySelector('[data-playhead="true"]')?.textContent).toContain('·');
    expect(byLabel('Stop pattern')).not.toBeNull();

    await act(async () => byLabel('Stop pattern')?.click());
    expect(onStopPattern).toHaveBeenCalledTimes(1);

    await act(async () => {
      panel.setPlayhead({ patternName: 'other', stepIndex: 0, active: true, mode: 'loop' });
      panel.setPatternPreview({ patternName: 'other', mode: 'loop' });
    });
    expect(container.querySelector('[data-playhead="true"]')).toBeNull();
    // Preview state is what drives the buttons: another pattern's loop does
    // not arm this pattern's Stop.
    expect(byLabel('Play pattern')).not.toBeNull();
    expect(byLabel('Stop pattern loop')).toBeNull();

    await act(async () => {
      panel.setPatternPreview({ patternName: 'melody', mode: 'loop' });
    });
    expect(byLabel('Stop pattern loop')).not.toBeNull();
    expect(byLabel('Stop pattern')).toBeNull();
  });

  it('highlights the sounding step during song playback without arming Play', async () => {
    await open('pat melody = C4 D4 E4 .\n');

    await act(async () => {
      panel.setPlayhead({ patternName: 'melody', stepIndex: 1, active: true, mode: 'song' });
    });
    expect(container.querySelector('[data-playhead="true"]')?.textContent).toContain('D4');
    expect(byLabel('Play pattern')).not.toBeNull();
    expect(byLabel('Loop pattern')).not.toBeNull();
    expect(panel.getSelectedPattern()).toBe('melody');
  });

  it('auditions a clicked note and stays silent on a rest', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat melody = C4 D4 .',
    ].join('\n'));

    const hear = container.querySelector('input[aria-label="Hear cell on click"]') as HTMLInputElement;
    expect(hear.checked).toBe(true);

    await act(async () => cell('01')?.click());
    expect(onAuditionCell).toHaveBeenCalledWith({ mode: 'note', instrument: 'lead', note: 'C4' });
    expect(applySource).not.toHaveBeenCalled();

    onAuditionCell.mockClear();
    await act(async () => cell('03')?.click());
    expect(onAuditionCell).not.toHaveBeenCalled();
  });

  it('enters sharps and octaves from the keyboard and auditions the written pitch', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat melody = C4 D4 E4 .',
      '',
    ].join('\n'));

    const panelEl = container.querySelector('[data-testid="desktop-tracker-panel"]') as HTMLDivElement;
    panelEl.focus();

    await act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    expect((container.querySelector('select[aria-label="Tracker octave"]') as HTMLSelectElement).value).toBe('5');

    await act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'C', shiftKey: true, bubbles: true }));
    });
    const afterSharp = applySource.mock.calls[0][0] as string;
    expect(afterSharp).toContain('C#5 D4 E4 .');
    expect(onAuditionCell).toHaveBeenCalledWith({ mode: 'note', instrument: 'lead', note: 'C#5' });
    await act(async () => {
      panel.setParseState(afterSharp, parse(afterSharp));
    });

    onAuditionCell.mockClear();
    await act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true }));
    });
    const afterDigit = applySource.mock.calls[1][0] as string;
    expect(afterDigit).toContain('C#3 D4 E4 .');
    expect(onAuditionCell).toHaveBeenCalledWith({ mode: 'note', instrument: 'lead', note: 'C#3' });
    expect((container.querySelector('select[aria-label="Tracker octave"]') as HTMLSelectElement).value).toBe('3');
    await act(async () => {
      panel.setParseState(afterDigit, parse(afterDigit));
    });

    onAuditionCell.mockClear();
    await act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await act(async () => {
      panelEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', bubbles: true }));
    });
    expect(applySource.mock.lastCall?.[0]).toContain('C#3 F3 E4 .');
    expect(onAuditionCell).toHaveBeenCalledWith({ mode: 'note', instrument: 'lead', note: 'F3' });
  });

  it('remembers when Hear on click is turned off', async () => {
    await open('chip gameboy\ninst lead type=pulse1 duty=50 env=12,down\npat melody = C4 D4 .\n');
    const hear = container.querySelector('input[aria-label="Hear cell on click"]') as HTMLInputElement;

    await act(async () => {
      hear.click();
    });
    expect(hear.checked).toBe(false);
    expect(localStorage.getItem('beatbax.tracker.auditionOnClick')).toBe('0');

    await act(async () => cell('01')?.click());
    expect(onAuditionCell).not.toHaveBeenCalled();

    await act(async () => panel.dispose());
    container.replaceChildren();
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onPlayPattern,
        onStopPattern,
        onAuditionCell,
      });
    });
    await open('chip gameboy\ninst lead type=pulse1 duty=50 env=12,down\npat melody = C4 D4 .\n');
    const again = container.querySelector('input[aria-label="Hear cell on click"]') as HTMLInputElement;
    expect(again.checked).toBe(false);
  });

  it('writes an effect from the dialog, and keeps the effect text off the cell', async () => {
    await open('pat melody = C4:4 D4\n');
    await act(async () => button('Effects')?.click());
    await chooseEffect('vib');
    await act(async () => button('Apply')?.click());
    expect(document.body.textContent).toContain('Vibrato needs Depth and Rate.');
    expect(applySource).not.toHaveBeenCalled();
    const dialog = document.querySelector('[aria-label="Effects on step 1"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(container.contains(dialog)).toBe(false);
    await setField('Depth', '4');
    await setField('Rate', '6');
    await act(async () => button('Apply')?.click());

    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C4<vib:4,6>:4 D4');

    await open('pat melody = C4<vib:4,6>:4 D4\n');
    await act(async () => button('Effects')?.click());
    expect(button('Add effect')?.disabled).toBe(false);
    await act(async () => button('Add effect')?.click());
    expect(Array.from(document.querySelectorAll('.bb-tracker-dialog__tag-name')).filter((el) => el.textContent === 'New')).toHaveLength(1);
    expect(button('Add effect')?.disabled).toBe(true);
    await act(async () => button('Add effect')?.click());
    expect(Array.from(document.querySelectorAll('.bb-tracker-dialog__tag-name')).filter((el) => el.textContent === 'New')).toHaveLength(1);

    await open('pat melody = C4<vib:4,6>:4 D4\n');
    expect(cell('01')?.textContent).not.toContain('vib');
    expect(cell('01')?.textContent).toContain('C4');
    const effectMark = container.querySelector('button[aria-label="Effects on step 1"]');
    expect(effectMark?.textContent).toBe('FX');
  });

  it('shows FX only on the note that defines the effect, and edits that note from a sustain', async () => {
    await open('pat slapback_lead = C4:4 inst(bass,1) E4<trem:8,6,,2>:4 G4:4\n');

    expect(container.querySelector('button[aria-label="Effects on step 5"]')?.textContent).toBe('FX');
    expect(container.querySelector('button[aria-label="Effects on step 1"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Effects on step 6"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Effects on step 8"]')).toBeNull();

    await act(async () => cell('08')?.click());
    expect(button('Effects')?.disabled).toBe(true);
    expect(button('Instrument')?.disabled).toBe(true);
    await act(async () => button('Effects')?.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    await open('pat melody = C4 . D4\n');
    await act(async () => cell('02')?.click());
    expect(button('Effects')?.disabled).toBe(true);
    expect(button('Instrument')?.disabled).toBe(false);
  });

  it('writes an effect from the note cell that owns the hold', async () => {
    await open('pat melody = C4:4 D4\n');
    await act(async () => cell('01')?.click());
    expect(button('Effects')?.disabled).toBe(false);
    await act(async () => button('Effects')?.click());
    await chooseEffect('cut');
    await setField('Ticks', '1');
    await act(async () => button('Apply')?.click());

    expect(applySource.mock.calls[0][0]).toContain('C4<cut:1>:4 D4');
  });

  it('appends a new pattern', async () => {
    await open('pat melody = C4\n');
    await act(async () => byLabel('New pattern')?.click());
    await setField('New pattern name', 'hook');
    const create = button('Create');
    expect(create?.style.height).toBe('22px');
    expect(create?.style.width).toBe('auto');
    await act(async () => create?.click());
    expect(applySource.mock.calls[0][0]).toContain('pat hook = .');
  });

  it('keeps the new-pattern dialog open when applySource rejects', async () => {
    applySource.mockReturnValue(false);
    await open('pat melody = C4\n');
    await act(async () => byLabel('New pattern')?.click());
    await setField('New pattern name', 'hook');
    await act(async () => button('Create')?.click());
    expect(document.querySelector('input[aria-label="New pattern name"]')).not.toBeNull();
    expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/text changed/i);
  });

  it('lets the user dismiss a clone notice', async () => {
    jest.useFakeTimers();
    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat melody_pat = C5',
      'seq lead_seq = melody_pat melody_pat',
      'channel 1 => inst lead seq lead_seq',
      '',
    ].join('\n');
    await act(async () => {
      panel.setParseState(song, parse(song));
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody_pat',
        seqName: 'lead_seq',
        startStep: 1,
        endStep: 2,
        channelItemIndex: 0,
        repeatIndex: 0,
        itemIndexInSeq: 1,
      });
      panel.show();
    });
    await act(async () => byLabel('Clone Unique')?.click());
    expect(document.querySelector('[role="status"]')?.textContent).toMatch(/Cloned as/i);
    await act(async () => byLabel('Dismiss status')?.click());
    expect(document.querySelector('[role="status"]')).toBeNull();
    jest.useRealTimers();
  });

  it('suggests a channel pattern name and places the pattern on that channel', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=pulse2',
      'pat lead_pat = C4',
      'pat bass_pat = C2',
      'seq lead_seq = lead_pat*2',
      'seq bass_seq = bass_pat',
      'channel 1 => inst lead seq lead_seq',
      'channel 2 => inst bass seq bass_seq',
    ].join('\n'));
    await act(async () => byLabel('New pattern')?.click());
    const name = document.querySelector('input[aria-label="New pattern name"]') as HTMLInputElement;
    expect(name.value).toBe('lead2_pat');
    const select = document.querySelector('select[aria-label="Pattern channel"]') as HTMLSelectElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(select, '2');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(name.value).toBe('bass2_pat');
    await act(async () => button('Create')?.click());
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('pat bass2_pat = .');
    expect(next).toContain('seq bass_seq = bass_pat bass2_pat');
  });

  it('explains how to place a pattern when the channel comes from sections', async () => {
    await open([
      'chip gameboy',
      'inst lead type=pulse1',
      'inst harm type=pulse2',
      'inst bass type=wave volume=100 wave=0123456789ABCDEFFEDCBA9876543210',
      'inst kick type=noise',
      'pat mel_a = C4',
      'pat harm_a = E4',
      'pat bass_a = C3',
      'pat drum_a = C4',
      'section theme {',
      '  mel = mel_a',
      '  harm = harm_a',
      '  bass = bass_a',
      '  perc = drum_a',
      '}',
      'form main = theme',
      'channel auto form main inst=lead|harm|bass|kick',
    ].join('\n'));
    await act(async () => byLabel('New pattern')?.click());
    const select = document.querySelector('select[aria-label="Pattern channel"]') as HTMLSelectElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(select, '2');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.querySelector('select[aria-label="Pattern section"]')).not.toBeNull();
    await act(async () => button('Create')?.click());
    const note = document.querySelector('[role="status"]');
    expect(note?.textContent).toContain('Created harm_pat');
    expect(note?.textContent).toContain('Added to section theme');
    expect(note?.textContent).toContain('different length from the other roles');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(applySource.mock.calls[0][0]).toContain('  harm = harm_a harm_pat');
  });

  const FORM_SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'inst harm type=pulse2',
    'inst bass type=wave volume=100 wave=0123456789ABCDEFFEDCBA9876543210',
    'inst kick type=noise',
    'pat mel_a = C4',
    'pat harm_a = E4',
    'pat bass_a = C3',
    'pat drum_a = C4',
    'section theme {',
    '  mel = mel_a',
    '  harm = harm_a',
    '  bass = bass_a',
    '  perc = drum_a',
    '}',
    'form main = theme',
    'channel auto form main inst=lead|harm|bass|kick',
    '',
  ].join('\n');

  async function chooseChannel(id: string): Promise<void> {
    const select = document.querySelector('select[aria-label="Pattern channel"]') as HTMLSelectElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(select, id);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('starts a new section when asked and lists it in the form', async () => {
    await open(FORM_SONG);
    await act(async () => byLabel('New pattern')?.click());
    await chooseChannel('2');
    const radio = document.querySelector('input[aria-label="Start a new section"]') as HTMLInputElement;
    await act(async () => radio.click());
    expect((document.querySelector('input[aria-label="New section name"]') as HTMLInputElement).value).toBe('part');
    await act(async () => button('Create')?.click());
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('form main = theme, part');
    expect(next).toContain('section part {\n  mel = mel_a\n  harm = harm_pat\n');
    expect(document.querySelector('[role="status"]')?.textContent).toContain('new section part');
  });

  it('keeps the dialog open and shows the reason when a section name is already used', async () => {
    await open(FORM_SONG);
    await act(async () => byLabel('New pattern')?.click());
    await chooseChannel('2');
    await act(async () => (document.querySelector('input[aria-label="Start a new section"]') as HTMLInputElement).click());
    await setField('New section name', 'theme');
    await act(async () => button('Create')?.click());
    expect(applySource).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain("Section 'theme' already exists");
  });

  it('prompts Make unique vs Edit all on the first edit of a multi-used tethered pattern', async () => {
    const onPatternCloned = jest.fn();
    await act(async () => panel.dispose());
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onPlayPattern,
        onStopPattern,
        onAuditionCell,
        onPatternCloned,
      });
    });

    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat melody_pat = C5 E5 G5 C6',
      'seq lead_seq = melody_pat melody_pat',
      'channel 1 => inst lead seq lead_seq',
      '',
    ].join('\n');

    await act(async () => {
      panel.setParseState(song, parse(song));
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody_pat',
        seqName: 'lead_seq',
        startStep: 4,
        endStep: 8,
        channelItemIndex: 0,
        repeatIndex: 0,
        itemIndexInSeq: 1,
      });
      panel.show();
    });

    expect(container.querySelector('[data-testid="tracker-pattern-context"]')?.textContent).toContain('Used ×2');
    expect(byLabel('Clone Unique')).not.toBeNull();

    await act(async () => cell('01')?.click());
    await act(async () => button('D')?.click());

    expect(applySource).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="tracker-make-unique-dialog"]')).not.toBeNull();

    await act(async () => byLabel('Make unique for this block')?.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    const next = applySource.mock.calls[0][0] as string;
    expect(next).toContain('pat melody2_pat = D4 E5 G5 C6');
    expect(next).toContain('seq lead_seq = melody_pat melody2_pat');
    expect(next).toMatch(/pat melody_pat = C5 E5 G5 C6/);
    expect(onPatternCloned).toHaveBeenCalledWith(expect.objectContaining({
      newPatternName: 'melody2_pat',
      anchor: expect.objectContaining({ patName: 'melody2_pat', itemIndexInSeq: 1 }),
    }));
  });

  it('Edit all remembers the choice for later cell edits in the same session', async () => {
    await act(async () => panel.dispose());
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onPlayPattern,
        onStopPattern,
        onAuditionCell,
      });
    });

    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat melody_pat = C5 E5 G5 C6',
      'seq lead_seq = melody_pat melody_pat',
      'channel 1 => inst lead seq lead_seq',
      '',
    ].join('\n');

    await act(async () => {
      panel.setParseState(song, parse(song));
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody_pat',
        seqName: 'lead_seq',
        startStep: 0,
        endStep: 4,
        itemIndexInSeq: 0,
      });
      panel.show();
    });

    await act(async () => cell('01')?.click());
    await act(async () => button('D')?.click());
    expect(document.querySelector('[data-testid="tracker-make-unique-dialog"]')).not.toBeNull();
    await act(async () => byLabel('Edit all linked uses')?.click());
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('D4 E5 G5 C6');

    // Simulate host pushing the edited source back.
    const edited = applySource.mock.calls[0][0] as string;
    await act(async () => panel.setParseState(edited, parse(edited)));
    applySource.mockClear();

    await act(async () => cell('02')?.click());
    await act(async () => button('F')?.click());
    expect(document.querySelector('[data-testid="tracker-make-unique-dialog"]')).toBeNull();
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('D4 F4 G5 C6');
  });

  it('displays tethered Pattern Grid context badges, modifier hint, usage count, and Slice playback', async () => {
    const onPlaySlice = jest.fn();
    const onStopSlice = jest.fn();
    const onActivePatternChange = jest.fn();
    await act(async () => panel.dispose());
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onActivePatternChange,
        onPlayPattern,
        onStopPattern,
        onPlaySlice,
        onStopSlice,
        onAuditionCell,
      });
    });

    const song = [
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'inst bass type=pulse2 duty=30 env=12,down',
      'pat bassline = C3 G2 C3 G2',
      'pat unused_pat = E4 F4',
      'seq bass_seq = bassline:oct(-1) bassline',
      'channel 2 => inst bass seq bass_seq',
      '',
    ].join('\n');

    await act(async () => {
      panel.setParseState(song, parse(song));
      panel.setBlockAnchor({
        channelId: 2,
        patName: 'bassline',
        seqName: 'bass_seq',
        startStep: 0,
        endStep: 4,
        channelItemIndex: 0,
        repeatIndex: 0,
        itemIndexInSeq: 0,
      });
      panel.show();
    });

    expect(onActivePatternChange).toHaveBeenLastCalledWith('bassline');
    const context = container.querySelector('[data-testid="tracker-pattern-context"]')?.textContent ?? '';
    expect(context).toContain('Ch 2 · bass_seq · steps 1–4');
    expect(context).toContain('inst bass'); // link tag to the Instrument Editor
    expect(context).toContain(':oct(-1)');
    expect(context).toContain('Used ×2');

    await act(async () => byLabel('Play slice')?.click());
    expect(onPlaySlice).toHaveBeenCalledWith(
      'bassline',
      expect.objectContaining({ channelId: 2, patName: 'bassline', seqName: 'bass_seq' }),
      'once',
    );

    await act(async () => panel.setSlicePlaying(true));
    expect(byLabel('Stop slice')).not.toBeNull();
    await act(async () => byLabel('Stop slice')?.click());
    expect(onStopSlice).toHaveBeenCalledTimes(1);
    await act(async () => panel.setSlicePlaying(false));

    // Switching to an unused pattern disables Slice and shows Unused.
    await act(async () => panel.selectPattern('unused_pat'));
    expect(onActivePatternChange).toHaveBeenLastCalledWith('unused_pat');
    expect(container.querySelector('[data-testid="tracker-pattern-context"]')?.textContent).toContain('Unused');
    expect((byLabel('Play slice') as HTMLButtonElement).disabled).toBe(true);
  });

  it('wraps step cells into rows of 16 (spec 118 T033)', async () => {
    const steps = Array.from({ length: 32 }, (_, i) => (i % 4 === 3 ? '.' : 'C4')).join(' ');
    await open(`pat long = ${steps}\n`);

    const pages = container.querySelectorAll('[data-step-page]');
    expect(pages).toHaveLength(2);
    // 16 step cells per page; the append-rest button sits in the last page.
    expect(pages[0].querySelectorAll('.bb-stepcell__face')).toHaveLength(16);
    expect(pages[1].querySelectorAll('.bb-stepcell__face')).toHaveLength(17);
    // Spec 121 FR-002/FR-008: step numbers live on the ruler above each wrapped
    // row, continuing across the page break (17… on the second page).
    const ruler0 = pages[0].querySelectorAll('.bb-stepruler span');
    const ruler1 = pages[1].querySelectorAll('.bb-stepruler span');
    expect(ruler0).toHaveLength(16);
    expect(ruler0[0].textContent).toBe('1');
    expect(ruler1[0].textContent).toBe('17');
    expect(ruler1[15].textContent).toBe('32');
  });

  it('docks the knob bar per the setting, with `auto` decided by a container query (mockups 01)', async () => {
    await open('pat melody = C4 D4 E4 F4\n');

    const editor = container.querySelector('.bb-tracker-panel__editor');
    expect(editor).not.toBeNull();
    // `auto` is resolved in CSS (@container bb-tracker, styles.css), so the DOM
    // carries the setting, not a measured guess.
    expect(editor!.getAttribute('data-knob-layout')).toBe('auto');
    expect(editor!.className).toContain('bb-tracker-panel__editor--auto');
    // Only the step cells scroll: the steps sit in their own scroller inside
    // the canvas, so a longer pattern cannot push the knob bar out of view.
    const canvas = editor!.querySelector('.bb-tracker-panel__canvas');
    expect(canvas).not.toBeNull();
    expect(canvas!.querySelector('.bb-tracker-panel__steps')).not.toBeNull();

    await act(async () => settingTrackerKnobLayout.set('right'));
    expect(editor!.getAttribute('data-knob-layout')).toBe('right');
    expect(editor!.className).toContain('bb-tracker-panel__editor--right');

    await act(async () => settingTrackerKnobLayout.set('below'));
    expect(editor!.getAttribute('data-knob-layout')).toBe('below');
  });

  it('keeps every step in one row when the step cells are set to scroll', async () => {
    const steps = Array.from({ length: 32 }, (_, i) => (i % 4 === 3 ? '.' : 'C4')).join(' ');
    await open(`pat long = ${steps}
`);

    const editor = () => container.querySelector('.bb-tracker-panel__editor')!;
    expect(editor().getAttribute('data-step-rows')).toBe('wrap');
    expect(container.querySelectorAll('[data-step-page]')).toHaveLength(2);

    await act(async () => settingTrackerStepRows.set('scroll'));
    expect(editor().getAttribute('data-step-rows')).toBe('scroll');
    const pages = container.querySelectorAll('[data-step-page]');
    expect(pages).toHaveLength(1); // one row, scrolled sideways instead of wrapped
    expect(pages[0].querySelectorAll('button')).toHaveLength(33); // 32 cells + append rest

    await act(async () => settingTrackerStepRows.set('wrap'));
    expect(container.querySelectorAll('[data-step-page]')).toHaveLength(2);
  });

  it('keeps short patterns on a single step page', async () => {
    await open('pat melody = C4 D4 E4 .\n');

    const pages = container.querySelectorAll('[data-step-page]');
    expect(pages).toHaveLength(1);
    expect(pages[0].querySelectorAll('button')).toHaveLength(5); // 4 cells + append rest
  });

  it('loops everything in the window from the step editor (spec 118 T034)', async () => {
    const onPlaySlice = jest.fn();
    const onStopSlice = jest.fn();
    await act(async () => panel.dispose());
    await act(async () => {
      panel = createDesktopTrackerPanel(container, {
        applySource,
        onVisibilityChange,
        onPlayPattern,
        onStopPattern,
        onPlaySlice,
        onStopSlice,
        onAuditionCell,
      });
    });

    await open([
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'pat melody = C4 D4 E4 .',
      'seq main = melody melody',
      'channel 1 => inst lead seq main',
      'play',
    ].join('\n'));

    await act(async () => byLabel('Loop slice')?.click());
    expect(onPlaySlice).toHaveBeenCalledWith('melody', null, 'loop');

    await act(async () => byLabel('Play slice')?.click());
    expect(onPlaySlice).toHaveBeenCalledWith('melody', null, 'once');

    await act(async () => panel.setSlicePlaying(true, 'loop'));
    // Only the loop button turns into a stop button; Play slice stays idle.
    expect(byLabel('Stop slice loop')).not.toBeNull();
    expect(byLabel('Stop slice')).toBeNull();
    expect(byLabel('Play slice')).not.toBeNull();
    await act(async () => byLabel('Stop slice loop')?.click());
    expect(onStopSlice).toHaveBeenCalledTimes(1);

    // In once mode the Play slice button is the one showing stop.
    await act(async () => panel.setSlicePlaying(true, 'once'));
    expect(byLabel('Stop slice')).not.toBeNull();
    expect(byLabel('Stop slice loop')).toBeNull();
    expect(byLabel('Loop slice')).not.toBeNull();
  });
});
