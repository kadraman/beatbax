jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  clonePatternSlot,
  deleteItem,
  duplicateItem,
  insertSequenceItem,
  inspectSequenceTarget,
  moveItem,
  swapSequenceItem,
} from '../src/editor/sequence-editor-writeback.js';

describe('sequence-editor-writeback', () => {
  test('reorders, duplicates, and deletes classic seq items while preserving modifiers', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'pat b = E4 F4',
      'seq main = a b:oct(-1) a',
      'channel 1 => inst lead seq main',
      'channel 2 => inst lead seq main',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'main' });
    expect(model.readOnly).toBe(false);
    expect(model.isCompact).toBe(false);
    expect(model.sharedConsumers).toEqual([1, 2]);
    expect(model.items).toEqual([
      { name: 'a', modifiers: [] },
      { name: 'b', modifiers: ['oct(-1)'] },
      { name: 'a', modifiers: [] },
    ]);

    const moved = moveItem(src, model, 1, 0);
    expect(moved.ok).toBe(true);
    expect(moved.requiresFlattenConfirm).toBe(false);
    expect(moved.nextSource).toContain('seq main = b:oct(-1) a a');

    const dup = duplicateItem(src, model, 1);
    expect(dup.nextSource).toContain('seq main = a b:oct(-1) b:oct(-1) a');

    const del = deleteItem(src, model, 0);
    expect(del.nextSource).toContain('seq main = b:oct(-1) a');

    const oneLeft = inspectSequenceTarget(del.nextSource, parse(del.nextSource), { kind: 'seq', seqName: 'main' });
    const cleared = deleteItem(del.nextSource, oneLeft, 0);
    expect(cleared.ok).toBe(true);
    expect(cleared.nextSource).toContain('seq main = a');
    const last = inspectSequenceTarget(cleared.nextSource, parse(cleared.nextSource), { kind: 'seq', seqName: 'main' });
    const refused = deleteItem(cleared.nextSource, last, 0);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toMatch(/last item/i);
    expect(refused.nextSource).toBe(cleared.nextSource);
  });

  test('flags compact seq RHS for flatten confirm and expands on edit', () => {
    const src = [
      'pat a = C4 D4',
      'pat b = E4 F4',
      'seq hook = a*2 b',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'hook' });
    expect(model.isCompact).toBe(true);
    expect(model.items.map((i) => i.name)).toEqual(['a', 'a', 'b']);

    const res = moveItem(src, model, 2, 0);
    expect(res.ok).toBe(true);
    expect(res.requiresFlattenConfirm).toBe(true);
    expect(res.nextSource).toContain('seq hook = b a a');
  });

  test('rewrites channel clause while preserving inst, speed, and lock', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'pat b = E4 F4',
      'channel 1 => inst lead speed 2 seq a b',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'channel', channelId: 1 });
    expect(model.readOnly).toBe(false);
    const res = moveItem(src, model, 1, 0);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst lead speed 2 seq b a');
  });

  test('expands spaced channel repeats before exposing editable slots', () => {
    const cases: Array<{ rhs: string; names: string[] }> = [
      { rhs: 'lead_seq*3', names: ['lead_seq', 'lead_seq', 'lead_seq'] },
      { rhs: 'lead_seq * 3', names: ['lead_seq', 'lead_seq', 'lead_seq'] },
      { rhs: 'lead_seq *3', names: ['lead_seq', 'lead_seq', 'lead_seq'] },
      { rhs: 'lead_seq* 3', names: ['lead_seq', 'lead_seq', 'lead_seq'] },
    ];
    for (const { rhs, names } of cases) {
      const src = [
        'pat lead_seq = C4 D4',
        `channel 1 => seq ${rhs}`,
      ].join('\n');
      const ast = parse(src);
      const model = inspectSequenceTarget(src, ast, { kind: 'channel', channelId: 1 });
      expect(model.readOnly).toBe(false);
      expect(model.isCompact).toBe(true);
      expect(model.items.map((i) => i.name)).toEqual(names);

      const dup = duplicateItem(src, model, 0);
      expect(dup.ok).toBe(true);
      expect(dup.nextSource).toContain('channel 1 => seq lead_seq lead_seq lead_seq lead_seq');
    }
  });

  test('keeps cat(), missing/composition seqs, and channel auto read-only', () => {
    const src = [
      'pat a = C4 D4',
      'pat b = E4 F4',
      'seq combined = cat(a, b)',
      'section intro use a',
      'form main = intro',
      'channel auto => form main',
    ].join('\n');

    const ast = parse(src);
    const catModel = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'combined' });
    expect(catModel.readOnly).toBe(true);
    expect(moveItem(src, catModel, 0, 1).ok).toBe(false);

    const autoModel = inspectSequenceTarget(src, ast, { kind: 'channel', channelId: 1 });
    expect(autoModel.readOnly).toBe(true);
    expect(deleteItem(src, autoModel, 0).ok).toBe(false);
  });

  test('clonePatternSlot forks one slot into a new pat and preserves modifiers', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat melody_pat = C5 E5 G5 C6',
      'seq lead_seq = melody_pat melody_pat:oct(-1) melody_pat',
      'channel 1 => inst lead seq lead_seq',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'lead_seq' });
    const res = clonePatternSlot(src, model, 1);
    expect(res.ok).toBe(true);
    expect(res.newPatternName).toBe('melody2_pat');
    expect(res.requiresFlattenConfirm).toBe(false);
    expect(res.nextSource).toContain('pat melody2_pat = C5 E5 G5 C6');
    expect(res.nextSource).toContain('seq lead_seq = melody_pat melody2_pat:oct(-1) melody_pat');
    expect(res.nextSource.match(/pat melody_pat =/g)?.length).toBe(1);
    // New pat sits with other pats, before seq / channel — not at EOF.
    expect(res.nextSource).toMatch(
      /pat melody_pat = C5 E5 G5 C6\npat melody2_pat = C5 E5 G5 C6\nseq lead_seq =/,
    );
  });

  test('clonePatternSlot on compact seq sets flatten confirm and renames only the targeted pass', () => {
    const src = [
      'pat bass_pat = C2 G2',
      'seq bass_seq = bass_pat*4',
      'channel 1 => seq bass_seq',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'bass_seq' });
    expect(model.isCompact).toBe(true);
    expect(model.items.map((i) => i.name)).toEqual(['bass_pat', 'bass_pat', 'bass_pat', 'bass_pat']);

    const res = clonePatternSlot(src, model, 3);
    expect(res.ok).toBe(true);
    expect(res.newPatternName).toBe('bass2_pat');
    expect(res.requiresFlattenConfirm).toBe(true);
    expect(res.nextSource).toContain('pat bass2_pat = C2 G2');
    expect(res.nextSource).toContain('seq bass_seq = bass_pat bass_pat bass_pat bass2_pat');
    expect(res.nextSource).toMatch(/pat bass_pat = C2 G2\npat bass2_pat = C2 G2\nseq bass_seq =/);
  });

  test('clonePatternSlot rewrites a channel pat list slot', () => {
    const src = [
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'channel 1 => inst lead seq a a',
    ].join('\n');

    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'channel', channelId: 1 });
    const res = clonePatternSlot(src, model, 1);
    expect(res.ok).toBe(true);
    expect(res.newPatternName).toBe('a_pat');
    expect(res.nextSource).toContain('pat a_pat = C4 D4');
    expect(res.nextSource).toContain('channel 1 => inst lead seq a a_pat');
    expect(res.nextSource).toMatch(/pat a = C4 D4\npat a_pat = C4 D4\nchannel 1 =>/);
  });

  test('swapSequenceItem replaces one slot name and keeps modifiers', () => {
    const src = [
      'pat a = C4 D4',
      'pat b = E4 F4',
      'pat c = G4 A4',
      'seq main = a b:oct(-1) a',
      'channel 1 => seq main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'main' });
    const res = swapSequenceItem(src, model, 1, 'c');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq main = a c:oct(-1) a');
  });

  test('insertSequenceItem inserts after the selected index or at the end', () => {
    const src = [
      'pat a = C4 D4',
      'pat b = E4 F4',
      'pat unused = G4',
      'seq main = a b',
      'channel 1 => seq main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'main' });
    const afterFirst = insertSequenceItem(src, model, 'unused', 0);
    expect(afterFirst.ok).toBe(true);
    expect(afterFirst.nextSource).toContain('seq main = a unused b');

    const atEnd = insertSequenceItem(src, model, 'unused', null);
    expect(atEnd.ok).toBe(true);
    expect(atEnd.nextSource).toContain('seq main = a b unused');
  });

  test('swapSequenceItem rejects undefined pattern names', () => {
    const src = [
      'pat a = C4',
      'seq main = a',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSequenceTarget(src, ast, { kind: 'seq', seqName: 'main' });
    const res = swapSequenceItem(src, model, 0, 'missing');
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/not defined/i);
  });
});
