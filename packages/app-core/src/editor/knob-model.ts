/**
 * Knob-bar page model (117 FR-013). Maps a selection (note, pattern, or
 * instrument) to NOTE / VIB / ARP / BEND / SOUND / SWEEP / PATTERN pages of up
 * to four parameters. Instrument labels and ranges come from the chip editor
 * schema; effect labels come from the shared effect catalog. The model is pure:
 * it describes what a knob writes, not how the editor applies it.
 */

import { EFFECT_CATALOG } from './tracker-effect-catalog.js';
import { resolveInstrumentEditorSchema } from './instrument-editor-schema.js';

export type KnobPageId = 'NOTE' | 'VIB' | 'ARP' | 'BEND' | 'SOUND' | 'SWEEP' | 'PATTERN';

export type KnobTarget = 'note' | 'effect' | 'instrument';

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

function detentsFor(values: string[] | undefined): string[] | undefined {
  return values && values.length > 0 ? [...values] : undefined;
}

/** Instrument SOUND / SWEEP pages derived from the chip editor schema. */
function instrumentPages(chip: string): KnobPage[] {
  const schema = resolveInstrumentEditorSchema(chip);
  const fields = schema.fields ?? [];
  const pages: KnobPage[] = [];

  if (chip === 'gameboy') {
    const byName = (name: string) => fields.find((field) => field.name === name);
    const soundKnobs: KnobParam[] = [];
    for (const name of ['duty', 'vol', 'env', 'env_period']) {
      const field = byName(name);
      if (!field) continue;
      soundKnobs.push({
        id: `inst.${name}`,
        label: field.label ?? name,
        target: 'instrument',
        property: name,
        detents: detentsFor(field.values),
      });
    }
    if (soundKnobs.length > 0) pages.push({ id: 'SOUND', label: 'Sound', knobs: soundKnobs });

    const sweep = byName('sweep');
    if (sweep) {
      pages.push({
        id: 'SWEEP',
        label: 'Sweep',
        knobs: [
          { id: 'inst.sweep.time', label: 'Time', target: 'instrument', property: 'sweep' },
          { id: 'inst.sweep.direction', label: 'Direction', target: 'instrument', property: 'sweep', detents: ['up', 'down'] },
          { id: 'inst.sweep.shift', label: 'Shift', target: 'instrument', property: 'sweep' },
        ],
      });
    }
    return pages;
  }

  // Generic fallback: first four non-envelope/non-sweep fields on SOUND.
  const soundFields = fields.filter((field) => !field.nav && field.widget !== 'envelope' && field.widget !== 'sweep').slice(0, 4);
  if (soundFields.length > 0) {
    pages.push({
      id: 'SOUND',
      label: 'Sound',
      knobs: soundFields.map((field) => ({
        id: `inst.${field.name}`,
        label: field.label ?? field.name,
        target: 'instrument',
        property: field.name,
        detents: detentsFor(field.values),
      })),
    });
  }
  return pages;
}

/**
 * Knob pages for a selection on `chip`. `kind` selects the note/instrument
 * family; note effect pages (VIB / ARP / BEND) are shared across chips.
 */
export function knobPagesForSelection(
  kind: 'pulse-note' | 'wave-note' | 'noise-note' | 'pattern' | 'pulse-instrument' | 'wave-instrument' | 'noise-instrument',
  chip: string,
): KnobPage[] {
  const pages: KnobPage[] = [];
  const instrument = (id: string, label: string, property: string, detents?: string[]): KnobParam =>
    ({ id, label, target: 'instrument', property, detents });

  if (kind === 'pattern') {
    pages.push({
      id: 'PATTERN',
      label: 'Pattern',
      knobs: [
        { id: 'pat.length', label: 'Length', target: 'note' },
        instrument('pat.inst', 'Instrument', 'inst'),
      ],
    });
    return pages;
  }

  if (kind.endsWith('-instrument')) {
    return instrumentPages(chip);
  }

  if (kind === 'noise-note') {
    pages.push({
      id: 'NOTE',
      label: 'Note',
      knobs: [
        { id: 'note.length', label: 'Length', target: 'note' },
        { id: 'note.pan', label: 'Pan', target: 'effect', effectId: 'pan', effectIndex: 0 },
        instrument('note.inst', 'Instrument', 'inst'),
      ],
    });
  } else {
    pages.push({
      id: 'NOTE',
      label: 'Note',
      knobs: [
        { id: 'note.pitch', label: 'Pitch', target: 'note' },
        { id: 'note.length', label: 'Length', target: 'note' },
        instrument('note.inst', 'Instrument', 'inst'),
        { id: 'note.pan', label: 'Pan', target: 'effect', effectId: 'pan', effectIndex: 0 },
      ],
    });
  }

  pages.push(effectPage('VIB', 'Vibrato', 'vib', [0, 1, 2, 4]));
  pages.push(effectPage('ARP', 'Arpeggio', 'arp', [0, 1, 2]));
  pages.push(effectPage('BEND', 'Bend', 'bend', [0, 1]));
  return pages;
}
