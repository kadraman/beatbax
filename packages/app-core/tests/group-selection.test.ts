jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';

import { VisualSelection } from '../src/editor/visual-selection';
import {
  groupSelectedBlocksIntoSequence,
  seqReferences,
  type LaneBlockSelection,
} from '../src/editor/group-selection';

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

const SECTION_SRC = `chip gameboy
inst lead type=pulse1
inst bass type=wave
pat mel_a = C5 E5
pat mel_b = G5 C6
pat bass_a = C2 G2
seq mel_seq = mel_a mel_b
section intro {
  mel = mel_a mel_b:oct(-1)
  bass = bass_a
}
form main = intro
channel 1 => inst lead role mel form main
channel 2 => inst bass role bass form main
`;

/** Build a VisualSelection from a contiguous ascending index list. */
function selectionOf(...indices: number[]): VisualSelection {
  const sel = new VisualSelection();
  if (indices.length > 0) {
    sel.select(indices[0]!);
    for (let i = 1; i < indices.length; i++) sel.extend(indices[i]!);
  }
  return sel;
}

function lane(target: LaneBlockSelection['target'], sel: VisualSelection): LaneBlockSelection {
  return { target, selection: sel };
}

describe('groupSelectedBlocksIntoSequence (117 T022)', () => {
  test('groups a contiguous selection in a seq lane into a new seq, preserving modifiers', () => {
    const ast = parse(SRC);
    const res = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ]);
    expect(res.ok).toBe(true);
    expect(res.newSeqName).toBe('group');
    expect(res.nextSource).toContain('seq group = a b:oct(-1)');
    expect(res.nextSource).toContain('seq one = group c');
    const reparsed = parse(res.nextSource);
    expect(reparsed.seqs.group).toEqual(['a', 'b:oct(-1)']);
  });

  test('honours an explicit new name and refuses taken or invalid names', () => {
    const ast = parse(SRC);
    const named = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ], 'phrase');
    expect(named.ok).toBe(true);
    expect(named.newSeqName).toBe('phrase');
    expect(named.nextSource).toContain('seq phrase = a b:oct(-1)');
    expect(named.nextSource).toContain('seq one = phrase c');

    const takenSeq = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ], 'two');
    expect(takenSeq.ok).toBe(false);
    expect(takenSeq.reason).toMatch(/already exists/);

    const takenPat = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ], 'a');
    expect(takenPat.ok).toBe(false);
    expect(takenPat.reason).toMatch(/already exists/);

    const invalid = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ], '9bad');
    expect(invalid.ok).toBe(false);
    expect(invalid.reason).toMatch(/letter or underscore/);
  });

  test('groups a contiguous selection in a channel lane', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = D4
pat c = E4
channel 3 => inst lead pat a b c
`;
    const res = groupSelectedBlocksIntoSequence(src, parse(src), [
      lane({ kind: 'channel', channelId: 3 }, selectionOf(0, 2)),
    ]);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 3 => inst lead pat group');
    expect(res.nextSource).toContain('seq group = a b c');
    expect(parse(res.nextSource)).toBeTruthy();
  });

  test('groups a contiguous selection in a Song-page section role lane', () => {
    const ast = parse(SECTION_SRC);
    const res = groupSelectedBlocksIntoSequence(SECTION_SRC, ast, [
      lane({ kind: 'role', sectionName: 'intro', role: 'mel' }, selectionOf(0, 1)),
    ]);
    expect(res.ok).toBe(true);
    expect(res.newSeqName).toBe('group');
    expect(res.nextSource).toContain('seq group = mel_a mel_b:oct(-1)');
    expect(res.nextSource).toContain('mel = group');
    expect(res.nextSource).toContain('bass = bass_a');
    const reparsed = parse(res.nextSource);
    expect(reparsed.sections?.intro?.roles.find((r) => r.role === 'mel')?.items.map((i) => i.name)).toEqual(['group']);
  });

  test('refuses cross-lane grouping with an explanation', () => {
    const ast = parse(SRC);
    const res = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
      lane({ kind: 'seq', seqName: 'two' }, selectionOf(0, 1)),
    ]);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/one lane/);
    expect(res.reason).toMatch(/2 lanes/);
    expect(res.nextSource).toBe(SRC);
  });

  test('refuses a non-contiguous or single-item selection', () => {
    const ast = parse(SRC);
    const gap = new VisualSelection();
    gap.select(0);
    gap.toggle(2);
    const nonContiguous = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, gap),
    ]);
    expect(nonContiguous.ok).toBe(false);
    expect(nonContiguous.reason).toMatch(/contiguous/);

    const single = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(1)),
    ]);
    expect(single.ok).toBe(false);
    expect(single.reason).toMatch(/at least two/);
  });

  test('refuses an empty selection and out-of-range indices', () => {
    const ast = parse(SRC);
    const empty = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, new VisualSelection()),
    ]);
    expect(empty.ok).toBe(false);
    expect(empty.reason).toMatch(/Select at least two/);

    const outOfRange = groupSelectedBlocksIntoSequence(SRC, ast, [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 5)),
    ]);
    expect(outOfRange.ok).toBe(false);
    expect(outOfRange.reason).toMatch(/out of range/);
  });

  test('refuses grouping that would create a self-reference cycle', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = D4
seq one = a one b
channel 1 => inst lead seq one
`;
    const res = groupSelectedBlocksIntoSequence(src, parse(src), [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 2)),
    ]);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/cycle/);
    expect(res.reason).toContain('one');
  });

  test('refuses grouping that would create a transitive cycle', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = D4
seq one = a two
seq two = one b
channel 1 => inst lead seq one
`;
    const res = groupSelectedBlocksIntoSequence(src, parse(src), [
      lane({ kind: 'seq', seqName: 'one' }, selectionOf(0, 1)),
    ]);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/cycle/);
    expect(res.reason).toContain('two');
  });

  test('refuses read-only lanes (cat composition)', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = D4
seq combined = cat(a, b)
channel 1 => inst lead seq combo
`;
    const res = groupSelectedBlocksIntoSequence(src, parse(src), [
      lane({ kind: 'seq', seqName: 'combined' }, selectionOf(0, 1)),
    ]);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/cat\(\)/);
  });
});

describe('seqReferences', () => {
  test('detects direct, transitive and absent references', () => {
    const src = `chip gameboy
pat a = C4
seq one = a two
seq two = three
seq three = a
seq solo = a
`;
    const ast = parse(src);
    expect(seqReferences(ast, 'one', 'one')).toBe(true);
    expect(seqReferences(ast, 'one', 'three')).toBe(true);
    expect(seqReferences(ast, 'two', 'one')).toBe(false);
    expect(seqReferences(ast, 'solo', 'three')).toBe(false);
  });
});
