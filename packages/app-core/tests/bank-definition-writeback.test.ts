jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import { renameDefinition, duplicateDefinition, deleteDefinition } from '../src/editor/bank-definition-writeback';

const SRC = `chip gameboy
inst lead type=pulse1
pat kick = C3 D3
pat snare = C4
seq beat = kick snare kick
seq fill = kick*2
channel 1 => inst lead seq beat fill
`;

describe('bank definition writebacks', () => {
  test('renameDefinition rewrites nested, channel and compact references but not bodies', () => {
    const ast = parse(SRC);
    const res = renameDefinition(SRC, ast, 'pat', 'kick', 'drum');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('pat drum = C3 D3');
    expect(res.nextSource).toContain('seq beat = drum snare drum');
    expect(res.nextSource).toContain('seq fill = drum*2');
    expect(res.nextSource).toContain('channel 1 => inst lead seq beat fill');
    expect(res.nextSource).not.toContain('seq beat = kick');
    // The renamed pattern still parses and keeps its note body.
    expect(parse(res.nextSource).pats.drum).toEqual(['C3', 'D3']);
  });

  test('renameDefinition refuses a duplicate name', () => {
    const ast = parse(SRC);
    const res = renameDefinition(SRC, ast, 'pat', 'kick', 'snare');
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/already exists/);
    expect(res.nextSource).toBe(SRC);
  });

  test('duplicateDefinition copies an unused pattern and sequence definition', () => {
    const ast = parse(SRC);
    const pat = duplicateDefinition(SRC, ast, 'pat', 'kick');
    expect(pat.ok).toBe(true);
    expect(pat.nextSource).toContain('pat kick_pat = C3 D3');
    expect(parse(pat.nextSource).pats.kick_pat).toEqual(['C3', 'D3']);

    const seq = duplicateDefinition(SRC, ast, 'seq', 'beat');
    expect(seq.ok).toBe(true);
    expect(seq.nextSource).toMatch(/seq beat2 = kick snare kick\n/);
  });

  test('deleteDefinition removes the definition and references', () => {
    const ast = parse(SRC);
    const res = deleteDefinition(SRC, ast, 'pat', 'snare');
    expect(res.ok).toBe(true);
    expect(res.nextSource).not.toContain('pat snare');
    expect(res.nextSource).toContain('seq beat = kick kick');
    expect(parse(res.nextSource).pats.snare).toBeUndefined();
  });

  test('deleteDefinition refuses to leave a channel or sequence empty', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat only = C4
seq solo = only
channel 1 => inst lead seq only
`;
    const ast = parse(src);
    const res = deleteDefinition(src, ast, 'pat', 'only');
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/channel 1|seq 'solo'/);
    expect(res.nextSource).toBe(src);
  });
});

describe('review #290: token-exact reference matching', () => {
  const TRICKY = `chip gameboy
inst lead type=pulse1
inst a type=pulse1
pat a = C4
pat bass-a = D4
pat b = E4
seq main = a:oct(-1)*2 b:inst(a) bass-a
channel 1 => inst lead seq main
channel 2 => inst lead pat a bass-a b:inst(a)
`;

  test('renameDefinition matches only base reference names, not hyphenated names or modifier args', () => {
    const ast = parse(TRICKY);
    const res = renameDefinition(TRICKY, ast, 'pat', 'a', 'hit');
    expect(res.ok).toBe(true);
    // Definition renamed.
    expect(res.nextSource).toContain('pat hit = C4');
    // Base references renamed, including with modifiers/repeats.
    expect(res.nextSource).toContain('seq main = hit:oct(-1)*2 b:inst(a) bass-a');
    expect(res.nextSource).toContain('channel 2 => inst lead pat hit bass-a b:inst(a)');
    // Hyphenated sibling and the instrument argument of inst(a) are untouched.
    expect(res.nextSource).toContain('pat bass-a = D4');
    expect(res.nextSource).toContain('inst a type=pulse1');
    expect(parse(res.nextSource).pats.hit).toEqual(['C4']);
  });

  test('deleteDefinition removes the whole item (modifiers, repeat) and validates the result', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = E4
seq main = a:oct(-1)*2 b
channel 1 => inst lead seq main
`;
    const ast = parse(src);
    const res = deleteDefinition(src, ast, 'pat', 'a');
    expect(res.ok).toBe(true);
    expect(res.nextSource).not.toContain('pat a =');
    expect(res.nextSource).toContain('seq main = b');
    expect(res.nextSource).not.toMatch(/:oct\(-1\)\*2/);
    expect(parse(res.nextSource).seqs.main).toEqual(['b']);
  });

  test('deleteDefinition removes a middle channel item without orphaned modifiers', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
pat b = E4
pat c = G4
channel 1 => inst lead pat a:oct(-1) b c
channel 2 => inst lead seq a b
`;
    const ast = parse(src);
    const res = deleteDefinition(src, ast, 'pat', 'b');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst lead pat a:oct(-1) c');
    expect(res.nextSource).toContain('channel 2 => inst lead seq a');
    expect(parse(res.nextSource)).toBeTruthy();
  });
});
