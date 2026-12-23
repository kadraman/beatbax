import { parse } from '@beatbax/engine/parser';
import { insertSectionRoleItemAtGap, inspectSectionRoleTarget } from '@beatbax/app-core/editor/section-form-writeback';
import {
  blockSequenceTarget,
  insertArrangementAtGap,
  isCopyModifier,
  moveArrangementToGap,
  moveSectionRoleToGap,
  endArrangeDrag,
  readArrangeDrag,
  setArrangeDrag,
  transferArrangementToGap,
  type ArrangeDragEvent,
} from '../src/renderer/src/lib/arrangement-drag';

const SRC = [
  'chip gameboy',
  'inst lead type=pulse1',
  'pat a = C4 D4',
  'pat b = E4 F4',
  'pat c = G4 A4',
  'seq one = a b:oct(-1) c',
  'seq two = c a',
  'channel 1 => inst lead seq one',
  'channel 2 => inst lead seq two',
  '',
].join('\n');

function drag(init?: { altKey?: boolean; ctrlKey?: boolean; seal?: boolean }): ArrangeDragEvent {
  const store = new Map<string, string>();
  const types: string[] = [];
  const dataTransfer = {
    setData: (type: string, value: string) => {
      store.set(type, value);
      if (!types.includes(type)) types.push(type);
    },
    getData: (type: string) => (init?.seal ? '' : store.get(type) ?? ''),
    types,
    effectAllowed: '',
    dropEffect: '',
  } as unknown as DataTransfer;
  return { dataTransfer, altKey: init?.altKey ?? false, ctrlKey: init?.ctrlKey ?? false, metaKey: false };
}

describe('arrangement drag writebacks', () => {
  test('insertArrangementAtGap inserts at the front, middle and end', () => {
    const ast = parse(SRC);
    const front = insertArrangementAtGap(SRC, ast, { kind: 'seq', seqName: 'one' }, { name: 'c', modifiers: [] }, 0);
    expect(front.ok).toBe(true);
    expect(front.nextSource).toContain('seq one = c a b:oct(-1) c');

    const middle = insertArrangementAtGap(SRC, ast, { kind: 'seq', seqName: 'one' }, { name: 'c', modifiers: [] }, 2);
    expect(middle.nextSource).toContain('seq one = a b:oct(-1) c c');

    const end = insertArrangementAtGap(SRC, ast, { kind: 'seq', seqName: 'one' }, { name: 'c', modifiers: [] }, 3);
    expect(end.nextSource).toContain('seq one = a b:oct(-1) c c');
  });

  test('moveArrangementToGap reorders forward and backward within a lane', () => {
    const ast = parse(SRC);
    const forward = moveArrangementToGap(SRC, ast, { kind: 'seq', seqName: 'one' }, 0, 3);
    expect(forward.ok).toBe(true);
    expect(forward.nextSource).toContain('seq one = b:oct(-1) c a');

    const backward = moveArrangementToGap(SRC, ast, { kind: 'seq', seqName: 'one' }, 2, 0);
    expect(backward.nextSource).toContain('seq one = c a b:oct(-1)');
  });

  test('transferArrangementToGap moves across lanes preserving modifiers', () => {
    const ast = parse(SRC);
    const res = transferArrangementToGap(
      SRC, ast, { kind: 'seq', seqName: 'one' }, 1, { kind: 'seq', seqName: 'two' }, 0, false,
    );
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq one = a c');
    expect(res.nextSource).toContain('seq two = b:oct(-1) c a');
  });

  test('transferArrangementToGap copies a linked duplicate across lanes', () => {
    const ast = parse(SRC);
    const res = transferArrangementToGap(
      SRC, ast, { kind: 'seq', seqName: 'one' }, 1, { kind: 'seq', seqName: 'two' }, 2, true,
    );
    expect(res.ok).toBe(true);
    expect(res.nextSource).toContain('seq one = a b:oct(-1) c');
    expect(res.nextSource).toContain('seq two = c a b:oct(-1)');
  });

  test('transferArrangementToGap refuses to empty the source on a move', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq one = a',
      'seq two = a',
      'channel 1 => inst lead seq one',
      'channel 2 => inst lead seq two',
      '',
    ].join('\n');
    const ast = parse(src);
    const res = transferArrangementToGap(
      src, ast, { kind: 'seq', seqName: 'one' }, 0, { kind: 'seq', seqName: 'two' }, 1, false,
    );
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/last item/i);
  });

  test('refuses read-only cat() lanes', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'pat b = D4',
      'seq inner = a b',
      'seq outer = cat(inner, inner)',
      'channel 1 => inst lead seq outer',
      '',
    ].join('\n');
    const ast = parse(src);
    const res = insertArrangementAtGap(src, ast, { kind: 'seq', seqName: 'outer' }, { name: 'a', modifiers: [] }, 0);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/cat\(\)/);
  });

  test('blockSequenceTarget maps seq vs channel sources', () => {
    expect(blockSequenceTarget({
      kind: 'block', channelId: 1, seqName: 'one', patName: 'a', channelItemIndex: 0, repeatIndex: 0, itemIndexInSeq: 1, startStep: 0, endStep: 4,
    })).toEqual({ kind: 'seq', seqName: 'one' });
    expect(blockSequenceTarget({
      kind: 'block', channelId: 1, seqName: null, patName: 'a', channelItemIndex: 0, repeatIndex: 0, itemIndexInSeq: 0, startStep: 0, endStep: 4,
    })).toEqual({ kind: 'channel', channelId: 1 });
  });
});

describe('arrangement drag transport', () => {
  afterEach(() => endArrangeDrag());

  test('round-trips a bank payload through dataTransfer', () => {
    const event = drag();
    setArrangeDrag(event, { kind: 'bank', item: 'pat', name: 'bass' });
    expect(readArrangeDrag(event)).toEqual({ kind: 'bank', item: 'pat', name: 'bass' });
  });

  test('rejects foreign mime payloads', () => {
    const event = drag();
    event.dataTransfer.setData('text/plain', 'nope');
    expect(readArrangeDrag(event)).toBeNull();
  });

  test('dragover can read a bank payload when Chromium seals getData', () => {
    const event = drag({ seal: true });
    setArrangeDrag(event, { kind: 'bank', item: 'pat', name: 'bass' });
    expect(readArrangeDrag(event)).toEqual({ kind: 'bank', item: 'pat', name: 'bass' });
    endArrangeDrag();
    expect(readArrangeDrag(event)).toBeNull();
  });

  test('copy modifier follows Ctrl on non-Mac platforms', () => {
    expect(isCopyModifier(drag({ ctrlKey: true }))).toBe(true);
    expect(isCopyModifier(drag({ altKey: true }))).toBe(false);
  });
});

const SECTION_SRC = [
  'chip gameboy',
  'inst lead type=pulse1',
  'pat a = C4 D4',
  'pat b = E4 F4',
  'pat c = G4 A4',
  'section theme {',
  '  mel = a b',
  '  harm = c',
  '}',
  'section build {',
  '  mel = c a',
  '}',
  'form main = theme > build',
  'channel 1 => inst lead role mel form main',
  '',
].join('\n');

describe('section role drag writebacks (spec 127 FR-005)', () => {
  const roleModel = (section: string, role: string) => {
    const ast = parse(SECTION_SRC);
    return inspectSectionRoleTarget(SECTION_SRC, ast, section, role);
  };

  test('insertSectionRoleItemAtGap inserts at the front, middle and end of a role', () => {
    const front = insertSectionRoleItemAtGap(SECTION_SRC, roleModel('theme', 'mel'), 'c', 0);
    expect(front.ok).toBe(true);
    expect(front.nextSource).toMatch(/section theme \{\s*mel = c\s+a\s+b/);

    const middle = insertSectionRoleItemAtGap(SECTION_SRC, roleModel('theme', 'mel'), 'c', 1);
    expect(middle.ok).toBe(true);
    expect(middle.nextSource).toMatch(/section theme \{\s*mel = a\s+c\s+b/);

    const end = insertSectionRoleItemAtGap(SECTION_SRC, roleModel('theme', 'mel'), 'c', 2);
    expect(end.ok).toBe(true);
    expect(end.nextSource).toMatch(/section theme \{\s*mel = a\s+b\s+c/);
  });

  test('insertSectionRoleItemAtGap refuses undefined pattern names', () => {
    const res = insertSectionRoleItemAtGap(SECTION_SRC, roleModel('theme', 'mel'), 'nope', 0);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('not defined');
    expect(res.nextSource).toBe(SECTION_SRC);
  });

  test('moveSectionRoleToGap reorders within a role and linked-copies on copy', () => {
    const moved = moveSectionRoleToGap(SECTION_SRC, roleModel('theme', 'mel'), 0, 2, false);
    expect(moved.ok).toBe(true);
    expect(moved.nextSource).toMatch(/section theme \{\s*mel = b\s+a/);

    const copied = moveSectionRoleToGap(SECTION_SRC, roleModel('theme', 'mel'), 0, 2, true);
    expect(copied.ok).toBe(true);
    expect(copied.nextSource).toMatch(/section theme \{\s*mel = a\s+b\s+a/);
  });

  test('moveSectionRoleToGap refuses an out-of-range index', () => {
    const res = moveSectionRoleToGap(SECTION_SRC, roleModel('theme', 'mel'), 5, 0, false);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('out of range');
    expect(res.nextSource).toBe(SECTION_SRC);
  });
});
