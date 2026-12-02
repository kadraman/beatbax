import { parse } from '@beatbax/engine/parser';
import { pickTrackerParseAst } from '../src/renderer/src/lib/tracker-parse-ast';
import { findPatNameAtPosition } from '../src/renderer/src/lib/tracker-caret';

describe('pickTrackerParseAst', () => {
  const source = 'pat melody = C4 D4 E4 .\n';

  it('returns the parse AST that carries patternEvents', () => {
    const ast = parse(source);
    expect(pickTrackerParseAst({ ast })).toBe(ast);
  });

  it('prefers resolvedAst when it carries patternEvents', () => {
    const ast = parse(source);
    const resolvedAst = parse(source);
    expect(pickTrackerParseAst({ ast, resolvedAst })).toBe(resolvedAst);
  });

  it('ignores a playback SongModel (no patternEvents) and falls back to the layout AST', () => {
    const songModel = { chip: 'gameboy', channels: [{ id: 1, events: [] }] };
    const layoutAst = parse(source);
    expect(pickTrackerParseAst({ ast: songModel, layoutAst })).toBe(layoutAst);
  });

  it('returns null when only a SongModel was emitted so the last good model is kept', () => {
    const songModel = { chip: 'gameboy', channels: [{ id: 1, events: [] }] };
    expect(pickTrackerParseAst({ ast: songModel })).toBeNull();
    expect(pickTrackerParseAst({})).toBeNull();
  });
});

describe('findPatNameAtPosition', () => {
  const source = [
    'pat a = C4 D4',
    'pat b = E4 F4',
    'seq s = a b',
  ].join('\n');

  it('finds the pat statement containing the caret', () => {
    expect(findPatNameAtPosition(source, 1, 8)).toBe('a');
    expect(findPatNameAtPosition(source, 2, 1)).toBe('b');
    expect(findPatNameAtPosition(source, 2, 14)).toBe('b');
  });

  it('returns null outside pat statements', () => {
    expect(findPatNameAtPosition(source, 3, 3)).toBeNull();
  });

  it('returns null when the source does not parse', () => {
    expect(findPatNameAtPosition('pat =', 1, 2)).toBeNull();
  });
});
