jest.mock('@beatbax/engine/parser', () => jest.requireActual('../../engine/src/parser/index.ts'));

import { parse } from '@beatbax/engine/parser';
import { projectSliceStepMatrix } from '../src/editor/slice-step-matrix.js';
import { computeTogetherWindow, CYCLE_WINDOW_CAP } from '../src/editor/together-window.js';

function songModelFromAst(ast: any) {
  return {
    channels: (ast.channels ?? []).map((ch: any) => ({ id: ch.id, defaultInstrument: ch.inst, events: [] })),
    pats: Object.fromEntries(Object.entries(ast.pats ?? {}).map(([name, tokens]) => [name, tokens])),
  };
}

describe('computeTogetherWindow', () => {
  test('marks loop restarts, continues, and the editable first-pass mask', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat lead = C5 D5 E5 F5 G5 A5 B5 C6 D6 E6 F6 G6 A6 B6 C7 D7',
      'pat bass = C2 D2 E2 F2',
      'channel 1 => inst lead seq lead',
      'channel 2 => inst bass seq bass*4',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, { startStep: 0, endStep: 16 });
    const model = computeTogetherWindow(matrix, 'bass', false);
    const bass = model.rows.find((row) => row.channelId === 2)!;
    const lead = model.rows.find((row) => row.channelId === 1)!;
    expect(bass.loopRestartSteps).toEqual([4, 8, 12]);
    expect(bass.continues).toBe(false);
    expect(lead.continues).toBe(false);
    // Only the selected pattern's first pass is editable.
    expect(bass.editableSteps).toEqual([0, 1, 2, 3]);
    expect(lead.editableSteps).toEqual([]);
  });

  test('cycle window is the LCM of row lengths and caps with a warning', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      'pat lead = C5 D5 E5 F5',
      'pat bass = C2 D2',
      'channel 1 => inst lead seq lead',
      'channel 2 => inst bass seq bass*4',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, { startStep: 0, endStep: 8 });
    const model = computeTogetherWindow(matrix, 'bass', true);
    expect(model.cycleCapped).toBe(false);
    expect(model.cycleLength).toBe(4); // LCM of 4 and 2
    expect(model.cycleWarning).toBeUndefined();
  });

  test('falls back to the block window when the LCM exceeds the cap', () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'inst bass type=wave',
      `pat lead = ${Array.from({ length: CYCLE_WINDOW_CAP + 1 }, () => 'C5').join(' ')}`,
      'pat bass = C2 D2 E2 F2 G2 A2 B2',
      'channel 1 => inst lead seq lead',
      'channel 2 => inst bass seq bass*4',
    ].join('\n');
    const ast = parse(src);
    const matrix = projectSliceStepMatrix(src, songModelFromAst(ast), ast, { startStep: 0, endStep: CYCLE_WINDOW_CAP });
    const model = computeTogetherWindow(matrix, 'bass', true);
    expect(model.cycleCapped).toBe(true);
    expect(model.cycleWarning).toMatch(/cap/);
    expect(model.cycleLength).toBe(CYCLE_WINDOW_CAP);
  });
});
