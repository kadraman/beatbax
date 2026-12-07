/**
 * Together-window model for the step editor (117 FR-011). Consumes the 113
 * All-Channels slice matrix and derives loop-restart markers, continues flags,
 * the editable mask (first pass of the selected pattern only), and an optional
 * capped Cycle window (lowest common multiple of row pattern lengths).
 */

import type { SliceStepMatrix, SliceChannelRow } from './slice-step-matrix.js';

export const CYCLE_WINDOW_CAP = 64;

export interface TogetherRowModel {
  channelId: number;
  /** Distinct pattern lengths observed on this row (used for the Cycle window). */
  patternLengths: number[];
  /** Song steps where a shorter pattern loops back to its first step. */
  loopRestartSteps: number[];
  /** True when this row's pattern extends past the window end. */
  continues: boolean;
  /** Song steps editable for the selected pattern (first pass only). */
  editableSteps: number[];
}

export interface TogetherWindowModel {
  window: { startStep: number; endStep: number };
  useCycle: boolean;
  /** Requested cycle length (capped), or the window length when not cycling. */
  cycleLength: number;
  cycleCapped: boolean;
  cycleWarning?: string;
  rows: TogetherRowModel[];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.floor(a));
  let y = Math.abs(Math.floor(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0 ? 1 : x;
}

function lcm(a: number, b: number): number {
  return Math.abs(Math.floor(a) * Math.floor(b)) / gcd(a, b);
}

function rowPatternLengths(row: SliceChannelRow): number[] {
  const lengths = new Set<number>();
  let run = 0;
  for (const cell of row.cells) {
    if (cell.localStep === 0 && run > 0) {
      lengths.add(run);
      run = 0;
    }
    run += 1;
  }
  if (run > 0) lengths.add(run);
  return [...lengths].filter((n) => n > 0);
}

export function computeTogetherWindow(
  matrix: SliceStepMatrix,
  selectedPattern: string | null,
  useCycle: boolean,
): TogetherWindowModel {
  const rows: TogetherRowModel[] = matrix.rows.map((row) => {
    const loopRestartSteps: number[] = [];
    const editableSteps: number[] = [];
    for (const cell of row.cells) {
      if (cell.localStep === 0 && cell.passIndex > 0) loopRestartSteps.push(cell.songStep);
      if (selectedPattern && cell.patName === selectedPattern && !cell.isGhostRepeat && !cell.readOnlyReason) {
        editableSteps.push(cell.songStep);
      }
    }
    return {
      channelId: row.channelId,
      patternLengths: rowPatternLengths(row),
      loopRestartSteps,
      continues: row.channelEndStep > matrix.window.endStep,
      editableSteps,
    };
  });

  const windowLength = Math.max(1, matrix.window.endStep - matrix.window.startStep);
  let cycleLength = windowLength;
  let cycleCapped = false;
  let cycleWarning: string | undefined;
  if (useCycle) {
    const lengths = [...new Set(rows.flatMap((row) => row.patternLengths))].filter((n) => n > 0);
    let value = lengths.length > 0 ? lengths.reduce(lcm, 1) : windowLength;
    if (value > CYCLE_WINDOW_CAP) {
      cycleCapped = true;
      cycleWarning = `Cycle length ${value} exceeds the ${CYCLE_WINDOW_CAP}-step cap; using the block window instead.`;
      value = windowLength;
    }
    cycleLength = value;
  }

  return {
    window: matrix.window,
    useCycle,
    cycleLength,
    cycleCapped,
    cycleWarning,
    rows,
  };
}
