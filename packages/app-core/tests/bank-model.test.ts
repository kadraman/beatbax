jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

// bank-model now consumes instrument-editor-writeback (128 T000 projection),
// which imports the engine root — mocked here like instrument-editor.test.ts
// (the app-core jest resolver maps the root to the ESM dist otherwise).
jest.mock('@beatbax/engine', () => ({
  serializeInstrument: (name: string) => `inst ${name}`,
}));

import { parse } from '@beatbax/engine/parser';
import { buildBankModel, collectPatternSilence, resolveBankAst } from '../src/editor/bank-model';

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

  test('collectPatternSilence maps every authored pattern to silence + length (FR-009 source for grid/step editor)', () => {
    const ast = parse(CLASSIC_NESTED);
    const info = collectPatternSilence(CLASSIC_NESTED, ast);
    expect(info.get('a')).toEqual({ silence: false, lengthSteps: 2 });
    expect(info.get('rest')).toEqual({ silence: true, lengthSteps: 2 });
    expect(info.get('hold')).toEqual({ silence: false, lengthSteps: 2 }); // sustain-only is NOT silence
    expect(info.get('empty')).toEqual({ silence: true, lengthSteps: 1 });
    expect(info.get('lonely')).toEqual({ silence: false, lengthSteps: 1 });
    expect(collectPatternSilence(CLASSIC_NESTED, null).size).toBe(0);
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

  test('resolveBankAst reparses when the event only carries a song model', () => {
    const songModel = { channels: [{ id: 1, events: [] }] };
    const ast = resolveBankAst(CLASSIC_NESTED, songModel);
    const model = buildBankModel(CLASSIC_NESTED, ast);
    expect(model.patterns.map((entry) => entry.name)).toEqual(expect.arrayContaining(['a', 'rest']));
    expect(model.sequences.map((entry) => entry.name)).toEqual(expect.arrayContaining(['inner', 'outer']));
  });

  test('resolveBankAst keeps a real parse AST and returns null for an empty source', () => {
    const ast = parse(CLASSIC_NESTED);
    expect(resolveBankAst(CLASSIC_NESTED, ast)).toBe(ast);
    expect(resolveBankAst('', { channels: [] })).toBeNull();
    expect(buildBankModel('pat a = C4', null)).toEqual({ patterns: [], sequences: [], instruments: [] });
  });
});

describe('buildBankModel instruments group (spec 131 instrument scope)', () => {
  const SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'inst bass type=wave',
    'inst unused1 type=noise',
    'pat a = C4 inst lead E4',
    'channel 1 => inst lead seq a',
    'channel 2 => inst bass seq a',
    '',
  ].join('\n');

  test('lists every inst with type, usage and first bound channel', () => {
    const model = buildBankModel(SONG, parse(SONG));
    const byName = (n: string) => model.instruments.find((e) => e.name === n)!;
    expect(model.instruments.map((e) => e.name)).toEqual(['bass', 'lead', 'unused1']);
    // lead: 1 channel ref + 1 inline INS marker in pat a.
    expect(byName('lead')).toMatchObject({ type: 'pulse1', usageCount: 2, channelId: 1, imported: false });
    expect(byName('bass')).toMatchObject({ type: 'wave', usageCount: 1, channelId: 2, imported: false });
    expect(byName('unused1')).toMatchObject({ type: 'noise', usageCount: 0, channelId: null, imported: false });
  });

  test('marks instruments absent from the local source as imported (read-only)', () => {
    const ast = parse(SONG) as unknown as Record<string, unknown>;
    const resolved = {
      ...ast,
      insts: { ...(ast.insts as Record<string, unknown>), remote: { type: 'pulse2' } },
    };
    const model = buildBankModel(SONG, resolved as never);
    const remote = model.instruments.find((e) => e.name === 'remote')!;
    expect(remote.imported).toBe(true);
    expect(remote.usageCount).toBe(0);
    expect(remote.channelId).toBeNull();
  });

  test('songs without instruments yield an empty instruments group', () => {
    const src = 'chip gameboy\npat a = C4\n';
    expect(buildBankModel(src, parse(src)).instruments).toEqual([]);
    expect(buildBankModel('', null).instruments).toEqual([]);
  });
});
