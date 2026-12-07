jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  transferSequenceItem,
  copySequenceItem,
  groupSequenceItems,
} from '../src/editor/arrangement-transaction';

const SRC = `chip gameboy
inst lead type=pulse1
pat a = C4 D4
pat b = E4 F4
pat c = G4 A4
seq one = a b:oct(-1) c
seq two = c a
channel 1 => inst lead seq one
channel 2 => inst lead seq two
`;

describe('arrangement transactions', () => {
  test('transferSequenceItem moves one item across targets preserving modifiers', () => {
    const ast = parse(SRC);
    const res = transferSequenceItem(
      SRC, ast, { kind: 'seq', seqName: 'one' }, 1, { kind: 'seq', seqName: 'two' }, 0,
    );
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq one = a c');
    expect(res.nextSource).toContain('seq two = c b:oct(-1) a');
    expect(parse(res.nextSource)).toBeTruthy();
  });

  test('transferSequenceItem refuses to empty the source sequence', () => {
    const src = `chip gameboy
pat a = C4
seq one = a
seq two = a
channel 1 => inst lead seq one
channel 2 => inst lead seq two
`;
    const res = transferSequenceItem(src, parse(src), { kind: 'seq', seqName: 'one' }, 0, { kind: 'seq', seqName: 'two' }, 0);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/last item/);
  });

  test('copySequenceItem inserts a linked duplicate preserving modifiers', () => {
    const ast = parse(SRC);
    const res = copySequenceItem(SRC, ast, { kind: 'seq', seqName: 'one' }, 1, { kind: 'seq', seqName: 'two' }, 1);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq two = c a b:oct(-1)');
  });

  test('groupSequenceItems replaces a contiguous range with a new seq', () => {
    const ast = parse(SRC);
    const res = groupSequenceItems(SRC, ast, { kind: 'seq', seqName: 'one' }, 0, 2, 'phrase');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq phrase = a b:oct(-1)');
    expect(res.nextSource).toContain('seq one = phrase c');
    const reparsed = parse(res.nextSource);
    expect(reparsed.seqs.phrase).toEqual(['a', 'b:oct(-1)']);
  });
});
