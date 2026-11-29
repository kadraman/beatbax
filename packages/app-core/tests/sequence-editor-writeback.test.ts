jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  deleteItem,
  duplicateItem,
  inspectSequenceTarget,
  moveItem,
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
});
