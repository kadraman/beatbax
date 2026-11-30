import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  createDesktopTrackerPanel,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/components/panels/DesktopTrackerPanel';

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
    return container.querySelector(`button[aria-label="${label}"]`);
  }

  function cell(stepNumber: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find((el) => el.textContent?.startsWith(stepNumber));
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

  it('renders nothing until shown and reports visibility changes', async () => {
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).toBeNull();
    await open('pat melody = C4 D4 E4 .\n');
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).not.toBeNull();
    expect(onVisibilityChange).toHaveBeenCalledWith(true);

    await act(async () => button('Close')?.click());
    expect(container.querySelector('[data-testid="desktop-tracker-panel"]')).toBeNull();
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
  });

  it('shows pattern steps from the parse AST', async () => {
    await open('pat melody = C4 D4 E4 .\n');
    expect(cell('01')?.textContent).toContain('C4');
    expect(cell('02')?.textContent).toContain('D4');
    expect(cell('04')?.textContent).toContain('.');
  });

  it('writes a flat edit straight through applySource without a flatten prompt', async () => {
    const source = 'pat melody = C4 D4 E4 .\n';
    await open(source);

    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());

    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(applySource.mock.calls[0][0]).toContain('C4 G4 E4 .');
  });

  it('asks before flattening a compact pattern; Cancel leaves source untouched', async () => {
    await open('pat hook = (C4 E4)*2\n');
    expect(container.textContent).toContain('Repeats — first edit writes every step');

    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());

    expect(container.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(applySource).not.toHaveBeenCalled();

    await act(async () => button('Cancel')?.click());
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(applySource).not.toHaveBeenCalled();
  });

  it('applies the flat rewrite after the flatten prompt is confirmed', async () => {
    await open('pat hook = (C4 E4)*2\n');

    await act(async () => cell('02')?.click());
    await act(async () => button('G')?.click());
    await act(async () => button('Expand pattern')?.click());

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
    });
    expect(container.querySelector('[data-playhead="true"]')?.textContent).toContain('.');
    expect(byLabel('Stop pattern')).not.toBeNull();

    await act(async () => byLabel('Stop pattern')?.click());
    expect(onStopPattern).toHaveBeenCalledTimes(1);

    await act(async () => {
      panel.setPlayhead({ patternName: 'other', stepIndex: 0, active: true, mode: 'loop' });
    });
    expect(container.querySelector('[data-playhead="true"]')).toBeNull();
    expect(byLabel('Play pattern')).not.toBeNull();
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
    await act(async () => button('New')?.click());
    await setField('New pattern name', 'hook');
    const create = button('Create');
    expect(create?.style.height).toBe('22px');
    expect(create?.style.width).toBe('auto');
    await act(async () => create?.click());
    expect(applySource.mock.calls[0][0]).toContain('pat hook = .');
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
    await act(async () => button('New')?.click());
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
    await act(async () => button('New')?.click());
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
    await act(async () => button('New')?.click());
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
    await act(async () => button('New')?.click());
    await chooseChannel('2');
    await act(async () => (document.querySelector('input[aria-label="Start a new section"]') as HTMLInputElement).click());
    await setField('New section name', 'theme');
    await act(async () => button('Create')?.click());
    expect(applySource).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain("Section 'theme' already exists");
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
    expect(context).toContain('Ch 2 · bass_seq · steps 1–4 · inst bass');
    expect(context).toContain(':oct(-1)');
    expect(context).toContain('Used ×2');

    await act(async () => byLabel('Play slice')?.click());
    expect(onPlaySlice).toHaveBeenCalledWith(
      'bassline',
      expect.objectContaining({ channelId: 2, patName: 'bassline', seqName: 'bass_seq' }),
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
});
