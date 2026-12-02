jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  createPatternOnChannel,
  listNewPatternChannels,
  suggestPatternName,
} from '../src/editor/tracker-new-pattern.js';

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1',
  'inst bass type=pulse2',
  'pat lead_pat = C4 D4',
  'pat phrase_a = E4 F4',
  'pat phrase_b = G4 A4',
  'pat bass_pat = C2',
  'seq lead_seq = lead_pat*2',
  'seq harm_seq = phrase_a phrase_b',
  'seq bass_seq = bass_pat',
  'channel 1 => inst lead seq lead_seq',
  'channel 2 => inst harm seq harm_seq',
  'channel 3 => inst bass seq bass_seq',
].join('\n');

describe('tracker-new-pattern', () => {
  test('suggests stem_pat, then stem2_pat when that name exists', () => {
    expect(suggestPatternName('lead', [])).toBe('lead_pat');
    expect(suggestPatternName('lead', ['lead_pat'])).toBe('lead2_pat');
    expect(suggestPatternName('lead', ['lead_pat', 'lead2_pat'])).toBe('lead3_pat');
  });

  test('size-based fallback keeps searching until the name is free', () => {
    const existing = ['lead_pat', ...Array.from({ length: 998 }, (_, i) => `lead${i + 2}_pat`), 'lead_1000_pat'];
    expect(existing).toHaveLength(1000);
    expect(suggestPatternName('lead', existing)).toBe('lead_1001_pat');
    expect(existing.includes(suggestPatternName('lead', existing))).toBe(false);
  });

  test('suggests a name from the channel patterns and instrument', () => {
    const ast = parse(SONG);
    const channels = listNewPatternChannels(SONG, ast);
    expect(channels.map((channel) => [channel.id, channel.label, channel.suggestedName])).toEqual([
      [1, '1 · lead', 'lead2_pat'],
      [2, '2 · harm', 'phrase_pat'],
      [3, '3 · bass', 'bass2_pat'],
    ]);
  });

  test('appends the pattern and places it on the channel sequence without expanding repeats', () => {
    const ast = parse(SONG);
    const res = createPatternOnChannel(SONG, ast, 'lead2_pat', 1);
    expect(res.ok).toBe(true);
    expect(res.placed).toBe(true);
    expect(res.nextSource).toContain('pat lead2_pat = .');
    expect(res.nextSource).toContain('seq lead_seq = lead_pat*2 lead2_pat');
    expect(res.nextSource).not.toContain('lead_pat lead_pat');
  });

  test('places a pattern on a channel pat list and keeps a trailing comment', () => {
    const src = [
      'chip gameboy',
      'inst kick type=pulse1',
      'pat drums_a = C4',
      'channel 4 => inst kick pat drums_a # kit',
      '',
    ].join('\n');
    const ast = parse(src);
    expect(listNewPatternChannels(src, ast)[0]?.suggestedName).toBe('drums_pat');
    const res = createPatternOnChannel(src, ast, 'drums_pat', 4);
    expect(res.placed).toBe(true);
    expect(res.nextSource).toContain('channel 4 => inst kick pat drums_a drums_pat # kit');
    expect(res.nextSource).toContain('pat drums_pat = .');
  });

  test('reports the other channels that share the sequence', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat lead_pat = C4',
      'seq lead_seq = lead_pat',
      'channel 1 => inst lead seq lead_seq',
      'channel 2 => inst lead seq lead_seq',
    ].join('\n');
    const ast = parse(src);
    const res = createPatternOnChannel(src, ast, 'lead2_pat', 1);
    expect(res.placed).toBe(true);
    expect(res.alsoOnChannels).toEqual([2]);
    expect(res.nextSource).toContain('seq lead_seq = lead_pat lead2_pat');
  });

  test('still creates the pattern when the channel arrangement cannot be edited', () => {
    const src = [
      'pat a = C4 D4',
      'section intro use a',
      'form main = intro',
      'channel auto => form main',
    ].join('\n');
    const ast = parse(src);
    const channels = listNewPatternChannels(src, ast);
    const res = createPatternOnChannel(src, ast, 'extra_pat', channels[0]?.id ?? null);
    expect(res.ok).toBe(true);
    expect(res.placed).toBe(false);
    expect(res.nextSource).toContain('pat extra_pat = .');
    expect(res.nextSource).toContain('channel auto => form main');
  });

  test('explains which section role to edit when the channel comes from sections', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst harm type=pulse2',
      'inst bass type=wave volume=100 wave=0123456789ABCDEFFEDCBA9876543210',
      'inst kick type=noise',
      'pat mel_a = C4',
      'pat harm_a = E4',
      'pat bass_a = C3',
      'pat drum_a = C4',
      'section theme {',
      '  mel = mel_a',
      '  harm = harm_a',
      '  bass = bass_a',
      '  perc = drum_a',
      '}',
      'section build {',
      '  mel = mel_a',
      '  harm = harm_a',
      '  bass = bass_a',
      '  perc = drum_a',
      '}',
      'form main = theme > build',
      'channel auto form main inst=lead|harm|bass|kick',
    ].join('\n');
    const ast = parse(src);
    const res = createPatternOnChannel(src, ast, 'harm_pat', 2);
    expect(res.ok).toBe(true);
    expect(res.placed).toBe(false);
    expect(res.notice?.title).toBe('Created harm_pat. It is not on the timeline yet.');
    expect(res.notice?.detail).toContain('plays the harm role');
    expect(res.notice?.detail).toContain('section theme');
    expect(res.notice?.detail).toContain('section build');
    expect(res.notice?.detail).toContain('harm =');
  });
});

const FORM_HEAD = [
  'chip gameboy',
  'inst lead type=pulse1',
  'inst harm type=pulse2',
  'inst bass type=wave volume=100 wave=0123456789ABCDEFFEDCBA9876543210',
  'inst kick type=noise',
  'pat mel_a = C4',
  'pat mel_b = D4',
  'pat harm_a = E4',
  'pat harm_b = F4',
  'pat bass_a = C3',
  'pat bass_b = D3',
  'pat drum_a = C4',
  'pat drum_b = C4 C4',
];

const BLOCK_SONG = [
  ...FORM_HEAD,
  'section theme {',
  '  mel = mel_a mel_b',
  '  harm = harm_a harm_b # answer',
  '  bass = bass_a bass_b',
  '  perc = drum_a drum_b',
  '}',
  'section build {',
  '  mel = mel_b',
  '  harm = harm_b',
  '  bass = bass_b',
  '  perc = drum_b',
  '}',
  '',
  'form main = theme > build',
  'channel auto form main inst=lead|harm|bass|kick',
  '',
].join('\n');

const USE_SONG = [
  ...FORM_HEAD,
  'section intro use mel_a harm_a bass_a drum_a # first',
  'section hook  use mel_b harm_b bass_b drum_b',
  'form main = intro, hook',
  'channel auto form main inst=lead|harm|bass|kick',
  '',
].join('\n');

function tokensOf(src: string, channelId: number): string[] | undefined {
  const channel = parse(src).channels.find((item) => item.id === channelId) as { seqSpecTokens?: string[] } | undefined;
  return channel?.seqSpecTokens;
}

function errorsOf(src: string): string[] {
  const ast = parse(src);
  return (ast.diagnostics ?? []).filter((d) => d.level === 'error').map((d) => d.message);
}

describe('tracker-new-pattern in form songs', () => {
  test('describes the role, sections, and what a new section repeats', () => {
    const channels = listNewPatternChannels(BLOCK_SONG, parse(BLOCK_SONG));
    const harm = channels.find((channel) => channel.id === 2)?.form;
    expect(harm?.role).toBe('harm');
    expect(harm?.formName).toBe('main');
    expect(harm?.sections).toEqual(['theme', 'build']);
    expect(harm?.suggestedSectionName).toBe('part');
    expect(harm?.canCreateSection).toBe(true);
    expect(harm?.otherRoles).toEqual([
      { role: 'mel', pattern: 'mel_b' },
      { role: 'bass', pattern: 'bass_b' },
      { role: 'perc', pattern: 'drum_b' },
    ]);
  });

  test('adds the pattern to one role line of an existing section and leaves the others alone', () => {
    const ast = parse(BLOCK_SONG);
    const res = createPatternOnChannel(BLOCK_SONG, ast, 'harm_pat', 2, { kind: 'existing-section', section: 'theme' });
    expect(res.ok).toBe(true);
    expect(res.placed).toBe(true);
    expect(res.nextSource).toContain('  harm = harm_a harm_b harm_pat # answer');
    expect(res.nextSource).toContain('  mel = mel_a mel_b\n');
    expect(res.nextSource).toContain('pat harm_pat = .');
    expect(errorsOf(res.nextSource)).toEqual([]);
    expect(res.notice?.title).toBe('Created harm_pat. Added to section theme.');
    expect(res.notice?.detail).toContain('different length from the other roles');
  });

  test('rewrites a one-line section use as a block when adding to it', () => {
    const ast = parse(USE_SONG);
    const res = createPatternOnChannel(USE_SONG, ast, 'harm_pat', 2, { kind: 'existing-section', section: 'intro' });
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain(
      'section intro {\n  mel = mel_a\n  harm = harm_a harm_pat\n  bass = bass_a\n  perc = drum_a\n} # first',
    );
    expect(res.nextSource).toContain('section hook  use mel_b harm_b bass_b drum_b');
    expect(res.notice?.detail).toContain('rewritten as a section block');
    expect(errorsOf(res.nextSource)).toEqual([]);
    expect(tokensOf(res.nextSource, 2)).toEqual(['intro_harm', 'hook_harm']);
  });

  test('starts a new section at the end of the form and repeats the last pattern on the other roles', () => {
    const ast = parse(BLOCK_SONG);
    const res = createPatternOnChannel(BLOCK_SONG, ast, 'harm_pat', 2, {
      kind: 'new-section',
      sectionName: 'part',
      formIndex: 2,
    });
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('form main = theme > build > part');
    expect(res.nextSource).toContain('section part {\n  mel = mel_b\n  harm = harm_pat\n  bass = bass_b\n  perc = drum_b\n}\n\nform main');
    expect(errorsOf(res.nextSource)).toEqual([]);
    expect(res.notice?.title).toBe('Created harm_pat in new section part.');
    expect(res.notice?.detail).toContain('at the end');
    expect(res.notice?.detail).toContain('mel repeats mel_b');
    expect(tokensOf(res.nextSource, 2)).toEqual(['theme_harm', 'build_harm', 'part_harm']);
  });

  test('inserts a new section inside the form list and keeps comma separators', () => {
    const ast = parse(USE_SONG);
    const res = createPatternOnChannel(USE_SONG, ast, 'harm_pat', 2, {
      kind: 'new-section',
      sectionName: 'bridge',
      formIndex: 1,
    });
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('form main = intro, bridge, hook');
    expect(res.nextSource).toContain('section bridge {');
    expect(res.notice?.detail).toContain('after intro');
    expect(errorsOf(res.nextSource)).toEqual([]);
  });

  test('puts a new section at the start of the form', () => {
    const ast = parse(BLOCK_SONG);
    const res = createPatternOnChannel(BLOCK_SONG, ast, 'harm_pat', 2, {
      kind: 'new-section',
      sectionName: 'part',
      formIndex: 0,
    });
    expect(res.nextSource).toContain('form main = part > theme > build');
    expect(res.notice?.detail).toContain('at the start');
    expect(errorsOf(res.nextSource)).toEqual([]);
  });

  test('rejects a section name that already exists and leaves the source unchanged', () => {
    const ast = parse(BLOCK_SONG);
    const res = createPatternOnChannel(BLOCK_SONG, ast, 'harm_pat', 2, {
      kind: 'new-section',
      sectionName: 'theme',
      formIndex: 2,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("Section 'theme' already exists");
    expect(res.nextSource).toBe(BLOCK_SONG);
  });

  test('still reports the placement hint when no placement is chosen', () => {
    const ast = parse(BLOCK_SONG);
    const res = createPatternOnChannel(BLOCK_SONG, ast, 'harm_pat', 2);
    expect(res.placed).toBe(false);
    expect(res.notice?.title).toBe('Created harm_pat. It is not on the timeline yet.');
  });
});
