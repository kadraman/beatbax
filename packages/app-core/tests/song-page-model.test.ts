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
});
