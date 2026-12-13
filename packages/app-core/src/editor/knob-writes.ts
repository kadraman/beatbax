/**
 * Knob-bar write layer (117 US6 / 118 T041-T043). Pure functions that map a
 * KnobParam + a UI value (string) to the existing pattern-edit write path —
 * `setStep` / `setEffect` / `setInstrumentAtStep` / `setPatternLength` — or to
 * `insertNamedEffect` for "all ×N" named-effect edits. Instrument knobs are
 * returned as a patch for the shared instrument session (T043a); the desktop
 * layer routes them through `instrument-editor:patch` so the 099 Live/Apply
 * flow applies.
 */

import type { AST } from '@beatbax/engine';

import type { KnobParam } from './knob-model.js';
import type { NoteLengthShrink } from './step-editor-options.js';
import {
  draftEffectBody,
  EFFECT_CATALOG,
  formatEffectBody,
  insertNamedEffect,
  parseEffectBody,
} from './tracker-effect-catalog.js';
import {
  instrumentMarkerCoveringStep,
  resolveTrackerInstrumentAtStep,
  setEffect,
  setInstrumentAtStep,
  setPatternLength,
  setStep,
  setStepSpanLength,
  type PatternEditResult,
  type PatternEditorModel,
  type TrackerStep,
} from './pattern-editor-model.js';

export interface KnobWriteContext {
  source: string;
  ast: AST | null;
  model: PatternEditorModel;
  /** Selected step in the active pattern. */
  stepIndex: number;
}

export interface KnobWriteOptions {
  /** Shared named effect: edit this note only (default) or every use. */
  namedScope?: 'note' | 'all';
  /** Allow a shrink that drops pattern steps (the caller prompted first). */
  truncateConfirmed?: boolean;
  /** What a shorter note length does with the cells it releases (default rests). */
  shrink?: NoteLengthShrink;
}

export type KnobWriteResult =
  | { kind: 'edit'; result: PatternEditResult }
  | { kind: 'named-effect-all'; presetName: string; result: PatternEditResult }
  | { kind: 'instrument'; property: string; value: string }
  | { kind: 'needs-truncate-confirm'; currentLength: number; nextLength: number }
  | { kind: 'no-target'; reason: string }
  | { kind: 'unsupported'; reason: string };

const NOTE_OFFSETS: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Semitone number (C4 = 60) for a note token, or null. */
export function tokenToSemitone(token: string): number | null {
  const m = token.match(/^([A-Ga-g]#?)(\d+)?$/);
  if (!m) return null;
  const semi = NOTE_OFFSETS[m[1].toUpperCase()];
  if (semi === undefined) return null;
  const octave = m[2] !== undefined ? Number(m[2]) : 4;
  return (octave + 1) * 12 + semi;
}

export function semitoneToToken(semi: number): string {
  const clamped = Math.max(0, Math.min(127, Math.round(semi)));
  const octave = Math.floor(clamped / 12) - 1;
  return `${NOTE_NAMES[clamped % 12]}${octave}`;
}

/** Note/hit head owning effects at `stepIndex` (sustains resolve to their head). */
export function effectOwnerHead(model: PatternEditorModel, stepIndex: number): TrackerStep | null {
  const step = model.steps[stepIndex];
  if (!step) return null;
  if ((step.kind === 'note' || step.kind === 'hit') && step.spanOffset === 0) return step;
  if (step.kind === 'sustain' && step.spanOffset > 0) {
    const head = model.steps.find((s) => s.spanId === step.spanId && s.spanOffset === 0);
    if (head && (head.kind === 'note' || head.kind === 'hit')) return head;
  }
  return null;
}

/** How many steps across the whole song reference the named effect (as a token or an effect suffix). */
export function countNotesUsingNamedEffect(ast: AST, presetName: string): number {
  let count = 0;
  for (const events of Object.values(ast.patternEvents ?? {})) {
    for (const ev of events as Array<{ kind?: string; value?: string; effects?: string[] }>) {
      if (ev.kind === 'token' && ev.value === presetName) count++;
      else if ((ev.kind === 'note' || ev.kind === 'hit') && ev.effects?.includes(presetName)) count++;
    }
  }
  return count;
}

/** Map a semantic string value to the knob's 0–100 position. */
export function paramToKnobPercent(knob: KnobParam, value: string | null): number {
  if (knob.id === 'note.pitch') {
    // Pitch knob values are semitone numbers (C4 = 60), not note tokens.
    const semi = value !== null ? Number(value) : NaN;
    if (!Number.isFinite(semi)) return 50;
    // C1 (24) .. C7 (96) maps to 0..100
    return Math.max(0, Math.min(100, ((semi - 24) / 72) * 100));
  }
  if (Array.isArray(knob.detents)) {
    if (value === null) return 0;
    const idx = knob.detents.indexOf(value);
    if (idx >= 0) return knob.detents.length > 1 ? (idx / (knob.detents.length - 1)) * 100 : 0;
    // A numeric value beyond the detent list (e.g. a note longer than 64 steps)
    // clamps to the nearest end of the dial instead of hiding at 0%.
    const numeric = knob.detents.every((d) => Number.isFinite(Number(d)));
    const v = Number(value);
    if (numeric && Number.isFinite(v)) return v < Number(knob.detents[0]) ? 0 : 100;
    return 0;
  }
  // Numeric `pan` is a -1..1 stereo position, not 0..100.
  if (knob.effectId === 'pan') {
    const num = value !== null ? Number(value) : NaN;
    if (!Number.isFinite(num)) return 50;
    return Math.max(0, Math.min(100, (num + 1) * 50));
  }
  const num = value !== null ? Number(value) : NaN;
  if (Number.isFinite(num)) return Math.max(0, Math.min(100, num));
  return 0;
}

/** Map a knob 0–100 position back to the semantic string value to write. */
export function knobPercentToParam(knob: KnobParam, percent: number): string {
  const p = Math.max(0, Math.min(100, percent));
  if (knob.id === 'note.pitch') {
    return String(Math.round(24 + (p / 100) * 72));
  }
  if (Array.isArray(knob.detents)) {
    const idx = Math.round((p / 100) * (knob.detents.length - 1));
    return knob.detents[Math.max(0, Math.min(knob.detents.length - 1, idx))];
  }
  if (typeof knob.detents === 'number' && knob.detents > 0) {
    return String(Math.round(p / knob.detents) * knob.detents);
  }
  if (knob.effectId === 'pan') {
    return (p / 50 - 1).toFixed(1);
  }
  return String(Math.round(p));
}

/** Read the current semantic value of a knob, or null when it has no target. */
export function readKnobParam(ctx: KnobWriteContext, knob: KnobParam): string | null {
  const { model, ast, stepIndex } = ctx;
  switch (knob.target) {
    case 'instrument': {
      if (!knob.property) return null;
      if (knob.property === 'inst') {
        return resolveTrackerInstrumentAtStep(model, stepIndex, ast ?? ({} as AST)) ?? null;
      }
      // Real instrument properties are read from the shared session draft by
      // the desktop layer; here we can only report presence.
      return null;
    }
    case 'note': {
      if (knob.id === 'pat.length') return String(model.steps.length);
      if (knob.id === 'pat.inst') {
        if (model.steps.length === 0) return null;
        const marker = instrumentMarkerCoveringStep(model, 0);
        return marker?.kind === 'inline-inst' ? marker.name : null;
      }
      const head = effectOwnerHead(model, stepIndex);
      if (!head) return null;
      if (knob.id === 'note.pitch') {
        const semi = tokenToSemitone(head.token);
        return semi === null ? null : String(semi);
      }
      if (knob.id === 'note.length') return String(head.spanLength);
      if (knob.id === 'note.inst') {
        return resolveTrackerInstrumentAtStep(model, head.stepIndex, ast ?? ({} as AST));
      }
      return null;
    }
    case 'effect': {
      if (knob.effectId === undefined || knob.effectIndex === undefined) return null;
      const head = effectOwnerHead(model, stepIndex);
      if (!head) return null;
      // A hit token can be a named preset reference (`E4 wob`).
      if (head.kind === 'hit' && ast?.effects?.[head.token]
        && parseEffectBody(ast.effects[head.token]).catalogId === knob.effectId) {
        return parseEffectBody(ast.effects[head.token]).values[knob.effectIndex] ?? null;
      }
      const entry = head.effects
        .map((body) => ({ body, parsed: parseEffectBody(body) }))
        .find((e) => effectEntryCatalogId(e.parsed, ast) === knob.effectId);
      if (!entry) return null;
      if (entry.parsed.presetName) {
        const presetBody = ast?.effects?.[entry.parsed.presetName];
        if (!presetBody) return null;
        const parsed = parseEffectBody(presetBody);
        return parsed.values[knob.effectIndex] ?? null;
      }
      return entry.parsed.values[knob.effectIndex] ?? null;
    }
  }
}

/** Catalog id of an effect token, resolving named presets via `ast.effects`. */
function effectEntryCatalogId(parsed: ReturnType<typeof parseEffectBody>, ast: AST | null): string | null {
  if (parsed.catalogId) return parsed.catalogId;
  if (parsed.presetName && ast?.effects?.[parsed.presetName]) {
    return parseEffectBody(ast.effects[parsed.presetName]).catalogId;
  }
  return null;
}

/** Steps across all patterns that sound through instrument `name` (for the "instrument ×N" knob label). */
/** Defaults for required effect params when a knob creates the effect on a bare note. */
const EFFECT_PARAM_DEFAULTS: Record<string, string> = {
  'vib.depth': '4',
  'vib.rate': '6',
  'bend.semitones': '2',
  'arp.offsets': '4,7',
  'pan.position': '0',
};

export function countInstrumentUses(ast: AST, name: string): number {
  let count = 0;
  for (const events of Object.values(ast.patternEvents ?? {})) {
    let current: string | null = null;
    for (const ev of events as Array<{ kind?: string; name?: string }>) {
      if (ev.kind === 'inline-inst' || ev.kind === 'temp-inst') {
        current = ev.name ?? null;
        continue;
      }
      if (current === name && ev.kind === 'note') count++;
    }
  }
  return count;
}

/**
 * When an effect knob targets a named preset used by more than one step, the UI
 * asks "this note only" vs "all ×N" (US6 scenario 3). This reports the preset
 * behind the current selection, or null for inline effects.
 */
export function knobNamedEffectInfo(ctx: KnobWriteContext, knob: KnobParam): { presetName: string; count: number } | null {
  if (knob.target !== 'effect' || knob.effectId === undefined || !ctx.ast) return null;
  const head = effectOwnerHead(ctx.model, ctx.stepIndex);
  if (!head) return null;
  if (head.kind === 'hit' && ctx.ast.effects?.[head.token]
    && parseEffectBody(ctx.ast.effects[head.token]).catalogId === knob.effectId) {
    return { presetName: head.token, count: countNotesUsingNamedEffect(ctx.ast, head.token) };
  }
  for (const body of head.effects) {
    const parsed = parseEffectBody(body);
    if (parsed.presetName && ctx.ast.effects?.[parsed.presetName]
      && parseEffectBody(ctx.ast.effects[parsed.presetName]).catalogId === knob.effectId) {
      return { presetName: parsed.presetName, count: countNotesUsingNamedEffect(ctx.ast, parsed.presetName) };
    }
  }
  return null;
}

/**
 * Apply a knob turn to the write target. `value` is the semantic string from
 * `knobPercentToParam`. Note/effect writes return an `edit` (the caller runs
 * it through the shared-edit gate); "all ×N" named effects return
 * `named-effect-all`; instrument properties return `instrument` for the
 * shared session; pattern shrink returns `needs-truncate-confirm`.
 */
export function applyKnobParam(
  ctx: KnobWriteContext,
  knob: KnobParam,
  value: string,
  opts: KnobWriteOptions = {},
): KnobWriteResult {
  const { source, model, ast, stepIndex } = ctx;

  if (knob.target === 'instrument' && knob.property !== 'inst') {
    if (!knob.property) return { kind: 'unsupported', reason: 'No instrument property.' };
    return { kind: 'instrument', property: knob.property, value };
  }

  // `inst` picks (note.inst / pat.inst) and note targets write the pattern.
  if (knob.target === 'note' || knob.property === 'inst') {
    if (knob.id === 'pat.length') {
      const next = Number(value);
      if (!Number.isFinite(next) || next < 0) return { kind: 'unsupported', reason: 'Length must be a number.' };
      const current = model.steps.length;
      if (Math.floor(next) < current && !opts.truncateConfirmed) {
        return { kind: 'needs-truncate-confirm', currentLength: current, nextLength: Math.floor(next) };
      }
      return { kind: 'edit', result: setPatternLength(source, model, next) };
    }
    if (knob.id === 'pat.inst') {
      if (model.steps.length === 0) return { kind: 'no-target', reason: 'Pattern has no steps.' };
      return { kind: 'edit', result: setInstrumentAtStep(source, model, 0, { name: value, notes: null }) };
    }
    const head = effectOwnerHead(model, stepIndex);
    if (!head) return { kind: 'no-target', reason: 'Select a note step.' };
    if (knob.id === 'note.inst') {
      return { kind: 'edit', result: setInstrumentAtStep(source, model, head.stepIndex, { name: value, notes: null }) };
    }
    if (knob.id === 'note.length') {
      const len = Number(value);
      if (!Number.isFinite(len)) return { kind: 'unsupported', reason: 'Length must be a number.' };
      return { kind: 'edit', result: setStepSpanLength(source, model, head.stepIndex, len, { shrink: opts.shrink }) };
    }
    if (knob.id !== 'note.pitch') {
      return { kind: 'unsupported', reason: `Unknown note knob ${knob.id}.` };
    }
    const semi = Number(value);
    if (!Number.isFinite(semi)) return { kind: 'unsupported', reason: 'Pitch must be a semitone number.' };
    return {
      kind: 'edit',
      result: setStep(source, model, head.stepIndex, { kind: head.kind as 'note' | 'hit', value: semitoneToToken(semi), effects: head.effects }),
    };
  }

  // effect knob
  if (knob.effectId === undefined || knob.effectIndex === undefined) {
    return { kind: 'unsupported', reason: 'No effect parameter.' };
  }
  const head = effectOwnerHead(model, stepIndex);
  if (!head) return { kind: 'no-target', reason: 'Select a note step.' };
  // A hit token that is a named preset reference (`E4 wob`): the preset body
  // is the token itself.
  if (head.kind === 'hit' && ast?.effects?.[head.token]
    && parseEffectBody(ast.effects[head.token]).catalogId === knob.effectId) {
    const presetName = head.token;
    const presetParsed = parseEffectBody(ast.effects[presetName]);
    const values = [...presetParsed.values];
    values[knob.effectIndex] = value;
    const nextBody = formatEffectBody(knob.effectId, values) ?? draftEffectBody(knob.effectId, values);
    if (!nextBody) return { kind: 'unsupported', reason: 'Effect cannot be formatted.' };
    if ((opts.namedScope ?? 'note') === 'all') {
      const nextSource = insertNamedEffect(source, presetName, nextBody);
      return {
        kind: 'named-effect-all',
        presetName,
        result: { ok: true, model, nextSource, requiresFlattenConfirm: model.isCompact, statementKey: model.statementKey },
      };
    }
    // this note only: replace the preset token with the inline body
    return {
      kind: 'edit',
      result: setStep(source, model, head.stepIndex, { kind: 'hit', value: nextBody, effects: head.effects }),
    };
  }
  const effects = [...head.effects];
  const idx = effects.findIndex((body) => effectEntryCatalogId(parseEffectBody(body), ast) === knob.effectId);
  if (idx < 0) {
    // No such effect yet: create it, seeding required params with defaults so
    // the body is never malformed (e.g. `vib:,6`).
    const entry = EFFECT_CATALOG.find((e) => e.id === knob.effectId);
    if (!entry) return { kind: 'unsupported', reason: 'Unknown effect.' };
    const values: string[] = [];
    for (let i = 0; i <= knob.effectIndex; i++) values.push('');
    for (let i = 0; i < entry.params.length; i++) {
      const param = entry.params[i];
      if (param.required && (values[i] ?? '') === '') {
        values[i] = param.options?.[0] ?? EFFECT_PARAM_DEFAULTS[`${knob.effectId}.${param.name}`] ?? '';
      }
    }
    values[knob.effectIndex] = value;
    const body = draftEffectBody(knob.effectId, values);
    if (!body) return { kind: 'unsupported', reason: 'Effect cannot be drafted.' };
    effects.push(body);
    return { kind: 'edit', result: setEffect(source, model, head.stepIndex, effects) };
  }
  const parsed = parseEffectBody(effects[idx]);
  if (parsed.presetName) {
    // Named preset: read the shared body, change one param.
    const presetBody = ast?.effects?.[parsed.presetName];
    const presetParsed = presetBody ? parseEffectBody(presetBody) : parsed;
    const values = [...presetParsed.values];
    values[knob.effectIndex] = value;
    const nextBody = formatEffectBody(knob.effectId, values) ?? draftEffectBody(knob.effectId, values);
    if (!nextBody) return { kind: 'unsupported', reason: 'Effect cannot be formatted.' };
    if ((opts.namedScope ?? 'note') === 'all') {
      const nextSource = insertNamedEffect(source, parsed.presetName, nextBody);
      return {
        kind: 'named-effect-all',
        presetName: parsed.presetName,
        result: {
          ok: true,
          model,
          nextSource,
          requiresFlattenConfirm: model.isCompact,
          statementKey: model.statementKey,
        },
      };
    }
    // this note only: inline the edited body on this note
    effects[idx] = nextBody;
    return { kind: 'edit', result: setEffect(source, model, head.stepIndex, effects) };
  }
  const values = [...parsed.values];
  values[knob.effectIndex] = value;
  const nextBody = formatEffectBody(knob.effectId, values) ?? draftEffectBody(knob.effectId, values);
  if (!nextBody) return { kind: 'unsupported', reason: 'Effect cannot be formatted.' };
  effects[idx] = nextBody;
  return { kind: 'edit', result: setEffect(source, model, head.stepIndex, effects) };
}
