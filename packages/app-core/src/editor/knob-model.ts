/**
 * Knob-bar page model (117 FR-013). Maps a selection (note, pattern, or
 * instrument) to NOTE / VIB / ARP / BEND / SOUND / SWEEP / PATTERN pages of up
 * to four parameters. Instrument labels and ranges come from the chip editor
 * schema; effect labels come from the shared effect catalog. The model is pure:
 * it describes what a knob writes, not how the editor applies it.
 */

import { EFFECT_CATALOG } from './tracker-effect-catalog.js';

export type KnobPageId = 'NOTE' | 'VIB' | 'ARP' | 'BEND' | 'SOUND' | 'SWEEP' | 'PATTERN';

export type KnobTarget = 'note' | 'effect' | 'instrument';

/**
 * Length knobs (note length, pattern length) detent at whole steps and sweep
 * 1..64 across the full 270° turn — 64 is the step-window display cap (FR-011).
 * Longer values clamp to the top of the dial instead of hiding at 0%.
 */
export const KNOB_LENGTH_MAX = 64;
export const KNOB_LENGTH_DETENTS: string[] = Array.from(
  { length: KNOB_LENGTH_MAX },
  (_, i) => String(i + 1),
);

export interface KnobParam {
  /** Stable id used by the write command. */
  id: string;
  label: string;
  /** Where the knob writes. */
  target: KnobTarget;
  /** Effect catalog id when the knob edits a named/inline effect parameter. */
  effectId?: string;
  /** 0-based effect parameter index. */
  effectIndex?: number;
  /** Instrument property name when `target === 'instrument'`. */
  property?: string;
  /** Detent options (enumerated values) or a numeric step. */
  detents?: string[] | number;
  /** Unsupported on this chip; render disabled with this reason. */
  unsupported?: string;
}

export interface KnobPage {
  id: KnobPageId;
  label: string;
  knobs: KnobParam[];
}

function effectPage(id: KnobPageId, label: string, effectId: string, indexes: number[]): KnobPage {
  const entry = EFFECT_CATALOG.find((catalog) => catalog.id === effectId);
  const knobs: KnobParam[] = indexes.map((index) => {
    const param = entry?.params[index];
    return {
      id: `${effectId}.${param?.name ?? index}`,
      label: param?.label ?? `Param ${index + 1}`,
      target: 'effect',
      effectId,
      effectIndex: index,
      detents: param?.options ? [...param.options] : undefined,
    };
  });
  return { id, label, knobs };
}

/** Instrument SOUND / SWEEP pages derived from the chip editor schema. */
/**
 * Knob pages for a selection on `chip`. Only note-level and pattern-level
 * parameters are knobbed — instrument sound is owned by the Instrument Editor
 * (118 audit: SOUND/SWEEP knobs duplicated it and corrupted composite fields).
 * Pan is chip-aware: Game Boy pans its hardware outputs (`gb:pan:L/C/R`),
 * other chips use the stereo `pan=-1..1` effect.
 */
export function knobPagesForSelection(
  kind: 'pulse-note' | 'wave-note' | 'noise-note' | 'pattern',
  chip: string,
): KnobPage[] {
  const pages: KnobPage[] = [];
  const isGameboy = chip === 'gameboy' || chip === 'gb' || chip === 'dmg';
  const panKnob: KnobParam = isGameboy
    ? { id: 'note.pan', label: 'Pan', target: 'effect', effectId: 'gb:pan', effectIndex: 0, detents: ['L', 'C', 'R'] }
    : { id: 'note.pan', label: 'Pan', target: 'effect', effectId: 'pan', effectIndex: 0 };

  if (kind === 'pattern') {
    pages.push({
      id: 'PATTERN',
      label: 'Pattern',
      knobs: [
        { id: 'pat.length', label: 'Length', target: 'note', detents: KNOB_LENGTH_DETENTS },
        { id: 'pat.inst', label: 'Instrument', target: 'instrument', property: 'inst' },
      ],
    });
    return pages;
  }

  if (kind === 'noise-note') {
    pages.push({
      id: 'NOTE',
      label: 'Note',
      knobs: [
        { id: 'note.length', label: 'Length', target: 'note', detents: KNOB_LENGTH_DETENTS },
        panKnob,
      ],
    });
  } else {
    pages.push({
      id: 'NOTE',
      label: 'Note',
      knobs: [
        { id: 'note.pitch', label: 'Pitch', target: 'note' },
        { id: 'note.length', label: 'Length', target: 'note', detents: KNOB_LENGTH_DETENTS },
        panKnob,
      ],
    });
  }

  // Effect pages expose only the parameters a rotary knob can express sanely;
  // the full effect editor stays in the Effects dialog.
  pages.push(effectPage('VIB', 'Vibrato', 'vib', [0, 1]));
  pages.push({
    id: 'ARP',
    label: 'Arpeggio',
    knobs: [{ id: 'arp.offsets', label: 'Semitone offsets', target: 'effect', effectId: 'arp', effectIndex: 0 }],
  });
  pages.push({
    id: 'BEND',
    label: 'Bend',
    knobs: [{ id: 'bend.semitones', label: 'Semitones', target: 'effect', effectId: 'bend', effectIndex: 0 }],
  });
  return pages;
}
