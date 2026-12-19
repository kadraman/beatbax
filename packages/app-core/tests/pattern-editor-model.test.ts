jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  patternStepCount,
  playingPatternStep,
  projectPatternModel,
  resolveTrackerCellAudition,
  resolveTrackerInstrumentAtStep,
  setEffect,
  setEffectsOnNotes,
  setInstrumentAtStep,
  instrumentMarkerCoveringStep,
  appendPattern,
  insertPatternDefinition,
  describeTrackerPatternContext,
  setStep,
  setSteps,
  setStepSpanLength,
} from '../src/editor/pattern-editor-model.js';
import { insertNamedEffect } from '../src/editor/tracker-effect-catalog.js';

describe('pattern-editor-model', () => {
  test('flat pat round-trips step edit and effect edit while preserving comments and shorthand', () => {
    const src = [
      '# header comment',
      'chip gameboy',
      'pat melody = C4 D4 E4 . # trailing comment',
      'bass = C2 . G2 .',
    ].join('\n');

    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'melody');
    expect(model.readOnly).toBe(false);
    expect(model.isCompact).toBe(false);
    expect(model.shorthand).toBe(false);
    expect(model.steps.map((s) => s.token)).toEqual(['C4', 'D4', 'E4', '.']);

    const stepRes = setStep(src, model, 1, { kind: 'note', value: 'F4' });
    expect(stepRes.ok).toBe(true);
    expect(stepRes.requiresFlattenConfirm).toBe(false);
    expect(stepRes.nextSource).toContain('pat melody = C4 F4 E4 . # trailing comment');
    expect(stepRes.nextSource).toContain('# header comment');

    const ast2 = parse(stepRes.nextSource);
    const model2 = projectPatternModel(stepRes.nextSource, ast2, 'melody');
    const fxRes = setEffect(stepRes.nextSource, model2, 0, ['vib:4,6']);
    expect(fxRes.ok).toBe(true);
    expect(fxRes.nextSource).toContain('pat melody = C4<vib:4,6> F4 E4 . # trailing comment');
    const fxAst = parse(fxRes.nextSource);
    expect(fxAst.patternEvents?.melody?.[0]).toMatchObject({ kind: 'note', value: 'C4', effects: ['vib:4,6'] });

    // Shorthand preservation
    const bassModel = projectPatternModel(src, ast, 'bass');
    expect(bassModel.shorthand).toBe(true);
    const bassRes = setStep(src, bassModel, 1, { kind: 'note', value: 'D2' });
    expect(bassRes.nextSource).toContain('\nbass = C2 D2 G2 .');
  });

  test('compact pattern views expanded steps and flags requiresFlattenConfirm on first edit', () => {
    const src = [
      'chip gameboy',
      'pat hook = (C4 E4)*2',
    ].join('\n');

    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'hook');
    expect(model.isCompact).toBe(true);
    expect(model.steps.map((s) => s.token)).toEqual(['C4', 'E4', 'C4', 'E4']);

    const res = setStep(src, model, 2, { kind: 'note', value: 'G4' });
    expect(res.ok).toBe(true);
    expect(res.requiresFlattenConfirm).toBe(true);
    expect(res.nextSource).toBe('chip gameboy\npat hook = C4 E4 G4 E4');
  });

  test('inst() calls and :N durations are not a compact pattern', () => {
    const src = 'pat slapback_lead = C4:4 inst(bass,1) E4<trem:8,6,,2>:4 G4<trem:8,6,,2>:4 C5:4';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'slapback_lead');
    expect(model.isCompact).toBe(false);
    expect(model.steps[4]?.token).toBe('E4');
    expect(model.steps[4]?.effects).toEqual(['trem:8,6,,2']);
    expect(model.steps[5]?.effects).toEqual([]);
  });

  test('preserves untouched :N spans and splits mutated :N spans cleanly', () => {
    const src = 'pat lead = C4:4 D4:2 E4 .';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'lead');
    expect(model.steps.map((s) => s.token)).toEqual(['C4', '_', '_', '_', 'D4', '_', 'E4', '.']);
    expect(patternStepCount(ast.patternEvents?.lead)).toBe(model.steps.length);

    // Edit E4 (index 6) -> F4; C4:4 and D4:2 remain :N
    const res1 = setStep(src, model, 6, { kind: 'note', value: 'F4' });
    expect(res1.nextSource).toBe('pat lead = C4:4 D4:2 F4 .');

    // Edit interior step 2 (index 2) of C4:4 -> G4; prefix becomes C4:2, step 2 becomes G4, trailing sustain becomes .
    const res2 = setStep(src, model, 2, { kind: 'note', value: 'G4' });
    expect(res2.nextSource).toBe('pat lead = C4:2 G4 . D4:2 E4 .');
  });

  test('preserves inline inst markers without consuming steps', () => {
    const src = 'pat drums = inst kick C2 . inst snare C4 .';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'drums');
    expect(model.steps.map((s) => s.token)).toEqual(['C2', '.', 'C4', '.']);
    expect(patternStepCount(ast.patternEvents?.drums)).toBe(4);
    expect(model.instMarkers).toEqual([
      { stepIndex: 0, kind: 'inline-inst', name: 'kick' },
      { stepIndex: 2, kind: 'inline-inst', name: 'snare' },
    ]);

    const res = setStep(src, model, 1, { kind: 'note', value: 'D2' });
    expect(res.nextSource).toBe('pat drums = inst kick C2 D2 inst snare C4 .');
  });

  test('marks declaration-modified patterns as read-only', () => {
    const src = 'pat bass:oct(-1) = C3 D3 E3 F3';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'bass');
    expect(model.readOnly).toBe(true);

    const res = setStep(src, model, 0, { kind: 'note', value: 'A2' });
    expect(res.ok).toBe(false);
    expect(res.nextSource).toBe(src);
  });

  test('playingPatternStep follows the audio clock, including rests after the attack', () => {
    const step = 0.125;
    const start = 1;
    expect(playingPatternStep(start - 0.01, start, step, 4)).toBeNull();
    expect(playingPatternStep(start, start, step, 4)).toBe(0);
    expect(playingPatternStep(start + step, start, step, 4)).toBe(1);
    expect(playingPatternStep(start + 3 * step + 0.01, start, step, 4)).toBe(3);
    expect(playingPatternStep(start + 4 * step, start, step, 4)).toBeNull();
    expect(playingPatternStep(start, start, 0, 4)).toBeNull();
  });

  test('setEffect writes the suffix before :N and applies a sustain cell to its note', () => {
    const src = 'pat lead = C4:4 D4';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'lead');
    expect(model.steps.map((s) => s.token)).toEqual(['C4', '_', '_', '_', 'D4']);

    const onHead = setEffect(src, model, 0, ['vib:4,6']);
    expect(onHead.ok).toBe(true);
    expect(onHead.nextSource).toBe('pat lead = C4<vib:4,6>:4 D4');
    const parsed = parse(onHead.nextSource);
    expect(parsed.patternEvents?.lead?.[0]).toMatchObject({
      kind: 'note',
      value: 'C4',
      duration: 4,
      effects: ['vib:4,6'],
    });

    const onSustain = setEffect(src, model, 2, ['vib:4,6']);
    expect(onSustain.ok).toBe(true);
    expect(onSustain.nextSource).toBe('pat lead = C4<vib:4,6>:4 D4');

    const onRest = setEffect('pat lead = C4 .', projectPatternModel('pat lead = C4 .', parse('pat lead = C4 .'), 'lead'), 1, ['vib:4,6']);
    expect(onRest.ok).toBe(false);
    expect(onRest.nextSource).toBe('pat lead = C4 .');
  });

  test('setStepSpanLength grows with sustains, and shrinks to rests or deletes the cells', () => {
    const src = 'pat lead = C4:2 D4 E4';
    const model = projectPatternModel(src, parse(src), 'lead');
    expect(model.steps.map((s) => s.token)).toEqual(['C4', '_', 'D4', 'E4']);

    // Growing pushes later cells right.
    expect(setStepSpanLength(src, model, 0, 4).nextSource).toBe('pat lead = C4:4 D4 E4');
    // Default shrink: the freed cell becomes a rest, the pattern keeps its length.
    expect(setStepSpanLength(src, model, 0, 1).nextSource).toBe('pat lead = C4 . D4 E4');
    // Delete shrink: the freed cell is removed, later cells shift left.
    const deleted = setStepSpanLength(src, model, 0, 1, { shrink: 'delete' });
    expect(deleted.nextSource).toBe('pat lead = C4 D4 E4');
    expect(deleted.model.steps).toHaveLength(3);
  });

  test('setStepSpanLength keeps instrument markers pointing at their cells when cells are deleted', () => {
    const src = 'pat lead = C4:2 inst(bass,2) D4 E4';
    const model = projectPatternModel(src, parse(src), 'lead');
    expect(model.instMarkers).toEqual([{ stepIndex: 2, kind: 'temp-inst', name: 'bass', duration: 2 }]);

    // The marker after the note shifts left with the cell it starts on.
    const deleted = setStepSpanLength(src, model, 0, 1, { shrink: 'delete' });
    expect(deleted.nextSource).toBe('pat lead = C4 inst(bass,2) D4 E4');
    expect(instrumentMarkerCoveringStep(deleted.model, 1)?.name).toBe('bass');

    // Releasing to rests leaves the marker where it was.
    const released = setStepSpanLength(src, model, 0, 1);
    expect(released.nextSource).toBe('pat lead = C4 . inst(bass,2) D4 E4');
    expect(released.model.instMarkers[0].stepIndex).toBe(2);
  });

  test('sets several effects, copies them across notes, and places an instrument span', () => {
    const src = 'pat lead = C4 D4 E4';
    const model = projectPatternModel(src, parse(src), 'lead');
    const both = setEffectsOnNotes(src, model, 0, ['vib:4,6', 'cut:1'], 2);
    expect(both.nextSource).toBe('pat lead = C4<vib:4,6><cut:1> D4<vib:4,6><cut:1> E4');

    const spanned = setInstrumentAtStep(src, model, 0, { name: 'bass', notes: 2 });
    expect(spanned.nextSource).toBe('pat lead = inst(bass,2) C4 D4 E4');
    const spannedModel = projectPatternModel(spanned.nextSource, parse(spanned.nextSource), 'lead');
    expect(instrumentMarkerCoveringStep(spannedModel, 0)?.name).toBe('bass');
    expect(instrumentMarkerCoveringStep(spannedModel, 1)?.name).toBe('bass');
    expect(instrumentMarkerCoveringStep(spannedModel, 2)).toBeNull();

    const held = setInstrumentAtStep(src, model, 1, { name: 'lead', notes: null });
    expect(held.nextSource).toBe('pat lead = C4 inst lead D4 E4');

    expect(appendPattern(src, 'hook').nextSource).toBe('pat lead = C4 D4 E4\npat hook = .\n');
    expect(appendPattern(src, 'lead').ok).toBe(false);
    expect(
      insertPatternDefinition('pat lead = C4\nseq main = lead\nchannel 1 => seq main\n', 'hook', '.'),
    ).toBe('pat lead = C4\npat hook = .\nseq main = lead\nchannel 1 => seq main\n');
    expect(insertNamedEffect('chip gameboy\npat lead = C4', 'wobble', 'vib:4,6')).toBe(
      'chip gameboy\neffect wobble = vib:4,6\npat lead = C4',
    );
  });

  test('resolveTrackerCellAudition plays the note, continued sustain, or hit on the instrument active at that step', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'inst bass type=pulse2 duty=50 env=12,down',
      'inst kick type=noise',
      'channel 1 => inst lead seq main',
      'seq main = melody',
      'pat melody = C4 D4 . C4:2 _',
      'pat held = C4 _ _',
      'pat switched = C4 inst bass D4',
      'pat temporary = inst(bass,1) C4 D4',
      'pat drums = kick .',
    ].join('\n');
    const ast = parse(src);

    const melody = projectPatternModel(src, ast, 'melody');
    expect(melody.steps.map((s) => s.token)).toEqual(['C4', 'D4', '.', 'C4', '_', '_']);
    expect(resolveTrackerCellAudition(melody, 0, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });
    expect(resolveTrackerCellAudition(melody, 2, ast)).toBeNull();
    expect(resolveTrackerCellAudition(melody, 4, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });
    // Explicit `_` after a duration-generated sustain still holds C4.
    expect(resolveTrackerCellAudition(melody, 5, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });

    const held = projectPatternModel(src, ast, 'held');
    expect(held.steps.map((s) => s.token)).toEqual(['C4', '_', '_']);
    expect(resolveTrackerCellAudition(held, 1, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });
    expect(resolveTrackerCellAudition(held, 2, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });

    const switched = projectPatternModel(src, ast, 'switched');
    expect(resolveTrackerCellAudition(switched, 0, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'C4' });
    expect(resolveTrackerCellAudition(switched, 1, ast)).toEqual({ mode: 'note', instrument: 'bass', note: 'D4' });

    const temporary = projectPatternModel(src, ast, 'temporary');
    expect(resolveTrackerCellAudition(temporary, 0, ast)).toEqual({ mode: 'note', instrument: 'bass', note: 'C4' });
    expect(resolveTrackerCellAudition(temporary, 1, ast)).toEqual({ mode: 'note', instrument: 'lead', note: 'D4' });

    const drums = projectPatternModel(src, ast, 'drums');
    expect(resolveTrackerCellAudition(drums, 0, ast)).toEqual({ mode: 'hit', instrument: 'kick', note: 'kick' });
    expect(resolveTrackerCellAudition(drums, 1, ast)).toBeNull();

    expect(resolveTrackerInstrumentAtStep(melody, 2, ast)).toBe('lead');
    expect(resolveTrackerInstrumentAtStep(switched, 1, ast)).toBe('bass');
    expect(resolveTrackerInstrumentAtStep(temporary, 0, ast)).toBe('bass');
    expect(resolveTrackerInstrumentAtStep(temporary, 1, ast)).toBe('lead');
  });

  test('describeTrackerPatternContext reports usage counts, tethered block window, and sequence item modifiers', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1 duty=50 env=12,down',
      'inst bass type=pulse2 duty=30 env=12,down',
      'pat melody = C4 D4 E4 F4',
      'pat bassline = C3 G2 C3 G2',
      'pat orphan = A4 B4',
      'seq lead_seq = melody*2',
      'seq bass_seq = bassline:oct(-1) bassline',
      'channel 1 => inst lead seq lead_seq lead_seq',
      'channel 2 => inst bass seq bass_seq',
      '',
    ].join('\n');
    const ast = parse(src);

    expect(describeTrackerPatternContext(ast, 'melody')).toEqual({
      channelId: 1,
      instrument: 'lead',
      seqName: 'lead_seq',
      stepWindow: null,
      modifiers: [],
      usageCount: 4,
      tethered: false,
    });

    expect(describeTrackerPatternContext(ast, 'orphan')).toEqual({
      channelId: null,
      instrument: 'lead',
      seqName: null,
      stepWindow: null,
      modifiers: [],
      usageCount: 0,
      tethered: false,
    });

    expect(describeTrackerPatternContext(ast, 'bassline', {
      channelId: 2,
      patName: 'bassline',
      seqName: 'bass_seq',
      startStep: 0,
      endStep: 4,
      channelItemIndex: 0,
      repeatIndex: 0,
      itemIndexInSeq: 0,
    })).toEqual({
      channelId: 2,
      instrument: 'bass',
      seqName: 'bass_seq',
      stepWindow: { start: 1, end: 4 },
      modifiers: ['oct(-1)'],
      usageCount: 2,
      tethered: true,
    });

    // Anchor on a different pattern falls back cleanly to untethered context.
    expect(describeTrackerPatternContext(ast, 'melody', {
      channelId: 2,
      patName: 'bassline',
      seqName: 'bass_seq',
      startStep: 0,
      endStep: 4,
      itemIndexInSeq: 0,
    }).tethered).toBe(false);
  });

  test('setSteps folds edits in ascending order and matches sequential setStep exactly', () => {
    const src = 'pat lead = C4 D4 E4 F4 G4 A4';
    const ast = parse(src);
    const model = projectPatternModel(src, ast, 'lead');

    // Deliberately unordered input: the batch sorts ascending internally.
    const edits = [
      { stepIndex: 4, input: { kind: 'rest' as const, value: '.' as const } },
      { stepIndex: 1, input: { kind: 'note' as const, value: 'C5' } },
      { stepIndex: 3, input: { kind: 'rest' as const, value: '.' as const } },
    ];
    const batch = setSteps(src, model, edits);
    expect(batch.ok).toBe(true);

    // Reference: sequential single edits as the app performs them, re-projecting
    // the model from the new source between edits (the host reparses on success).
    let seqSource = src;
    for (const { stepIndex, input } of [...edits].sort((a, b) => a.stepIndex - b.stepIndex)) {
      const seqModel = projectPatternModel(seqSource, parse(seqSource), 'lead');
      const res = setStep(seqSource, seqModel, stepIndex, input);
      expect(res.ok).toBe(true);
      seqSource = res.nextSource;
    }
    expect(batch.nextSource).toBe(seqSource);
    expect(batch.nextSource).toBe('pat lead = C4 C5 E4 . . A4');
    expect(batch.model.steps.map((s) => s.token)).toEqual(['C4', 'C5', 'E4', '.', '.', 'A4']);
    expect(batch.requiresFlattenConfirm).toBe(false);
  });

  test('setSteps on a compact pattern flags requiresFlattenConfirm once for the whole batch', () => {
    const src = 'pat hook = (C4 E4)*2';
    const model = projectPatternModel(src, parse(src), 'hook');
    const edits: Array<{ stepIndex: number; input: { kind: 'rest' } }> = [
      { stepIndex: 1, input: { kind: 'rest' } },
      { stepIndex: 3, input: { kind: 'rest' } },
    ];
    const res = setSteps(src, model, edits);
    expect(res.ok).toBe(true);
    expect(res.requiresFlattenConfirm).toBe(true);

    // Sequential reference with fresh projection between edits (as the app does).
    let seqSource = src;
    for (const { stepIndex, input } of edits) {
      const seqModel = projectPatternModel(seqSource, parse(seqSource), 'hook');
      seqSource = setStep(seqSource, seqModel, stepIndex, input).nextSource;
    }
    expect(res.nextSource).toBe(seqSource);
    expect(res.nextSource).toBe('pat hook = C4 . C4 .');
    expect(res.model.steps.map((s) => s.token)).toEqual(['C4', '.', 'C4', '.']);
  });

  test('setSteps rejects atomically on read-only models and out-of-range indices', () => {
    const roSrc = 'pat bass:oct(-1) = C3 D3';
    const roModel = projectPatternModel(roSrc, parse(roSrc), 'bass');
    const roRes = setSteps(roSrc, roModel, [{ stepIndex: 0, input: { kind: 'rest' } }]);
    expect(roRes.ok).toBe(false);
    expect(roRes.nextSource).toBe(roSrc);

    const src = 'pat lead = C4 D4 E4';
    const model = projectPatternModel(src, parse(src), 'lead');
    const bad = setSteps(src, model, [
      { stepIndex: 1, input: { kind: 'rest' } },
      { stepIndex: 9, input: { kind: 'rest' } },
    ]);
    expect(bad.ok).toBe(false);
    expect(bad.nextSource).toBe(src);
    expect(bad.model.steps.map((s) => s.token)).toEqual(['C4', 'D4', 'E4']);

    const empty = setSteps(src, model, []);
    expect(empty.ok).toBe(true);
    expect(empty.nextSource).toBe(src);
  });

  test('setSteps serializes interior-sustain edits like single edits', () => {
    const src = 'pat lead = C4:4 D4:2 E4 .';
    const model = projectPatternModel(src, parse(src), 'lead');
    expect(model.steps.map((s) => s.token)).toEqual(['C4', '_', '_', '_', 'D4', '_', 'E4', '.']);

    // Interior note edit through the batch: same split as the single-edit path.
    const interior = setSteps(src, model, [{ stepIndex: 2, input: { kind: 'note', value: 'G4' } }]);
    expect(interior.nextSource).toBe(setStep(src, model, 2, { kind: 'note', value: 'G4' }).nextSource);
    expect(interior.nextSource).toBe('pat lead = C4:2 G4 . D4:2 E4 .');

    // Multi-edit batch over a plain flat pattern equals the sequential fold.
    const flat = 'pat lead = C4 D4 E4 F4 G4 A4';
    const flatModel = projectPatternModel(flat, parse(flat), 'lead');
    const edits = [
      { stepIndex: 4, input: { kind: 'note' as const, value: 'B4' } },
      { stepIndex: 1, input: { kind: 'rest' as const } },
      { stepIndex: 3, input: { kind: 'sustain' as const } },
    ];
    const batch = setSteps(flat, flatModel, edits);
    let seqSource = flat;
    for (const { stepIndex, input } of [...edits].sort((a, b) => a.stepIndex - b.stepIndex)) {
      const seqModel = projectPatternModel(seqSource, parse(seqSource), 'lead');
      seqSource = setStep(seqSource, seqModel, stepIndex, input).nextSource;
    }
    expect(batch.ok).toBe(true);
    expect(batch.nextSource).toBe(seqSource);
    expect(batch.nextSource).toBe('pat lead = C4 . E4 _ B4 A4');
  });

  test('setSteps re-resolves the pat span between edits — no source corruption on :N patterns', () => {
    // Regression (manual QA of 134): folding edits whose serialized length differs
    // from the original token (e.g. `.` -> `F#4`) left a stale statement span,
    // producing `C5:2C5:2:2`-style garbage that fails to parse.
    const src = 'pat open_a = C5:2 E5:2 G5:2 C6 . . . G5:2 E5:2 C5:2';
    const model = projectPatternModel(src, parse(src), 'open_a');

    const growing = setSteps(src, model, [7, 8, 9].map((i) => ({ stepIndex: i, input: { kind: 'note' as const, value: 'F#4' } })));
    expect(growing.ok).toBe(true);
    expect(growing.nextSource).toBe('pat open_a = C5:2 E5:2 G5:2 C6 F#4 F#4 F#4 G5:2 E5:2 C5:2');
    expect(patternStepCount(parse(growing.nextSource).patternEvents?.open_a)).toBe(16);

    const sustain = setSteps(src, model, [7, 8, 9].map((i) => ({ stepIndex: i, input: { kind: 'sustain' as const } })));
    expect(sustain.nextSource).toBe('pat open_a = C5:2 E5:2 G5:2 C6 _ _ _ G5:2 E5:2 C5:2');

    const shrinking = setSteps('pat p = C4 D4 E4 F4', projectPatternModel('pat p = C4 D4 E4 F4', parse('pat p = C4 D4 E4 F4'), 'p'),
      [1, 2].map((i) => ({ stepIndex: i, input: { kind: 'rest' as const } })));
    expect(shrinking.nextSource).toBe('pat p = C4 . . F4');
    expect(patternStepCount(parse(shrinking.nextSource).patternEvents?.p)).toBe(4);
  });
});
