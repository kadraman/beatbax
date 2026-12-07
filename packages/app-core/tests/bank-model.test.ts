jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import { buildBankModel } from '../src/editor/bank-model';

const CLASSIC_NESTED = `chip gameboy
inst lead type=pulse1
pat a = C4 D4
pat rest = . .
pat hold = C4 _
pat empty = .
pat lonely = E4
seq inner = a rest
seq outer = inner*2
channel 1 => inst lead seq outer
`;

describe('buildBankModel', () => {
  test('counts nested sequence and pattern occurrences from the channel timeline', () => {
    const ast = parse(CLASSIC_NESTED);
    const model = buildBankModel(CLASSIC_NESTED, ast);

    const pat = (name: string) => model.patterns.find((entry) => entry.name === name)!;
    expect(pat('a').usageCount).toBe(2);
    expect(pat('rest').usageCount).toBe(2);
    expect(pat('hold').usageCount).toBe(0);
    expect(pat('lonely').usageCount).toBe(0);

    const seq = (name: string) => model.sequences.find((entry) => entry.name === name)!;
    expect(seq('outer').usageCount).toBe(1);
    expect(seq('inner').usageCount).toBe(2);
    expect(seq('outer').generated).toBe(false);
  });

  test('silence is only all-rest patterns; sustain-only and empty patterns are not silence', () => {
    const ast = parse(CLASSIC_NESTED);
    const model = buildBankModel(CLASSIC_NESTED, ast);
    const pat = (name: string) => model.patterns.find((entry) => entry.name === name)!;
    expect(pat('rest').silence).toBe(true);
    expect(pat('rest').lengthSteps).toBe(2);
    expect(pat('hold').silence).toBe(false);
    expect(pat('hold').lengthSteps).toBe(2);
    expect(pat('empty').silence).toBe(true);
    expect(pat('empty').lengthSteps).toBe(1);
  });

  test('generated section role sequences are read-only and tagged', () => {
    const src = `chip gameboy
inst lead type=pulse1
pat a = C4
section intro { mel = a }
form main = intro > intro
channel 1 => inst lead role mel form main
`;
    const ast = parse(src);
    const model = buildBankModel(src, ast);
    const introMel = model.sequences.find((entry) => entry.name === 'intro_mel');
    expect(introMel).toBeDefined();
    expect(introMel!.generated).toBe(true);
    expect(introMel!.readOnly).toBe(true);
    expect(introMel!.usageCount).toBe(2);
    expect(model.patterns.find((entry) => entry.name === 'a')!.usageCount).toBe(2);
  });

  test('a self-referencing sequence terminates with a bounded count', () => {
    const src = `chip gameboy
pat a = C4
seq loop = loop a
channel 1 => inst lead seq loop
`;
    const ast = parse(src);
    const model = buildBankModel(src, ast);
    const loop = model.sequences.find((entry) => entry.name === 'loop')!;
    expect(loop.usageCount).toBe(1);
    expect(model.patterns.find((entry) => entry.name === 'a')!.usageCount).toBe(1);
  });
});
