import {
  KNOB_BAR_AUTO_MIN_WIDTH,
  STEP_ROW_BREAK,
  normalizeKnobBarPlacement,
  normalizeNoteLengthShrink,
  normalizeStepRowLayout,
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

  test('auto knob placement is CSS-driven from 1100px of panel width (mockups 01)', () => {
    // The dock/below decision lives in a container query in styles.css; this
    // constant is the contract between the setting and that rule.
    expect(KNOB_BAR_AUTO_MIN_WIDTH).toBe(1100);
    expect(normalizeKnobBarPlacement('auto')).toBe('auto');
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

});
