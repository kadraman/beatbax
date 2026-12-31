/**
 * Song page playback projection unit tests (spec 139, tasks T011/T020).
 *
 * The engine parser is mocked in app-core Jest, so fixtures hand-build the
 * parse-AST / resolved-song shapes verified against the real engine
 * (see apps/desktop/tests/song-page-playback-derivation.test.ts for the
 * real-song verification of the same derivation).
 */

import {
  createSongPagePlaybackDeriver,
  deriveSongPagePlayback,
} from '../src/editor/song-page-playback';

interface FixtureChannel {
  id: number;
  inst?: string;
  role?: string;
  /** Top-level channel tokens (seqSpecTokens) — generated wrapper seq names
   *  for form-bound channels, mirroring the real parse AST. */
  tokens: string[];
}

interface FixtureSpec {
  pats: Record<string, string[]>;
  seqs: Record<string, string[]>;
  /** section → role → authored item names (what spec 133 renders as chips).
   *  An item may carry an `:inst(name)` transform override. */
  sections: Record<string, Record<string, Array<string | { name: string; inst?: string }>>>;
  form: string[] | null;
  channels: FixtureChannel[];
  /** When set, song channel events are built from these (seq, pat) runs and
   *  ast.channels is emptied to force the events fallback path. */
  eventRuns?: Array<{ channelId: number; seq: string; pat: string; steps: number }>;
}

function patternEventsFor(tokens: string[]): Array<Record<string, unknown>> {
  return tokens.map((token) =>
    token === '.'
      ? { kind: 'rest', duration: 1 }
      : { kind: 'note', value: token, duration: 1 },
  );
}

function makeFixture(spec: FixtureSpec): { source: string; song: any; ast: any } {
  const patternEvents: Record<string, unknown> = {};
  for (const [name, tokens] of Object.entries(spec.pats)) {
    patternEvents[name] = patternEventsFor(tokens);
  }
  const sequenceItems: Record<string, unknown> = {};
  for (const [name, items] of Object.entries(spec.seqs)) {
    sequenceItems[name] = items.map((item) => ({ name: item }));
  }
  const sections: Record<string, unknown> = {};
  for (const [sectionName, roles] of Object.entries(spec.sections)) {
    sections[sectionName] = {
      roles: Object.entries(roles).map(([role, items]) => ({
        role,
        items: items.map((item) =>
          typeof item === 'string'
            ? { name: item }
            : {
                name: item.name,
                ...(item.inst
                  ? {
                      transforms: [{ kind: 'inst', value: item.inst, raw: `inst(${item.inst})` }],
                      raw: `${item.name}:inst(${item.inst})`,
                    }
                  : {}),
              },
        ),
      })),
    };
  }
  const sectionItemToken = (item: string | { name: string; inst?: string }): string =>
    typeof item === 'string' ? item : `${item.name}${item.inst ? `:inst(${item.inst})` : ''}`;
  const sourceLines = [
    'chip gameboy',
    'bpm 120',
    'inst lead type=pulse1',
    ...Object.entries(spec.pats).map(([name, tokens]) => `pat ${name} = ${tokens.join(' ')}`),
    ...Object.entries(spec.seqs).map(([name, items]) => `seq ${name} = ${items.join(' ')}`),
    ...Object.entries(spec.sections).map(
      ([sectionName, roles]) =>
        `section ${sectionName} {\n${Object.entries(roles)
          .map(([role, items]) => `  ${role} = ${items.map(sectionItemToken).join(' ')}`)
          .join('\n')}\n}`,
    ),
    ...(spec.form ? [`form main = ${spec.form.join(', ')}`] : []),
    ...spec.channels
      .filter((ch) => ch.inst || ch.role)
      .map(
        (ch) =>
          `channel ${ch.id} =>${ch.inst ? ` inst ${ch.inst}` : ''}${ch.role ? ` role ${ch.role}` : ''}${spec.form ? ' form main' : ''}`,
      ),
    'play',
  ];
  const source = sourceLines.join('\n');

  const astChannels = spec.eventRuns
    ? []
    : spec.channels.map((ch) => ({
        id: ch.id,
        inst: ch.inst,
        role: ch.role,
        seqSpecTokens: ch.tokens,
      }));
  const ast = {
    chip: 'gameboy',
    bpm: 120,
    pats: spec.pats,
    seqs: spec.seqs,
    patternEvents,
    sequenceItems,
    sections,
    forms: spec.form ? { main: { sectionNames: spec.form } } : {},
    channels: astChannels,
  };

  const eventsByChannel = new Map<number, Array<Record<string, unknown>>>();
  for (const run of spec.eventRuns ?? []) {
    const events = eventsByChannel.get(run.channelId) ?? [];
    for (let i = 0; i < run.steps; i++) {
      events.push({ type: 'note', token: 'C4', sourceSequence: run.seq, sourcePattern: run.pat });
    }
    eventsByChannel.set(run.channelId, events);
  }
  const song = {
    chip: 'gameboy',
    bpm: 120,
    pats: spec.pats,
    channels: spec.channels.map((ch) => ({
      id: ch.id,
      defaultInstrument: ch.inst ?? 'lead',
      events: eventsByChannel.get(ch.id) ?? [],
    })),
  };
  return { source, song, ast };
}

const A = ['C4', 'E4', 'G4', 'C5'];
const B = ['D4', 'F4', 'A4', 'D5'];
const C = ['E4', 'G4', 'B4', 'E5'];

describe('deriveSongPagePlayback — section windows', () => {
  const spec: FixtureSpec = {
    pats: { a: A, b: B },
    seqs: { verse_mel: ['a'], chorus_mel: ['b'] },
    sections: { verse: { mel: ['a'] }, chorus: { mel: ['b'] } },
    form: ['verse', 'chorus'],
    channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'chorus_mel'] }],
  };

  it('derives the sounding section, form entry and channel chip per step', () => {
    const { source, song, ast } = makeFixture(spec);
    const derive = createSongPagePlaybackDeriver(source, song, ast);

    expect(derive(0)).toEqual({
      sectionName: 'verse',
      formEntryIndex: 0,
      channelPatterns: { 1: 'a' },
      channelPatternIndex: { 1: 0 },
      channelInstruments: { 1: 'lead' },
    });
    expect(derive(3)).toEqual({
      sectionName: 'verse',
      formEntryIndex: 0,
      channelPatterns: { 1: 'a' },
      channelPatternIndex: { 1: 0 },
      channelInstruments: { 1: 'lead' },
    });
    // Boundary: step 4 starts the chorus window.
    expect(derive(4)).toEqual({
      sectionName: 'chorus',
      formEntryIndex: 1,
      channelPatterns: { 1: 'b' },
      channelPatternIndex: { 1: 1 },
      channelInstruments: { 1: 'lead' },
    });
    expect(derive(7)?.sectionName).toBe('chorus');
  });

  it('returns null beyond the arrangement end and for invalid steps', () => {
    const { source, song, ast } = makeFixture(spec);
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(8)).toBeNull();
    expect(derive(100)).toBeNull();
    expect(derive(-1)).toBeNull();
    expect(derive(Number.NaN)).toBeNull();
  });

  it('one-shot deriveSongPagePlayback matches the cached deriver', () => {
    const { source, song, ast } = makeFixture(spec);
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    for (const step of [0, 3, 4, 7, 8]) {
      expect(deriveSongPagePlayback(source, song, ast, step)).toEqual(derive(step));
    }
  });
});

describe('deriveSongPagePlayback — classic songs', () => {
  it('returns null when the song has no authored sections', () => {
    const { source, song, ast } = makeFixture({
      pats: { a: A },
      seqs: { main: ['a'] },
      sections: {},
      form: null,
      channels: [{ id: 1, inst: 'lead', tokens: ['main'] }],
    });
    expect(createSongPagePlaybackDeriver(source, song, ast)(0)).toBeNull();
    expect(deriveSongPagePlayback(source, song, ast, 0)).toBeNull();
  });
});

describe('deriveSongPagePlayback — form entry mapping (T002 pinned behavior)', () => {
  it('maps a repeated section (verse, chorus, verse) to the correct entry index', () => {
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a'], chorus_mel: ['b'] },
      sections: { verse: { mel: ['a'] }, chorus: { mel: ['b'] } },
      form: ['verse', 'chorus', 'verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'chorus_mel', 'verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.formEntryIndex).toBe(0);
    expect(derive(4)?.formEntryIndex).toBe(1);
    expect(derive(8)?.formEntryIndex).toBe(2);
    expect(derive(8)?.sectionName).toBe('verse');
  });

  it('maps consecutive repeats (verse, verse, chorus) to distinct entry indexes', () => {
    // AST path: consecutive identical tokens keep positional channel item
    // indexes, so the blocks stay separate and the walk maps each window.
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a'], chorus_mel: ['b'] },
      sections: { verse: { mel: ['a'] }, chorus: { mel: ['b'] } },
      form: ['verse', 'verse', 'chorus'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'verse_mel', 'chorus_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.formEntryIndex).toBe(0);
    expect(derive(4)?.formEntryIndex).toBe(1);
    expect(derive(4)?.sectionName).toBe('verse');
    expect(derive(8)?.formEntryIndex).toBe(2);
    expect(derive(8)?.sectionName).toBe('chorus');
  });

  it('maps repeated sections on the events fallback path (no ast channels)', () => {
    // Events path: channelItemIndex stays null; the block walk alone must
    // still map a non-consecutive repeat correctly.
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a'], chorus_mel: ['b'] },
      sections: { verse: { mel: ['a'] }, chorus: { mel: ['b'] } },
      form: ['verse', 'chorus', 'verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: [] }],
      eventRuns: [
        { channelId: 1, seq: 'verse_mel', pat: 'a', steps: 4 },
        { channelId: 1, seq: 'chorus_mel', pat: 'b', steps: 4 },
        { channelId: 1, seq: 'verse_mel', pat: 'a', steps: 4 },
      ],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)).toMatchObject({ sectionName: 'verse', formEntryIndex: 0 });
    expect(derive(4)).toMatchObject({ sectionName: 'chorus', formEntryIndex: 1 });
    expect(derive(8)).toMatchObject({ sectionName: 'verse', formEntryIndex: 2 });
    expect(derive(8)?.channelPatterns[1]).toBe('a');
  });
});

describe('deriveSongPagePlayback — channel pattern chips (T040 naming)', () => {
  it('uses the sequence name for seq-backed roles and advances per section window', () => {
    // section verse { mel = verse_mel } where verse_mel is a seq of a + b:
    // the row renders ONE chip (verse_mel) for the whole 8-step window.
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B, c: C },
      seqs: { verse_mel: ['a', 'b'], chorus_mel: ['c'] },
      sections: { verse: { mel: ['verse_mel'] }, chorus: { mel: ['c'] } },
      form: ['verse', 'chorus', 'verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'chorus_mel', 'verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(4)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(0)?.formEntryIndex).toBe(0);
    expect(derive(4)?.formEntryIndex).toBe(0);
    // Direct-pat role: the row renders the pattern name (c), not the
    // generated wrapper seq (chorus_mel).
    expect(derive(8)?.channelPatterns[1]).toBe('c');
    expect(derive(8)?.formEntryIndex).toBe(1);
    expect(derive(12)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(12)?.formEntryIndex).toBe(2);
  });

  it('advances the sounding chip at pattern boundaries for multi-item roles', () => {
    // section verse { mel = a b }: the row renders two chips (a, b).
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a', 'b'], chorus_mel: ['a'] },
      sections: { verse: { mel: ['a', 'b'] }, chorus: { mel: ['a'] } },
      form: ['verse', 'chorus'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'chorus_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatterns[1]).toBe('a');
    expect(derive(4)?.channelPatterns[1]).toBe('b');
    expect(derive(8)?.channelPatterns[1]).toBe('a');
    expect(derive(0)?.sectionName).toBe('verse');
    expect(derive(4)?.sectionName).toBe('verse');
    expect(derive(8)?.sectionName).toBe('chorus');
  });

  it('omits channels with no segment at the step (unbound channels)', () => {
    const { source, song, ast } = makeFixture({
      pats: { a: A },
      seqs: { verse_mel: ['a'] },
      sections: { verse: { mel: ['a'] } },
      form: ['verse'],
      channels: [
        { id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel'] },
        { id: 2, tokens: [] },
      ],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    const state = derive(0);
    expect(state?.channelPatterns[1]).toBe('a');
    expect(state?.channelPatterns[2]).toBeUndefined();
    expect(Object.keys(state?.channelPatterns ?? {})).toEqual(['1']);
  });

  it('resolves roles positionally when no explicit binding exists', () => {
    // No role on the channel line: spec 133 falls back to the Nth role for
    // channel N — channel 1 takes the first role of the playing section.
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a'], verse_bass: ['b'] },
      sections: { verse: { mel: ['a'], bass: ['b'] } },
      form: ['verse'],
      channels: [
        { id: 1, inst: 'lead', tokens: ['verse_mel'] },
        { id: 2, inst: 'lead', tokens: ['verse_bass'] },
      ],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatterns).toEqual({ 1: 'a', 2: 'b' });
  });
});

describe('deriveSongPagePlayback — occurrence index + sounding instrument (spec 139 amendment)', () => {
  it('maps a repeated pattern to the sounding occurrence, not every same-name chip', () => {
    // section verse { mel = a b a }: the row renders three chips; the master
    // pattern "a" has two child occurrences (indices 0 and 2).
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a', 'b', 'a'] },
      sections: { verse: { mel: ['a', 'b', 'a'] } },
      form: ['verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatterns[1]).toBe('a');
    expect(derive(0)?.channelPatternIndex[1]).toBe(0);
    expect(derive(4)?.channelPatterns[1]).toBe('b');
    expect(derive(4)?.channelPatternIndex[1]).toBe(1);
    // Second occurrence of "a" — same chip name, different index.
    expect(derive(8)?.channelPatterns[1]).toBe('a');
    expect(derive(8)?.channelPatternIndex[1]).toBe(2);
  });

  it('maps occurrences across repeated form entries to distinct global chip indexes', () => {
    // form main = verse, chorus, verse — the whole-song chip list is
    // [a (verse#1), b (chorus), a (verse#2)].
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a'], chorus_mel: ['b'] },
      sections: { verse: { mel: ['a'] }, chorus: { mel: ['b'] } },
      form: ['verse', 'chorus', 'verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'chorus_mel', 'verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatternIndex[1]).toBe(0);
    expect(derive(4)?.channelPatternIndex[1]).toBe(1);
    expect(derive(8)?.channelPatterns[1]).toBe('a');
    expect(derive(8)?.channelPatternIndex[1]).toBe(2);
  });

  it('reports the channel default instrument, overridden by an item :inst() transform', () => {
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a', 'b'] },
      sections: { verse: { mel: ['a', { name: 'b', inst: 'lead_vib' }] } },
      form: ['verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelInstruments[1]).toBe('lead');
    expect(derive(4)?.channelInstruments[1]).toBe('lead_vib');
    // The override does not leak into the chip name or occurrence index.
    expect(derive(4)?.channelPatterns[1]).toBe('b');
    expect(derive(4)?.channelPatternIndex[1]).toBe(1);
  });

  it('keeps the seq chip occurrence for seq-backed roles across the whole seq window', () => {
    // section verse { mel = verse_mel } (seq of a + b): one chip for the
    // whole 8-step window; every inner segment maps to occurrence 0.
    const { source, song, ast } = makeFixture({
      pats: { a: A, b: B },
      seqs: { verse_mel: ['a', 'b'] },
      sections: { verse: { mel: ['verse_mel'] } },
      form: ['verse', 'verse'],
      channels: [{ id: 1, inst: 'lead', role: 'mel', tokens: ['verse_mel', 'verse_mel'] }],
    });
    const derive = createSongPagePlaybackDeriver(source, song, ast);
    expect(derive(0)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(0)?.channelPatternIndex[1]).toBe(0);
    expect(derive(4)?.channelPatternIndex[1]).toBe(0);
    // Second form entry: same section, second chip occurrence.
    expect(derive(8)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(8)?.channelPatternIndex[1]).toBe(1);
  });
});
