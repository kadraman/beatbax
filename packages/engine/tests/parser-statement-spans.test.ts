import { listStatementSpans } from '../src/parser/index.js';

describe('listStatementSpans', () => {
  test('lists pat, shorthand pat, declaration-modified pat, seq, channel, and channel auto spans', () => {
    const src = [
      'chip gameboy',
      'pat melody = C4 D4 E4 .',
      'bass = (C2 G2)*2',
      'pat bass_mod:oct(-1) = C3 D3',
      'seq main_seq = melody bass*2',
      'seq combined = cat(melody, bass)',
      'channel 1 => inst lead seq main_seq',
      'channel auto => form song_form',
    ].join('\n');

    const spans = listStatementSpans(src);
    expect(spans.map((s) => s.kind)).toEqual([
      'pat',
      'pat',
      'pat',
      'seq',
      'seq',
      'channel',
      'channel-auto',
    ]);

    expect(spans[0]).toMatchObject({
      kind: 'pat',
      name: 'melody',
      hasDeclarationModifier: false,
      shorthand: false,
      loc: { start: { line: 2, column: 1 } },
    });
    expect(spans[1]).toMatchObject({
      kind: 'pat',
      name: 'bass',
      hasDeclarationModifier: false,
      shorthand: true,
      loc: { start: { line: 3, column: 1 } },
    });
    expect(spans[2]).toMatchObject({
      kind: 'pat',
      name: 'bass_mod',
      hasDeclarationModifier: true,
      shorthand: false,
      loc: { start: { line: 4, column: 1 } },
    });
    expect(spans[3]).toMatchObject({
      kind: 'seq',
      name: 'main_seq',
      isCat: false,
      loc: { start: { line: 5, column: 1 } },
    });
    expect(spans[4]).toMatchObject({
      kind: 'seq',
      name: 'combined',
      isCat: true,
      loc: { start: { line: 6, column: 1 } },
    });
    expect(spans[5]).toMatchObject({
      kind: 'channel',
      channel: 1,
      loc: { start: { line: 7, column: 1 } },
    });
    expect(spans[6]).toMatchObject({
      kind: 'channel-auto',
      loc: { start: { line: 8, column: 1 } },
    });
  });

  test('returns empty array on unparseable source', () => {
    expect(listStatementSpans('pat =')).toEqual([]);
  });
});
