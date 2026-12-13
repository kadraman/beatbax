/**
 * step-editor-options — pure layout and length options for the Desktop step
 * editor (spec 118 follow-up): how step cells are laid out, where the knob bar
 * sits, and what a shorter note does with the cells it releases.
 *
 * The atoms that persist these choices live in `stores/settings.store.ts`; this
 * module holds the types, defaults, normalizers and the two decisions that are
 * worth testing without a DOM.
 */

/** Step cells break into rows of 16 (specs/global/ui-vocabulary.md). */
export const STEP_ROW_BREAK = 16;

/**
 * Panel width from which the `auto` knob-bar placement docks the bar beside the
 * steps (the 1920 sequence-page mockup) instead of below them (the 1024 one).
 * Enforced by a container query in `apps/desktop/src/renderer/src/styles.css`
 * (`@container bb-tracker (min-width: 1100px)`), so it tracks the real panel
 * width without measuring in JS.
 */
export const KNOB_BAR_AUTO_MIN_WIDTH = 1100;

/**
 * What a shrinking note length does with the cells it releases.
 * - `rests`: release them back to rests (the pattern keeps its length and stays
 *   aligned with the other channels).
 * - `delete`: remove them, so later cells shift left and the pattern shortens.
 */
export type NoteLengthShrink = 'rests' | 'delete';
export const NOTE_LENGTH_SHRINK_DEFAULT: NoteLengthShrink = 'rests';

export function normalizeNoteLengthShrink(value: unknown): NoteLengthShrink {
  return value === 'delete' ? 'delete' : NOTE_LENGTH_SHRINK_DEFAULT;
}

/**
 * Where the knob bar sits: `below` the steps (narrow windows), `right` of them
 * (wide windows, 01-sequence-page-1920 mockup) or `auto` — dock right from
 * {@link KNOB_BAR_AUTO_MIN_WIDTH}px of panel width up (CSS container query).
 */
export type KnobBarPlacement = 'auto' | 'below' | 'right';
export const KNOB_BAR_PLACEMENT_DEFAULT: KnobBarPlacement = 'auto';

export function normalizeKnobBarPlacement(value: unknown): KnobBarPlacement {
  if (value === 'below' || value === 'right') return value;
  return KNOB_BAR_PLACEMENT_DEFAULT;
}

/**
 * Step rows: `wrap` breaks them into rows of 16 (current behaviour), `scroll`
 * keeps one row and lets the grid scroll sideways.
 */
export type StepRowLayout = 'wrap' | 'scroll';
export const STEP_ROW_LAYOUT_DEFAULT: StepRowLayout = 'wrap';

export function normalizeStepRowLayout(value: unknown): StepRowLayout {
  return value === 'scroll' ? 'scroll' : STEP_ROW_LAYOUT_DEFAULT;
}

/** Split steps into display rows for the chosen layout. */
export function stepRows<T>(steps: readonly T[], layout: StepRowLayout, breakSize = STEP_ROW_BREAK): T[][] {
  if (steps.length === 0) return [];
  const size = Math.max(1, Math.floor(breakSize));
  if (layout === 'scroll') return [[...steps]];
  const rows: T[][] = [];
  for (let i = 0; i < steps.length; i += size) rows.push(steps.slice(i, i + size));
  return rows;
}
