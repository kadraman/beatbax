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

  // ── Spec 133 decision 14: channel-keyed projections ──────────────────

  test('channelInstruments maps channel id to bound instrument name', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst drum type=noise',
      'pat a = C4',
      'section intro { mel = a }',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
      'channel 4 => inst drum',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    expect(model.channelInstruments[1]).toBe('lead');
    expect(model.channelInstruments[4]).toBe('drum');
    expect(model.channelInstruments[2]).toBeUndefined();
  });

  test('channelInstruments falls back to source regex when AST has no channels array', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section intro { mel = a }',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const model = readSongPageModel(src, { channels: [] });
    expect(model.channelInstruments[1]).toBe('lead');
  });

  test('channelRoles maps channel id to bound role name (inverse of roleChannels)', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'section intro {',
      '  mel = a',
      '  bass = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
      'channel 2 => inst lead role bass form main',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    expect(model.channelRoles[1]).toBe('mel');
    expect(model.channelRoles[2]).toBe('bass');
    expect(model.channelRoles[3]).toBeUndefined();
    // Inverse consistency with roleChannels
    expect(model.roleChannels[model.channelRoles[1]!]).toBe(1);
    expect(model.roleChannels[model.channelRoles[2]!]).toBe(2);
  });

  test('instrumentNames lists all authored instrument names sorted', () => {
    const src = [
      'chip gameboy',
      'inst zebra type=pulse1',
      'inst alpha type=wave',
      'inst mid type=noise',
      'pat a = C4',
      'section intro { mel = a }',
      'form main = intro',
      'channel 1 => inst alpha role mel form main',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    expect(model.instrumentNames).toEqual(['alpha', 'mid', 'zebra']);
  });

  test('instrumentNames is empty when no instruments are defined', () => {
    const src = [
      'chip gameboy',
      'pat a = C4',
      'section intro { mel = a }',
      'form main = intro',
    ].join('\n');
    const model = readSongPageModel(src, parse(src));
    expect(model.instrumentNames).toEqual([]);
  });
});
