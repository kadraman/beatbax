jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import { readSongPageModel } from '../src/editor/song-page-model';

const FORM_SONG = `chip gameboy
inst lead type=pulse1
pat a = C4
pat rest = .
section intro { mel = a rest }
form main = intro
channel 1 => inst lead role mel form main
`;

describe('readSongPageModel', () => {
  test('reads sections and the form from a parse AST', () => {
    const model = readSongPageModel(FORM_SONG, parse(FORM_SONG));
    expect(Object.keys(model.sections)).toEqual(['intro']);
    expect(model.sections.intro?.roles.map((role) => role.role)).toEqual(['mel']);
    expect(model.sections.intro?.roles[0]?.items.map((item) => item.name)).toEqual(['a', 'rest']);
    expect(model.sections.intro?.roles[0]?.items.map((item) => item.steps)).toEqual([1, 1]);
    expect(model.roleChannels.mel).toBe(1);
    expect(model.forms.main?.sectionNames).toEqual(['intro']);
  });

  test('recovers sections from source when the event is only a song model', () => {
    const songModel = { channels: [{ id: 1, events: [] }], bpm: 140 };
    const model = readSongPageModel(FORM_SONG, songModel);
    expect(Object.keys(model.sections)).toEqual(['intro']);
    expect(model.forms.main?.sectionNames).toEqual(['intro']);
    expect(model.sections.intro?.roles[0]?.items[0]?.steps).toBe(1);
  });

  test('a classic seq song has no sections', () => {
    const src = 'chip gameboy\npat a = C4\nseq main = a\nchannel 1 => seq main\n';
    expect(readSongPageModel(src, { channels: [] }).sections).toEqual({});
  });

  test('patternCount counts pattern occurrences in seq items (repeats, nested, cycles)', () => {
    const src = [
      'chip gameboy',
      'pat a = C4',
      'pat b = D4',
      'pat c = E4',
      'seq inner = a b',
      'seq outer = inner c*2',
      'seq cyc = cyc a',
      'section intro {',
      '  mel = outer',
      '  harm = inner',
      '  bass = cyc',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    const mel = model.sections.intro?.roles.find((r) => r.role === 'mel');
    const harm = model.sections.intro?.roles.find((r) => r.role === 'harm');
    const bass = model.sections.intro?.roles.find((r) => r.role === 'bass');
    // outer = inner(a,b) + c*2 → 2 + 2 = 4 patterns
    expect(mel?.items[0]?.patternCount).toBe(4);
    expect(mel?.items[0]?.kind).toBe('seq');
    // inner = a,b → 2 patterns
    expect(harm?.items[0]?.patternCount).toBe(2);
    // cyc = cyc(a) → cycle-safe: the recursive cyc contributes 0, a contributes 1
    expect(bass?.items[0]?.patternCount).toBe(1);
  });

  test('patternCount is undefined for pat items', () => {
    const model = readSongPageModel(FORM_SONG, parse(FORM_SONG));
    const item = model.sections.intro?.roles[0]?.items[0];
    expect(item?.kind).toBe('pat');
    expect(item?.patternCount).toBeUndefined();
  });

  test('roleInstruments projects bound instrument names from AST channels', () => {
    const model = readSongPageModel(FORM_SONG, parse(FORM_SONG));
    expect(model.roleInstruments.mel).toBe('lead');
  });

  test('roleInstruments falls back to source regex when AST channels lack inst', () => {
    const src = [
      'chip gameboy',
      'pat a = C4',
      'section intro {',
      '  mel = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    // Pass a song-model-shaped object (no channels array with inst)
    const model = readSongPageModel(src, { channels: [] });
    expect(model.roleInstruments.mel).toBe('lead');
  });

  test('roleInstruments omits unbound roles', () => {
    const src = [
      'chip gameboy',
      'pat a = C4',
      'section intro {',
      '  mel = a',
      '  harm = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    expect(model.roleInstruments.mel).toBe('lead');
    expect(model.roleInstruments.harm).toBeUndefined();
  });
});
