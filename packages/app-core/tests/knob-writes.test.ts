jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';

import { knobPagesForSelection, type KnobParam } from '../src/editor/knob-model';
import {
  applyKnobParam,
  countNotesUsingNamedEffect,
  effectOwnerHead,
  knobPercentToParam,
  paramToKnobPercent,
  readKnobParam,
  semitoneToToken,
  tokenToSemitone,
  type KnobWriteContext,
} from '../src/editor/knob-writes';
import { projectPatternModel } from '../src/editor/pattern-editor-model';

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1 duty=50 env=12,down',
  'inst bass type=pulse2 duty=25',
  'effect wob = vib:4,6',
  'pat melody = C4:2 D4 E4 wob F4',
  'seq main = melody',
  'channel 1 => inst lead seq main',
  '',
].join('\n');

function ctxFor(source = SONG, step = 0): KnobWriteContext {
  const ast = parse(source);
  const model = projectPatternModel(source, ast, 'melody');
  return { source, ast, model, stepIndex: step };
}

function knob(pageId: string, knobId: string, kind: Parameters<typeof knobPagesForSelection>[0] = 'pulse-note'): KnobParam {
  const page = knobPagesForSelection(kind, 'gameboy').find((p) => p.id === pageId);
  const knob = page?.knobs.find((k) => k.id === knobId);
  if (!knob) throw new Error(`no knob ${knobId} on ${pageId}`);
  return knob;
}

describe('knob-writes', () => {
  test('pitch round-trips through semitone mapping', () => {
    expect(tokenToSemitone('C4')).toBe(60);
    expect(semitoneToToken(60)).toBe('C4');
    expect(semitoneToToken(61)).toBe('C#4');
    const pitch = knob('NOTE', 'note.pitch');
    expect(paramToKnobPercent(pitch, '60')).toBeCloseTo(((60 - 24) / 72) * 100);
    expect(knobPercentToParam(pitch, paramToKnobPercent(pitch, '67'))).toBe('67');
  });

  test('detent knobs map index <-> percent', () => {
    const wave = knob('VIB', 'vib.waveform');
    expect(knobPercentToParam(wave, 0)).toBe('triangle');
    expect(knobPercentToParam(wave, 100)).toBe('square');
    expect(paramToKnobPercent(wave, 'sine')).toBeCloseTo((1 / 5) * 100);
  });

  test('note pitch knob writes the note token and keeps effects', () => {
    const ctx = ctxFor(SONG, 0);
    const res = applyKnobParam(ctx, knob('NOTE', 'note.pitch'), '62'); // D4
    expect(res.kind).toBe('edit');
    if (res.kind === 'edit') {
      expect(res.result.ok).toBe(true);
      expect(res.result.nextSource).toContain('pat melody = D4 _ D4 E4 wob F4'); // mutated spans expand :N to sustains (existing setStep behaviour)
    }
  });

  test('note length knob grows the span with sustains', () => {
    const ctx = ctxFor(SONG, 0);
    const res = applyKnobParam(ctx, knob('NOTE', 'note.length'), '4');
    expect(res.kind).toBe('edit');
    if (res.kind === 'edit') expect(res.result.nextSource).toContain('C4:4');
    const shrink = applyKnobParam(ctx, knob('NOTE', 'note.length'), '1');
    if (shrink.kind === 'edit') expect(shrink.result.nextSource).toContain('pat melody = C4 . D4 E4 wob F4');
  });

  test('sustain step resolves to its head', () => {
    const ctx = ctxFor(SONG, 1); // second step of C4:2 span
    expect(effectOwnerHead(ctx.model, 1)?.token).toBe('C4');
    const res = applyKnobParam(ctx, knob('NOTE', 'note.pitch'), '64');
    if (res.kind === 'edit') expect(res.result.nextSource).toContain('pat melody = E4 _ D4 E4 wob F4');
  });

  test('instrument knob on a note sets the step marker', () => {
    const ctx = ctxFor(SONG, 2);
    const res = applyKnobParam(ctx, knob('NOTE', 'note.inst'), 'bass');
    if (res.kind === 'edit') {
      expect(res.result.ok).toBe(true);
      expect(res.result.nextSource).toContain('inst bass'); // notes:null writes the persistent inline marker
    } else throw new Error('expected edit');
  });

  test('inline effect knob rewrites the param on this note only', () => {
    const ctx = ctxFor(SONG, 4); // hit step with `wob` preset token
    const vibDepth = knob('VIB', 'vib.depth');
    expect(readKnobParam(ctx, vibDepth)).toBe('4');
    const res = applyKnobParam(ctx, vibDepth, '7', { namedScope: 'note' });
    expect(res.kind).toBe('edit');
    if (res.kind === 'edit') {
      expect(res.result.nextSource).toContain('E4 vib:7,6 F4'); // token inlined on this step
      expect(res.result.nextSource).toContain('effect wob = vib:4,6'); // preset untouched
    }
  });

  test('named effect "all ×N" edits the shared preset once', () => {
    const src = SONG + 'pat extra = C4 wob E4\nseq extra = extra\nchannel 2 => inst bass seq extra\n';
    const ast = parse(src);
    expect(countNotesUsingNamedEffect(ast, 'wob')).toBe(2);
    const ctx: KnobWriteContext = { source: src, ast, model: projectPatternModel(src, ast, 'melody'), stepIndex: 4 };
    const res = applyKnobParam(ctx, knob('VIB', 'vib.depth'), '7', { namedScope: 'all' });
    expect(res.kind).toBe('named-effect-all');
    if (res.kind === 'named-effect-all') {
      expect(res.presetName).toBe('wob');
      expect(res.result.nextSource).toContain('effect wob = vib:7,6');
    }
  });

  test('inline (non-preset) effect param edits via setEffect', () => {
    const src = SONG.replace('E4 wob', 'E4<vib:2,8>'); // inline effect suffix syntax
    const ctx = ctxFor(src, 3); // E4<vib:2,8>
    const res = applyKnobParam(ctx, knob('VIB', 'vib.rate'), '3');
    if (res.kind === 'edit') expect(res.result.nextSource).toContain('vib:2,3');
    else throw new Error('expected edit');
  });

  test('pattern length grows by appending rests; shrink asks for confirmation', () => {
    const ctx = ctxFor(SONG, 0);
    const grow = applyKnobParam(ctx, knob('PATTERN', 'pat.length', 'pattern'), '8'); // 6 steps today (C4:2 = 2)
    expect(grow.kind).toBe('edit');
    if (grow.kind === 'edit') expect(grow.result.nextSource).toContain('pat melody = C4:2 D4 E4 wob F4 . .');

    const shrink = applyKnobParam(ctx, knob('PATTERN', 'pat.length', 'pattern'), '2');
    expect(shrink).toEqual({ kind: 'needs-truncate-confirm', currentLength: 6, nextLength: 2 });
    const confirmed = applyKnobParam(ctx, knob('PATTERN', 'pat.length', 'pattern'), '2', { truncateConfirmed: true });
    if (confirmed.kind === 'edit') expect(confirmed.result.nextSource).toContain('pat melody = C4:2');
  });

  test('pattern instrument knob sets the persistent marker at step 0', () => {
    const ctx = ctxFor(SONG, 0);
    const res = applyKnobParam(ctx, knob('PATTERN', 'pat.inst', 'pattern'), 'bass');
    if (res.kind === 'edit') expect(res.result.nextSource).toContain('inst bass');
    else throw new Error('expected edit');
  });

  test('instrument property knobs return a session patch', () => {
    const ctx = ctxFor(SONG, 0);
    const duty = knob('SOUND', 'inst.duty', 'pulse-instrument');
    const res = applyKnobParam(ctx, duty, '25');
    expect(res).toEqual({ kind: 'instrument', property: 'duty', value: '25' });
  });

  test('rest step has no note target', () => {
    const src = SONG.replace('pat melody = C4:2 D4 E4 wob F4', 'pat melody = . D4 E4 wob F4');
    const ctx = ctxFor(src, 0);
    const res = applyKnobParam(ctx, knob('NOTE', 'note.pitch'), '62');
    expect(res.kind).toBe('no-target');
  });
});
