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

/** Width reserved for the knob bar when it docks beside the steps. */
export const KNOB_BAR_DOCK_WIDTH = 264;

/** Step editor horizontal padding plus the gap to the docked knob bar. */
const EDITOR_GUTTER = 32;

/** Gap between two step cells (`display: flex; gap: 4px`). */
const STEP_CELL_GAP = 4;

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
 * (wide windows, 01-sequence-page-1920 mockup) or `auto` — dock right only when
 * the steps still get a full row of 16 cells at the current cell size.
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

/** Panel width the steps need to keep one full row of 16 cells beside the knobs. */
export function dockedKnobBarMinWidth(cellMinWidth: number, breakSize = STEP_ROW_BREAK): number {
  return breakSize * (cellMinWidth + STEP_CELL_GAP) + EDITOR_GUTTER + KNOB_BAR_DOCK_WIDTH;
}

/**
 * Resolve `auto` to a concrete placement: dock the knob bar beside the steps
 * only when the steps still get a full row of 16 cells; otherwise keep it below,
 * where it does not steal width from them.
 */
export function resolveKnobBarPlacement(
  placement: KnobBarPlacement,
  panelWidth: number,
  cellMinWidth: number,
): 'below' | 'right' {
  if (placement !== 'auto') return placement;
  if (!Number.isFinite(panelWidth) || panelWidth <= 0) return 'below';
  return panelWidth >= dockedKnobBarMinWidth(cellMinWidth) ? 'right' : 'below';
}
