jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import { projectSliceStepMatrix } from '../src/editor/slice-step-matrix.js';

function songModelFromAst(ast: any) {
  return {
    channels: (ast.channels ?? []).map((ch: any) => ({
      id: ch.id,
      defaultInstrument: ch.inst,
      events: [],
    })),
    pats: Object.fromEntries(
      Object.entries(ast.pats ?? {}).map(([name, tokens]) => [name, tokens]),
    ),
  };
}

describe('projectSliceStepMatrix', () => {
  test('aligns exact 16-step windows across channels', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat lead_pat = C5 D5 E5 F5 G5 A5 B5 C6 D6 E6 F6 G6 A6 B6 C7 D7',
      'pat bass_pat = C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4 D4',
      'channel 1 => inst lead seq lead_pat',
      'channel 2 => inst bass seq bass_pat',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, {
      startStep: 0,
      endStep: 16,
    });
    expect(matrix.steps).toHaveLength(16);
    expect(matrix.rows).toHaveLength(2);
    expect(matrix.rows[0]!.cells).toHaveLength(16);
    expect(matrix.rows[0]!.cells[0]).toMatchObject({
      patName: 'lead_pat',
      localStep: 0,
      isGhostRepeat: false,
    });
    expect(matrix.rows[0]!.cells[15]).toMatchObject({ localStep: 15, isGhostRepeat: false });
    expect(matrix.hasLengthMismatch).toBe(false);
  });

  test('marks later passes of a short repeating pattern as ghost repeats', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat arp_motif = C5 E5 G5 C6',
      'channel 1 => inst lead seq arp_motif*4',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, {
      startStep: 0,
      endStep: 16,
    });
    const cells = matrix.rows[0]!.cells;
    expect(cells).toHaveLength(16);
    expect(cells.slice(0, 4).every((c) => !c.isGhostRepeat)).toBe(true);
    expect(cells.slice(4).every((c) => c.isGhostRepeat)).toBe(true);
    expect(cells[4]!.localStep).toBe(0);
    expect(cells[4]!.passIndex).toBeGreaterThan(0);
  });

  test('badges :oct transforms and marks :rev rows read-only', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C5 D5 E5 F5',
      'pat b = G5 A5 B5 C6',
      'seq lead_seq = a:oct(-1) b:rev',
      'channel 1 => inst lead seq lead_seq',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, {
      startStep: 0,
      endStep: 8,
    });
    const cells = matrix.rows[0]!.cells;
    const octCell = cells.find((c) => c.patName === 'a');
    const revCell = cells.find((c) => c.patName === 'b');
    expect(octCell?.transforms.some((t) => /oct/i.test(t))).toBe(true);
    expect(octCell?.readOnlyReason).toBeNull();
    expect(revCell?.readOnlyReason).toMatch(/rev|rot|time-reordering/i);
  });

  test('uses the specific sequence slot, not the first matching pattern name, for transform safety', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C5 D5',
      'seq lead_seq = a a:rev a*2',
      'channel 1 => inst lead seq lead_seq',
    ].join('\n');
    const ast = parse(src);
    const cells = projectSliceStepMatrix(src, songModelFromAst(ast), ast, { startStep: 1, endStep: 8 }).rows[0]!.cells;
    expect(cells[0]).toMatchObject({ songStep: 1, localStep: 1, readOnlyReason: null, isGhostRepeat: false });
    expect(cells[1]?.readOnlyReason).toMatch(/:rev/);
    expect(cells[3]).toMatchObject({ songStep: 4, localStep: 0, readOnlyReason: null, isGhostRepeat: false });
    expect(cells[5]).toMatchObject({ songStep: 6, localStep: 0, readOnlyReason: null, isGhostRepeat: true });
  });

  test('flags channels that end before the window', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat long_pat = C5 D5 E5 F5 G5 A5 B5 C6',
      'pat short_pat = C2 D2',
      'channel 1 => inst lead seq long_pat',
      'channel 2 => inst bass seq short_pat',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, {
      startStep: 0,
      endStep: 8,
    });
    expect(matrix.hasLengthMismatch).toBe(true);
    expect(matrix.rows.find((r) => r.channelId === 2)?.endsEarly).toBe(true);
  });
});
