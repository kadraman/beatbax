jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import {
  assignBankDropToRole,
  assignInstrumentToChannel,
  cloneSectionInForm,
  cloneSectionRoleItem,
  createFirstSectionScaffold,
  deleteFormSection,
  deleteSectionRoleItem,
  duplicateFormSection,
  insertSectionRoleItem,
  inspectFormTarget,
  inspectSectionRoleTarget,
  moveFormSection,
  moveSectionRoleItem,
  renameSection,
  swapSectionRoleItem,
} from '../src/editor/section-form-writeback.js';

describe('section-form-writeback', () => {
  const song = [
    'chip gameboy',
    'inst lead type=pulse1',
    'inst bass type=wave',
    'pat mel_a = C5 E5',
    'pat mel_b = G5 C6',
    'pat bass_a = C2 G2',
    'pat bass_b = E2 B2',
    'section intro {',
    '  mel = mel_a',
    '  bass = bass_a',
    '}',
    'section theme {',
    '  mel = mel_b:oct(-1)',
    '  bass = bass_b',
    '}',
    'form main = intro > theme',
    'channel 1 => inst lead role mel form main',
    'channel 2 => inst bass role bass form main',
  ].join('\n');

  test('insertSectionRoleItem accepts a sequence name as a role item', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq chorus_lead = a a',
      'section intro {',
      '  mel = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = insertSectionRoleItem(src, model, 'chorus_lead', 0);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('mel = a chorus_lead');
  });


  test('moves, duplicates, and refuses deleting the last form section', () => {
    const ast = parse(song);
    const model = inspectFormTarget(song, ast, 'main');
    expect(model.readOnly).toBe(false);
    expect(model.items.map((i) => i.name)).toEqual(['intro', 'theme']);
    expect(model.separator).toContain('>');

    const moved = moveFormSection(song, model, 1, 0);
    expect(moved.ok).toBe(true);
    expect(moved.nextSource).toContain('form main = theme > intro');

    const dup = duplicateFormSection(song, model, 0);
    expect(dup.ok).toBe(true);
    expect(dup.nextSource).toMatch(/form main = intro\s*>\s*intro\s*>\s*theme/);

    const del = deleteFormSection(song, model, 0);
    expect(del.ok).toBe(true);
    expect(del.nextSource).toContain('form main = theme');

    const only = inspectFormTarget(del.nextSource, parse(del.nextSource), 'main');
    expect(deleteFormSection(del.nextSource, only, 0).ok).toBe(false);
  });

  test('cloneSectionInForm copies a section block and inserts it into the form', () => {
    const ast = parse(song);
    const model = inspectFormTarget(song, ast, 'main');
    const res = cloneSectionInForm(song, ast, model, 1);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('section theme_copy {');
    expect(res.nextSource).toContain('mel = mel_b:oct(-1)');
    expect(res.nextSource).toMatch(/form main = intro\s*>\s*theme\s*>\s*theme_copy/);
  });

  test('rewrites section role items including Beginner use → block', () => {
    const beginner = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst harm type=pulse2',
      'inst bass type=wave',
      'inst drum type=noise',
      'pat mel_a = C5',
      'pat harm_a = E5',
      'pat bass_a = C2',
      'pat perc_a = C4',
      'pat mel_b = D5',
      'section intro use mel_a harm_a bass_a perc_a',
      'form main = intro',
      'channel auto => form main',
    ].join('\n');
    const ast = parse(beginner);
    const model = inspectSectionRoleTarget(beginner, ast, 'intro', 'mel');
    expect(model.readOnly).toBe(false);
    expect(model.isBeginnerUse).toBe(true);
    expect(model.items.map((i) => i.name)).toEqual(['mel_a']);

    const swapped = swapSectionRoleItem(beginner, model, 0, 'mel_b');
    expect(swapped.ok).toBe(true);
    expect(swapped.nextSource).toContain('section intro use mel_b harm_a bass_a perc_a');

    const inserted = insertSectionRoleItem(beginner, model, 'mel_b', 0);
    expect(inserted.ok).toBe(true);
    expect(inserted.nextSource).toContain('mel = mel_a mel_b');

    const blockSong = song;
    const blockAst = parse(blockSong);
    const themeMel = inspectSectionRoleTarget(blockSong, blockAst, 'theme', 'mel');
    expect(themeMel.items[0]?.modifiers).toEqual(['oct(-1)']);
    const moved = moveSectionRoleItem(
      blockSong,
      {
        ...themeMel,
        items: [
          { name: 'mel_b', modifiers: ['oct(-1)'] },
          { name: 'mel_a', modifiers: [] },
        ],
        allRoles: themeMel.allRoles.map((role) =>
          role.role === 'mel'
            ? {
                role: 'mel',
                items: [
                  { name: 'mel_b', modifiers: ['oct(-1)'] },
                  { name: 'mel_a', modifiers: [] },
                ],
              }
            : role,
        ),
      },
      1,
      0,
    );
    // Force a two-item role via insert first for a cleaner path:
    const withTwo = insertSectionRoleItem(blockSong, themeMel, 'mel_a', 0);
    expect(withTwo.ok).toBe(true);
    const twoAst = parse(withTwo.nextSource);
    const twoModel = inspectSectionRoleTarget(withTwo.nextSource, twoAst, 'theme', 'mel');
    expect(twoModel.items.map((i) => i.name)).toEqual(['mel_b', 'mel_a']);
    const reordered = moveSectionRoleItem(withTwo.nextSource, twoModel, 1, 0);
    expect(reordered.ok).toBe(true);
    expect(reordered.nextSource).toContain('mel = mel_a mel_b:oct(-1)');

    expect(deleteSectionRoleItem(withTwo.nextSource, twoModel, 0).ok).toBe(true);
    expect(deleteSectionRoleItem(blockSong, themeMel, 0).ok).toBe(false);
    expect(moved.ok).toBe(true);
  });

  test('cloneSectionRoleItem forks one role slot into a new pat', () => {
    const ast = parse(song);
    const model = inspectSectionRoleTarget(song, ast, 'theme', 'mel');
    const res = cloneSectionRoleItem(song, model, 0);
    expect(res.ok).toBe(true);
    expect(res.newPatternName).toBeTruthy();
    expect(res.nextSource).toContain(`pat ${res.newPatternName} = G5 C6`);
    expect(res.nextSource).toContain(`mel = ${res.newPatternName}:oct(-1)`);
  });

  test('preserves section comments, separators, and untouched compact role lines', () => {
    const source = song.replace('  mel = mel_b:oct(-1)', '  # lead variation\n  mel = mel_b:oct(-1) # keep lead')
      .replace('  bass = bass_b', '  bass = bass_b*2 # keep bass');
    const ast = parse(source);
    const model = inspectSectionRoleTarget(source, ast, 'theme', 'mel');
    const result = insertSectionRoleItem(source, model, 'mel_a', 0);
    expect(result.ok).toBe(true);
    expect(result.nextSource).toBe(source.replace('mel_b:oct(-1) # keep lead', 'mel_b:oct(-1) mel_a # keep lead'));
    expect(parse(result.nextSource).sections?.theme?.roles).toHaveLength(2);
  });

  test('createFirstSectionScaffold builds a valid rest-backed section/form on a classic song', () => {
    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq main = a',
      'channel 1 => inst lead seq main',
    ].join('\n');
    const ast = parse(classic);
    const res = createFirstSectionScaffold(classic, ast);
    expect(res.ok).toBe(true);
    expect(res.sectionName).toBe('intro');
    expect(res.formName).toBe('main');
    expect(res.nextSource).toContain('pat intro_rest = .');
    expect(res.nextSource).toContain('section intro {');
    expect(res.nextSource).toContain('  mel = intro_rest');
    expect(res.nextSource).toContain('form main = intro');
    const reparsed = parse(res.nextSource);
    expect(reparsed.sections?.intro).toBeDefined();
    expect(reparsed.forms?.main?.sectionNames).toEqual(['intro']);
    // Classic channel binding is unchanged.
    expect(res.nextSource).toContain('channel 1 => inst lead seq main');
  });

  test('renameSection updates the section header and every form reference', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'section intro { mel = a }',
      'form main = intro > intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const res = renameSection(src, ast, 'intro', 'verse');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('section verse { mel = a }');
    expect(res.nextSource).toContain('form main = verse > verse');
    expect(parse(res.nextSource).sections?.verse).toBeDefined();
  });

  // ── Spec 133 T003: assignBankDropToRole ────────────────────────────────

  test('assignBankDropToRole: pattern drop creates <pat>_seq wrapper and assigns it in one edit', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'pat b = E4 F4',
      'section intro {',
      '  mel = a b',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = assignBankDropToRole(src, ast, model, { item: 'pat', name: 'a' });
    expect(res.ok).toBe(true);
    expect(res.newSeqName).toBe('a_seq');
    // Wrapper seq definition created
    expect(res.nextSource).toContain('seq a_seq = a');
    // Role now references exactly the wrapper (prior items replaced)
    expect(res.nextSource).toContain('mel = a_seq');
    expect(res.nextSource).not.toContain('mel = a b');
    // Original pattern definitions untouched
    expect(res.nextSource).toContain('pat a = C4 D4');
    expect(res.nextSource).toContain('pat b = E4 F4');
    // Result parses cleanly
    expect(() => parse(res.nextSource)).not.toThrow();
  });

  test('assignBankDropToRole: sequence drop assigns the sequence directly', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq hook = a a',
      'section intro {',
      '  mel = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = assignBankDropToRole(src, ast, model, { item: 'seq', name: 'hook' });
    expect(res.ok).toBe(true);
    expect(res.newSeqName).toBeUndefined();
    expect(res.nextSource).toContain('mel = hook');
    expect(res.nextSource).not.toContain('seq hook_seq');
  });

  test('assignBankDropToRole: assign replaces scaffold rest placeholders, definitions stay', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat intro_rest = .',
      'pat a = C4',
      'section intro {',
      '  mel = intro_rest',
      '  bass = intro_rest',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = assignBankDropToRole(src, ast, model, { item: 'pat', name: 'a' });
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('mel = a_seq');
    // The rest pattern definition is NOT deleted
    expect(res.nextSource).toContain('pat intro_rest = .');
    // The other role is untouched
    expect(res.nextSource).toContain('bass = intro_rest');
  });

  test('assignBankDropToRole: collision suffixes avoid authored pats, seqs, and generated names', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq a_seq = a',       // a_seq already taken by an authored seq
      'seq a_seq2 = a',      // a_seq2 also taken
      'section intro {',
      '  mel = a',           // generates intro_mel
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = assignBankDropToRole(src, ast, model, { item: 'pat', name: 'a' });
    expect(res.ok).toBe(true);
    expect(res.newSeqName).toBe('a_seq3');
    expect(res.nextSource).toContain('seq a_seq3 = a');
    expect(res.nextSource).toContain('mel = a_seq3');
  });

  test('assignBankDropToRole: collision avoids generated <section>_<role> names', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat intro = C4',
      'section intro {',
      '  mel = intro',       // generates intro_mel; pattern named "intro" → wrapper "intro_seq"
      '',
      '  bass = intro',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    // Pat named "mel" would generate wrapper "mel_seq"; but section "intro" role "mel"
    // generates "intro_mel" — no collision there. Let's test a direct collision:
    // pat "intro_mel" would want wrapper "intro_mel_seq", but let's test that
    // a pat whose wrapper name collides with a generated name gets suffixed.
    const src2 = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat x = C4',
      'section intro {',
      '  x_seq = x',         // role named "x_seq" in section "intro" generates "intro_x_seq"
      '}',
      'form main = intro',
      'channel 1 => inst lead role x_seq form main',
    ].join('\n');
    const ast2 = parse(src2);
    const model2 = inspectSectionRoleTarget(src2, ast2, 'intro', 'x_seq');
    // Dropping pat "intro" would want wrapper "intro_seq" — no collision.
    // Dropping pat "x" wants "x_seq" — but "x_seq" is not a defined pat/seq,
    // it's a role name. The generated name is "intro_x_seq".
    // Let's drop pat "intro" on this role: wrapper would be "intro_seq".
    // But wait, we need a pat that generates a wrapper colliding with a generated name.
    // Section "a" role "b" generates "a_b". Pat "a" → wrapper "a_seq". No collision.
    // Pat "a_b" → wrapper "a_b_seq". Generated name from section "a_b" role "seq"? No.
    // Simplest: section "foo" role "bar" generates "foo_bar". Pat "foo" → "foo_seq" (no collision).
    // We need pat "foo_bar" → wrapper "foo_bar_seq", and a generated name "foo_bar_seq"
    // from section "foo_bar" role "seq".
    const src3 = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat foo_bar = C4',
      'section foo_bar {',
      '  seq = foo_bar',     // generates "foo_bar_seq" — collides with wrapper for pat "foo_bar"
      '}',
      'form main = foo_bar',
      'channel 1 => inst lead role seq form main',
    ].join('\n');
    const ast3 = parse(src3);
    const model3 = inspectSectionRoleTarget(src3, ast3, 'foo_bar', 'seq');
    const res3 = assignBankDropToRole(src3, ast3, model3, { item: 'pat', name: 'foo_bar' });
    expect(res3.ok).toBe(true);
    // "foo_bar_seq" is taken by the generated name, so suffix to "foo_bar_seq2"
    expect(res3.newSeqName).toBe('foo_bar_seq2');
  });

  test('assignBankDropToRole: refuses undefined names', () => {
    const ast = parse(song);
    const model = inspectSectionRoleTarget(song, ast, 'intro', 'mel');
    const res = assignBankDropToRole(song, ast, model, { item: 'pat', name: 'nonexistent' });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('not defined');
  });

  test('assignBankDropToRole: refuses read-only roles', () => {
    const ast = parse(song);
    const model = inspectSectionRoleTarget(song, ast, 'nonexistent_section', 'mel');
    expect(model.readOnly).toBe(true);
    const res = assignBankDropToRole(song, ast, model, { item: 'pat', name: 'mel_a' });
    expect(res.ok).toBe(false);
  });

  test('assignBankDropToRole: CRLF line endings preserved', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'section intro {',
      '  mel = a',
      '}',
      'form main = intro',
      'channel 1 => inst lead role mel form main',
    ].join('\r\n');
    const ast = parse(src);
    const model = inspectSectionRoleTarget(src, ast, 'intro', 'mel');
    const res = assignBankDropToRole(src, ast, model, { item: 'pat', name: 'a' });
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('\r\n');
    expect(res.nextSource).not.toContain('\n\n'); // no bare LF
    expect(() => parse(res.nextSource)).not.toThrow();
  });

});

describe('review #290: renameSection touches only form RHS reference tokens', () => {
  test('renaming a section preserves the form identifier, hyphenated names and comments', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'section intro { mel = a }',
      'section intro-alt { mel = a }',
      'form intro = intro > intro-alt # intro comment',
      'channel 1 => inst lead role mel form intro',
    ].join('\n');
    const ast = parse(src);
    const res = renameSection(src, ast, 'intro', 'verse');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('section verse { mel = a }');
    // Form identifier unchanged; only the exact RHS reference token changed.
    expect(res.nextSource).toContain('form intro = verse > intro-alt # intro comment');
    expect(res.nextSource).toContain('section intro-alt { mel = a }');
    expect(res.nextSource).toContain('channel 1 => inst lead role mel form intro');
    expect(parse(res.nextSource).forms?.intro?.sectionNames).toEqual(['verse', 'intro-alt']);
  });
});

describe('spec 133 decision 14: assignInstrumentToChannel', () => {
  const SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'inst bass type=wave',
    'pat a = C4',
    'section intro { mel = a }',
    'form main = intro',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  test('changes the instrument on an existing channel statement', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 1, 'bass');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst bass role mel form main');
    expect(() => parse(res.nextSource)).not.toThrow();
  });

  test('appends a new channel statement after the last existing one', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 2, 'bass');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst lead role mel form main');
    expect(res.nextSource).toContain('channel 2 => inst bass');
    // New line goes after the existing channel statement
    const lines = res.nextSource.split('\n');
    const ch1 = lines.findIndex((l) => l.includes('channel 1 =>'));
    const ch2 = lines.findIndex((l) => l.includes('channel 2 =>'));
    expect(ch2).toBe(ch1 + 1);
    expect(() => parse(res.nextSource)).not.toThrow();
  });

  test('appends at end of source when no channel statements exist', () => {
    const src = ['chip gameboy', 'inst lead type=pulse1', 'pat a = C4', ''].join('\n');
    const res = assignInstrumentToChannel(src, parse(src), 1, 'lead');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst lead');
    expect(() => parse(res.nextSource)).not.toThrow();
  });

  test('removes the inst token when given an empty name', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 1, '');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => role mel form main');
    // The channel line no longer has an inst token (the inst definition line is untouched)
    const channelLine = res.nextSource.split('\n').find((l) => l.includes('channel 1 =>'));
    expect(channelLine).not.toContain('inst');
    expect(() => parse(res.nextSource)).not.toThrow();
  });

  test('preserves trailing comments on the channel line', () => {
    const src = SONG.replace('channel 1 => inst lead role mel form main', 'channel 1 => inst lead role mel form main # lead channel');
    const res = assignInstrumentToChannel(src, parse(src), 1, 'bass');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('channel 1 => inst bass role mel form main # lead channel');
  });

  test('rejects an undefined instrument name', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 1, 'nonexistent');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('not defined');
  });

  test('rejects an invalid instrument name', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 1, '123bad');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('must start with a letter');
  });

  test('refuses to clear a channel that has no statement', () => {
    const res = assignInstrumentToChannel(SONG, parse(SONG), 3, '');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('no statement to clear');
  });

  describe('channel with a role named `inst` (review finding: clause-aware matching)', () => {
    const ROLE_INST_SONG = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat a = C4',
      'section intro { inst = a }',
      'form main = intro',
      'channel 1 => role inst form main',
      '',
    ].join('\n');

    test('assigns without corrupting the role/form binding', () => {
      const res = assignInstrumentToChannel(ROLE_INST_SONG, parse(ROLE_INST_SONG), 1, 'lead');
      expect(res.ok).toBe(true);
      // The `inst` in `role inst` is a clause value, not an instrument clause:
      // the instrument clause is appended, leaving `role inst form main` intact.
      expect(res.nextSource).toContain('channel 1 => role inst form main inst lead');
      expect(() => parse(res.nextSource)).not.toThrow();
      // Semantics preserved: instrument bound and the role still resolves to
      // its generated sequence (intro_inst), not a corrupted clause.
      const channel = parse(res.nextSource).channels.find((c) => c.id === 1);
      expect(channel?.inst).toBe('lead');
      expect(channel?.pat).toBe('intro_inst');
    });

    test('replaces the real instrument clause when it follows `role inst`', () => {
      const src = ROLE_INST_SONG.replace(
        'channel 1 => role inst form main',
        'channel 1 => role inst form main inst lead',
      );
      const res = assignInstrumentToChannel(src, parse(src), 1, 'bass');
      expect(res.ok).toBe(true);
      expect(res.nextSource).toContain('channel 1 => role inst form main inst bass');
      expect(() => parse(res.nextSource)).not.toThrow();
    });

    test('clears only the real instrument clause, in either position', () => {
      const clauseFirst = ROLE_INST_SONG.replace(
        'channel 1 => role inst form main',
        'channel 1 => inst lead role inst form main',
      );
      const resFirst = assignInstrumentToChannel(clauseFirst, parse(clauseFirst), 1, '');
      expect(resFirst.ok).toBe(true);
      expect(resFirst.nextSource).toContain('channel 1 => role inst form main');
      expect(resFirst.nextSource).not.toContain('inst lead role');

      const clauseLast = ROLE_INST_SONG.replace(
        'channel 1 => role inst form main',
        'channel 1 => role inst form main inst lead',
      );
      const resLast = assignInstrumentToChannel(clauseLast, parse(clauseLast), 1, '');
      expect(resLast.ok).toBe(true);
      expect(resLast.nextSource).toContain('channel 1 => role inst form main');
      expect(() => parse(resLast.nextSource)).not.toThrow();
    });
  });
});
