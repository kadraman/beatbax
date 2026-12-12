import {
  KNOB_BAR_DOCK_WIDTH,
  STEP_ROW_BREAK,
  dockedKnobBarMinWidth,
  normalizeKnobBarPlacement,
  normalizeNoteLengthShrink,
  normalizeStepRowLayout,
  resolveKnobBarPlacement,
  stepRows,
} from '../src/editor/step-editor-options';

describe('step-editor-options', () => {
  test('normalizers fall back to the defaults for unknown values', () => {
    expect(normalizeNoteLengthShrink('delete')).toBe('delete');
    expect(normalizeNoteLengthShrink('rests')).toBe('rests');
    expect(normalizeNoteLengthShrink('nope')).toBe('rests');
    expect(normalizeNoteLengthShrink(undefined)).toBe('rests');

    expect(normalizeKnobBarPlacement('right')).toBe('right');
    expect(normalizeKnobBarPlacement('below')).toBe('below');
    expect(normalizeKnobBarPlacement('sideways')).toBe('auto');

    expect(normalizeStepRowLayout('scroll')).toBe('scroll');
    expect(normalizeStepRowLayout('wrap')).toBe('wrap');
    expect(normalizeStepRowLayout(7)).toBe('wrap');
  });

  test('stepRows wraps at 16 by default and keeps one row for scroll', () => {
    const steps = Array.from({ length: 32 }, (_, i) => i);
    const wrapped = stepRows(steps, 'wrap');
    expect(wrapped).toHaveLength(2);
    expect(wrapped[0]).toHaveLength(STEP_ROW_BREAK);
    expect(wrapped[0][0]).toBe(0);
    expect(wrapped[1][15]).toBe(31);

    const single = stepRows(steps, 'scroll');
    expect(single).toHaveLength(1);
    expect(single[0]).toHaveLength(32);

    expect(stepRows([], 'wrap')).toEqual([]);
    expect(stepRows([], 'scroll')).toEqual([]);
  });

  test('auto knob placement docks beside the steps only when a full row still fits', () => {
    const md = 42; // CELL_MIN_WIDTH.md
    const min = dockedKnobBarMinWidth(md);
    expect(min).toBe(STEP_ROW_BREAK * (md + 4) + 32 + KNOB_BAR_DOCK_WIDTH);

    expect(resolveKnobBarPlacement('auto', min - 1, md)).toBe('below');
    expect(resolveKnobBarPlacement('auto', min, md)).toBe('right');
    // Narrow (1024 mockup) stays below; wide (1920 mockup) docks right.
    expect(resolveKnobBarPlacement('auto', 1000, md)).toBe('below');
    expect(resolveKnobBarPlacement('auto', 1600, md)).toBe('right');
    // Smaller cells dock sooner.
    expect(resolveKnobBarPlacement('auto', 1000, 34)).toBe('right');

    // Explicit choices win, and an unmeasured panel never docks.
    expect(resolveKnobBarPlacement('below', 2400, md)).toBe('below');
    expect(resolveKnobBarPlacement('right', 400, md)).toBe('right');
    expect(resolveKnobBarPlacement('auto', 0, md)).toBe('below');
  });
});
