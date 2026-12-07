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
    expect(res.nextSource).toContain('seq beat = kick  kick');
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
