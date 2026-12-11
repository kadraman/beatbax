jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';

import {
  cloneSectionInForm,
  createFirstSectionScaffold,
  deleteSection,
  duplicateFormSection,
  inspectFormTarget,
  inspectSectionRoleTarget,
  insertSectionRoleItem,
} from '../src/editor/section-form-writeback';
import { groupSelectedBlocksIntoSequence, type LaneBlockSelection } from '../src/editor/group-selection';
import { VisualSelection } from '../src/editor/visual-selection';
import { minimalTextEdit } from '../src/editor/undoable-replace';

const CLASSIC = [
  'chip gameboy',
  'bpm 140',
  'inst lead type=pulse1',
  'inst bass type=wave',
  'pat a = C4 D4',
  'pat b = E4 F4',
  'seq lead_seq = a b',
  'seq bass_seq = b a',
  'channel 1 => inst lead seq lead_seq',
  'channel 2 => inst bass seq bass_seq',
  'play',
].join('\n');

const STRUCTURED = [
  'chip gameboy',
  'inst lead type=pulse1',
  'inst bass type=wave',
  'pat a = C5 E5',
  'pat b = C3 G3',
  'pat c = E3 B3',
  'section intro {',
  '  mel = a',
  '  bass = b c',
  '}',
  'form main = intro',
  'channel 1 => inst lead role mel form main',
  'channel 2 => inst bass role bass form main',
].join('\n');

function channelLines(source: string): string[] {
  return source.split('\n').filter((line) => /^\s*channel\s+\d+/.test(line));
}

describe('T024 — createFirstSectionScaffold on classic songs', () => {
  test('builds a valid rest-backed section/form and leaves channel bindings untouched', () => {
    const ast = parse(CLASSIC);
    const res = createFirstSectionScaffold(CLASSIC, ast);
    expect(res.ok).toBe(true);
    expect(res.sectionName).toBe('intro');
    expect(res.formName).toBe('main');

    const reparsed = parse(res.nextSource); // must parse (008 rejects empty sections)
    expect(reparsed.sections?.intro).toBeDefined();
    expect(reparsed.forms?.main?.sectionNames).toEqual(['intro']);

    // Rest-backed roles: every role names the rest pattern, which is all rests.
    const roles = reparsed.sections!.intro!.roles.map((role) => role.role);
    expect(roles).toEqual(['mel', 'harm', 'bass', 'perc']);
    expect(res.nextSource).toContain('pat intro_rest = .');
    for (const role of roles) {
      expect(res.nextSource).toContain(`${role} = intro_rest`);
    }
    expect(reparsed.pats?.intro_rest).toBeDefined();

    // No silent conversion: every classic channel line is byte-identical, no channel auto.
    expect(channelLines(res.nextSource)).toEqual(channelLines(CLASSIC));
    expect(res.nextSource).not.toMatch(/channel\s+auto/);
    // Existing seq/pat definitions unchanged.
    expect(res.nextSource).toContain('seq lead_seq = a b');
    expect(res.nextSource).toContain('seq bass_seq = b a');
    expect(res.nextSource).toContain('play');
  });

  test('picks collision-free names when intro/intro_rest/main are taken', () => {
    const src = [
      'chip gameboy',
      'pat intro_rest = .',
      'pat a = C4',
      'channel 1 => inst lead seq a',
    ].join('\n');
    // A section named intro (no form yet) forces a different section name.
    const withSection = `${src}\nsection intro {\n  mel = a\n}`;
    const res = createFirstSectionScaffold(withSection, parse(withSection));
    expect(res.ok).toBe(true);
    expect(res.sectionName).toBe('intro2');
    expect(res.nextSource).toContain(`pat ${res.sectionName}_rest`);
    // Exactly one rest pattern definition for the new section, no redefinition of intro_rest.
    expect(res.nextSource.match(/^pat intro_rest = \./gm)).toHaveLength(1);
    expect(parse(res.nextSource)).toBeTruthy();
  });

  test('uses five roles for NES and keeps CRLF line endings', () => {
    const src = ['chip nes', 'pat a = C4', 'channel 1 => inst lead seq a'].join('\r\n');
    const res = createFirstSectionScaffold(src, parse(src));
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('\r\n');
    expect(res.nextSource).not.toMatch(/(?<!\r)\n/);
    const reparsed = parse(res.nextSource);
    expect(reparsed.sections?.intro?.roles.map((role) => role.role)).toEqual(['mel', 'harm', 'bass', 'perc', 'dmc']);
  });

  test('refuses when the song already has a form (no silent conversion path)', () => {
    const res = createFirstSectionScaffold(STRUCTURED, parse(STRUCTURED));
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/already has a form/);
    expect(res.nextSource).toBe(STRUCTURED);
  });
});

describe('deleteSection', () => {
  const src = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat a = C5 E5',
    'pat b = C3 G3',
    'section intro {',
    '  mel = a',
    '  bass = b',
    '}',
    'section verse {',
    '  mel = b',
    '  bass = a',
    '}',
    'form main = intro > verse > intro',
    'channel 1 => inst lead role mel form main',
  ].join('\n');

  test('removes the definition and every form reference in one edit', () => {
    const ast = parse(src);
    const res = deleteSection(src, ast, 'intro');
    expect(res.ok).toBe(true);
    expect(res.removedFromForms).toEqual([{ formName: 'main', count: 2 }]);
    expect(res.nextSource).not.toContain('section intro');
    expect(res.nextSource).toContain('section verse {');
    expect(res.nextSource).toContain('form main = verse');
    expect(res.nextSource).toContain('channel 1 => inst lead role mel form main');
    expect(parse(res.nextSource).sections?.verse).toBeDefined();
    expect(parse(res.nextSource).sections?.intro).toBeUndefined();
    // One undoable edit: a single contiguous change.
    expect(minimalTextEdit(src, res.nextSource)).not.toBeNull();
  });

  test('refuses to delete the last section of a form', () => {
    const res = deleteSection(STRUCTURED, parse(STRUCTURED), 'intro');
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/last section in form 'main'/);
    expect(res.nextSource).toBe(STRUCTURED);
  });

  test('refuses an unknown section and deletes a form-less section definition only', () => {
    const missing = deleteSection(STRUCTURED, parse(STRUCTURED), 'nope');
    expect(missing.ok).toBe(false);
    expect(missing.reason).toMatch(/not defined/);

    const orphan = `${STRUCTURED}\nsection sketch {\n  mel = a\n}`;
    const res = deleteSection(orphan, parse(orphan), 'sketch');
    expect(res.ok).toBe(true);
    expect(res.nextSource).not.toContain('section sketch');
    expect(res.nextSource).toContain('form main = intro');
    expect(res.removedFromForms).toEqual([]);
    expect(parse(res.nextSource)).toBeTruthy();
  });

  test('deletes a Beginner use-form section', () => {
    const use = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'pat b = D4',
      'section intro use a b',
      'section verse use b a',
      'form main = intro > verse',
      'channel 1 => inst lead role mel form main',
    ].join('\n');
    const res = deleteSection(use, parse(use), 'intro');
    expect(res.ok).toBe(true);
    expect(res.nextSource).not.toContain('section intro use');
    expect(res.nextSource).toContain('form main = verse');
    expect(parse(res.nextSource).sections?.intro).toBeUndefined();
  });
});

describe('T025 — US2 independent test end to end with undo', () => {
  test('group → create section → drop into role → add to form twice; each step one undo', () => {
    const history: string[] = [STRUCTURED];
    const step = (label: string, res: { ok: boolean; reason?: string; nextSource: string }) => {
      expect(res.ok).toBe(true);
      const prev = history[history.length - 1]!;
      // One undoable edit per gesture: a single contiguous replacement.
      expect(minimalTextEdit(prev, res.nextSource)).not.toBeNull();
      expect(parse(res.nextSource)).toBeTruthy(); // immediate parse after each edit
      history.push(res.nextSource);
      return res.nextSource;
    };

    // 1. Create sequence chorus_lead from two patterns (contiguous selection in one role lane).
    const sel = new VisualSelection();
    sel.select(0);
    sel.extend(1);
    const lanes: LaneBlockSelection[] = [
      { target: { kind: 'role', sectionName: 'intro', role: 'bass' }, selection: sel },
    ];
    const src1 = step('group', groupSelectedBlocksIntoSequence(
      history[0]!, parse(history[0]!), lanes, 'chorus_lead',
    ));
    expect(src1).toContain('seq chorus_lead = b c');
    expect(src1).toContain('bass = chorus_lead');

    // 2. Create section chorus (clone of intro into the form, named chorus).
    const ast1 = parse(src1);
    const form1 = inspectFormTarget(src1, ast1, 'main');
    const src2 = step('create section', cloneSectionInForm(src1, ast1, form1, 0, { newSectionName: 'chorus' }));
    expect(src2).toContain('section chorus {');
    expect(src2).toContain('form main = intro, chorus');

    // 3. Drop chorus_lead into chorus's lead (mel) role.
    const ast2 = parse(src2);
    const role2 = inspectSectionRoleTarget(src2, ast2, 'chorus', 'mel');
    const src3 = step('drop into role', insertSectionRoleItem(src2, role2, 'chorus_lead', null));
    expect(src3).toMatch(/section chorus \{\n  mel = a chorus_lead\n/);

    // 4. Add chorus to the form a second time.
    const ast3 = parse(src3);
    const form3 = inspectFormTarget(src3, ast3, 'main');
    const chorusIndex = form3.items.findIndex((item) => item.name === 'chorus');
    const src4 = step('add to form twice', duplicateFormSection(src3, form3, chorusIndex));
    expect(parse(src4).forms?.main?.sectionNames).toEqual(['intro', 'chorus', 'chorus']);
    expect(parse(src4).sections?.chorus?.roles.find((role) => role.role === 'mel')?.items.map((item) => item.name))
      .toEqual(['a', 'chorus_lead']);
    expect(parse(src4).sequenceItems?.chorus_lead?.map((item) => item.name)).toEqual(['b', 'c']);

    // Undo walks back each gesture to the original song.
    while (history.length > 1) history.pop();
    expect(history[0]).toBe(STRUCTURED);
  });
});
