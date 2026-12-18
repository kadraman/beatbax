/**
 * Platform-agnostic tracker step projection and flat RHS serialization for `pat` statements.
 * Keeps `.bax` text as the sole durable source of truth (spec 105).
 */

import type { AST, PatternEvent } from '@beatbax/engine';
import { listStatementSpans, type StatementSpan } from '@beatbax/engine/parser';
import { findChannelForNamedItem } from './preview-channel-resolve.js';
import type { NoteLengthShrink } from './step-editor-options.js';

export type TrackerStepKind = 'note' | 'rest' | 'sustain' | 'hit';

export interface TrackerInstMarker {
  /** 0-based step index before which this instrument marker appears. */
  stepIndex: number;
  kind: 'inline-inst' | 'temp-inst';
  name: string;
  duration?: number;
}

export interface TrackerStep {
  stepIndex: number;
  kind: TrackerStepKind;
  /** Note name (e.g. `C4`), rest (`.`), sustain (`_`), or hit token (e.g. `kick`). */
  token: string;
  /** Effects attached to the head step (e.g. `['vib:4,6']`). */
  effects: string[];
  /** Identifier of the originating PatternEvent span. */
  spanId: number;
  /** 0-based offset within the originating span (`0` for head). */
  spanOffset: number;
  /** Total step length of the originating span. */
  spanLength: number;
  /** True when this step is a sustain continuation (`_`) of a multi-step span. */
  isSustain: boolean;
  /** True when this step or its span was mutated by an edit command. */
  mutated?: boolean;
}

export interface PatternEditorModel {
  patternName: string;
  shorthand: boolean;
  readOnly: boolean;
  readOnlyReason?: string;
  isCompact: boolean;
  statementKey: string;
  span: Extract<StatementSpan, { kind: 'pat' }> | null;
  steps: TrackerStep[];
  instMarkers: TrackerInstMarker[];
}

export type StepInput =
  | { kind: 'note'; value: string; effects?: string[] }
  | { kind: 'rest'; value?: '.' | '-' }
  | { kind: 'sustain' }
  | { kind: 'hit'; value: string; effects?: string[] };

export interface PatternEditResult {
  ok: boolean;
  reason?: string;
  model: PatternEditorModel;
  nextSource: string;
  requiresFlattenConfirm: boolean;
  statementKey: string;
}

/** Convert 1-based `(line, column)` from LF-normalized Peggy `loc` to a character offset in `source` (LF or CRLF). */
export function lineColToOffset(source: string, line: number, column: number): number {
  let curLine = 1;
  let i = 0;
  while (i < source.length && curLine < line) {
    if (source.charCodeAt(i) === 10 /* \n */) {
      curLine++;
      i++;
    } else if (source.charCodeAt(i) === 13 /* \r */) {
      curLine++;
      i += source.charCodeAt(i + 1) === 10 ? 2 : 1;
    } else {
      i++;
    }
  }
  return Math.min(source.length, i + Math.max(0, column - 1));
}

export function extractStatementText(source: string, span: StatementSpan): string {
  const start = lineColToOffset(source, span.loc.start.line, span.loc.start.column);
  const end = lineColToOffset(source, span.loc.end.line, span.loc.end.column);
  return source.slice(start, end);
}

/**
 * Detect compact `pat` RHS constructs (`*` repeat, `(...)` grouping, or quoted token lists).
 * A call such as `inst(bass,1)` is not a group.
 */
export function isCompactPatternRhs(rhsText: string): boolean {
  if (/[*'"]/.test(rhsText)) return true;
  return /(?:^|[^A-Za-z0-9_])\(/.test(rhsText);
}

/** Expanded sixteenth-step count. Instrument markers do not consume a step. */
export function patternStepCount(events: readonly PatternEvent[] | undefined): number {
  if (!events || events.length === 0) return 0;
  let count = 0;
  for (const ev of events) {
    if (ev.kind === 'inline-inst' || ev.kind === 'temp-inst') continue;
    if (ev.kind === 'note' || ev.kind === 'rest') {
      count += Math.max(1, Math.floor(ev.duration ?? 1));
    } else {
      count += 1;
    }
  }
  return count;
}

/**
 * Tracker step sounding at `audioTime`, or null before the pass starts or after it ends.
 * `audioTime` and `startTime` share one audio clock. One step lasts `stepSeconds`.
 */
export function playingPatternStep(
  audioTime: number,
  startTime: number,
  stepSeconds: number,
  lengthSteps: number,
): number | null {
  if (!(stepSeconds > 0) || !(lengthSteps > 0)) return null;
  if (!Number.isFinite(audioTime) || !Number.isFinite(startTime)) return null;
  const index = Math.floor((audioTime - startTime) / stepSeconds);
  if (index < 0 || index >= lengthSteps) return null;
  return index;
}

/** What a tracker cell click should audition. `null` is silence (rest, or a sustain that holds no note). */
export interface TrackerCellAudition {
  mode: 'note' | 'hit';
  /** Channel or inline instrument for a note. The hit token for a named hit. */
  instrument: string;
  /** Pitch for `note`. The hit token for `hit`. */
  note: string;
}

function fallbackPatternInstrument(patternName: string, ast: AST): string | null {
  const found = findChannelForNamedItem(ast, patternName);
  if (found?.inst) return found.inst;
  const first = Object.keys(ast.insts ?? {})[0];
  return first ?? null;
}

/**
 * Instrument that would sound a new note written at `stepIndex`
 * (inline / temporary `inst(name, N)` / channel / first instrument in the file).
 * Ignores whether the cell currently holds a rest or note.
 */
export function resolveTrackerInstrumentAtStep(
  model: PatternEditorModel,
  stepIndex: number,
  ast: AST,
): string | null {
  const step = model.steps[stepIndex];
  if (!step || step.stepIndex !== stepIndex) return null;

  let current = fallbackPatternInstrument(model.patternName, ast);
  let tempName: string | undefined;
  let tempLeft = 0;

  const instrumentNow = (): string | null => (tempLeft > 0 && tempName ? tempName : current);

  for (const s of model.steps) {
    if (s.stepIndex > stepIndex) break;
    for (const marker of model.instMarkers) {
      if (marker.stepIndex !== s.stepIndex) continue;
      if (marker.kind === 'temp-inst' && marker.duration && marker.duration > 0) {
        tempName = marker.name;
        tempLeft = marker.duration;
      } else {
        current = marker.name;
      }
    }

    if (s.stepIndex === stepIndex) {
      return instrumentNow();
    }

    // Match resolveTrackerCellAudition: temp duration counts note/hit steps only.
    if (s.kind === 'note' || s.kind === 'hit') {
      if (tempLeft > 0) {
        tempLeft -= 1;
        if (tempLeft <= 0) tempName = undefined;
      }
    }
  }

  return null;
}

/**
 * Note, continued sustain, or named hit at `stepIndex`.
 * The instrument is the latest inline change at or before the step, including a
 * temporary `inst(name, N)` that still covers it; otherwise the channel instrument;
 * otherwise the first instrument in the file.
 */
export function resolveTrackerCellAudition(
  model: PatternEditorModel,
  stepIndex: number,
  ast: AST,
): TrackerCellAudition | null {
  const step = model.steps[stepIndex];
  if (!step || step.stepIndex !== stepIndex) return null;

  let current = fallbackPatternInstrument(model.patternName, ast);
  let tempName: string | undefined;
  let tempLeft = 0;
  let held: { spanId: number; instrument: string; note: string } | null = null;

  const instrumentNow = (): string | null => (tempLeft > 0 && tempName ? tempName : current);

  const consumeTemp = (): void => {
    if (tempLeft <= 0) return;
    tempLeft -= 1;
    if (tempLeft <= 0) tempName = undefined;
  };

  for (const s of model.steps) {
    if (s.stepIndex > stepIndex) break;
    for (const marker of model.instMarkers) {
      if (marker.stepIndex !== s.stepIndex) continue;
      if (marker.kind === 'temp-inst' && marker.duration && marker.duration > 0) {
        tempName = marker.name;
        tempLeft = marker.duration;
      } else {
        current = marker.name;
      }
    }

    if (s.kind === 'note') {
      const instrument = instrumentNow();
      consumeTemp();
      held = instrument ? { spanId: s.spanId, instrument, note: s.token } : null;
      if (s.stepIndex === stepIndex) {
        return held ? { mode: 'note', instrument: held.instrument, note: held.note } : null;
      }
      continue;
    }

    if (s.kind === 'hit') {
      consumeTemp();
      held = null;
      if (s.stepIndex === stepIndex) {
        return { mode: 'hit', instrument: s.token, note: s.token };
      }
      continue;
    }

    // Duration-generated sustains share the note's spanId; explicit `_` tokens
    // get their own span but still hold the preceding note during playback.
    if (s.kind === 'sustain' && held) {
      if (s.stepIndex === stepIndex) {
        return { mode: 'note', instrument: held.instrument, note: held.note };
      }
      continue;
    }

    held = null;
    if (s.stepIndex === stepIndex) return null;
  }

  return null;
}

function findPatSpan(source: string, patternName: string): Extract<StatementSpan, { kind: 'pat' }> | null {
  const spans = listStatementSpans(source);
  let found: Extract<StatementSpan, { kind: 'pat' }> | null = null;
  for (const s of spans) {
    if (s.kind === 'pat' && s.name === patternName) {
      found = s;
    }
  }
  return found;
}

export function projectPatternModel(
  source: string,
  ast: AST,
  patternName: string,
): PatternEditorModel {
  const span = findPatSpan(source, patternName);
  const events: PatternEvent[] = ast.patternEvents?.[patternName] ?? [];
  const statementKey = `pat:${patternName}`;

  if (!span) {
    return {
      patternName,
      shorthand: false,
      readOnly: true,
      readOnlyReason: `Pattern '${patternName}' not found in source.`,
      isCompact: false,
      statementKey,
      span: null,
      steps: [],
      instMarkers: [],
    };
  }

  const stmtText = extractStatementText(source, span);
  const eqIdx = stmtText.indexOf('=');
  const rhsRaw = eqIdx >= 0 ? stmtText.slice(eqIdx + 1) : '';
  const isCompact = isCompactPatternRhs(rhsRaw);

  const readOnly = span.hasDeclarationModifier;
  const readOnlyReason = readOnly
    ? `Pattern '${patternName}' has declaration modifiers; edit it in Monaco.`
    : undefined;

  const steps: TrackerStep[] = [];
  const instMarkers: TrackerInstMarker[] = [];
  let spanId = 0;

  for (const ev of events) {
    if (ev.kind === 'inline-inst') {
      instMarkers.push({
        stepIndex: steps.length,
        kind: 'inline-inst',
        name: ev.name,
      });
      continue;
    }
    if (ev.kind === 'temp-inst') {
      instMarkers.push({
        stepIndex: steps.length,
        kind: 'temp-inst',
        name: ev.name,
        duration: ev.duration,
      });
      continue;
    }
    if (ev.kind === 'note') {
      const dur = Math.max(1, Math.floor(ev.duration ?? 1));
      const id = spanId++;
      for (let off = 0; off < dur; off++) {
        steps.push({
          stepIndex: steps.length,
          kind: off === 0 ? 'note' : 'sustain',
          token: off === 0 ? ev.value : '_',
          effects: off === 0 ? [...(ev.effects ?? [])] : [],
          spanId: id,
          spanOffset: off,
          spanLength: dur,
          isSustain: off > 0,
        });
      }
      continue;
    }
    if (ev.kind === 'rest') {
      const dur = Math.max(1, Math.floor(ev.duration ?? 1));
      const id = spanId++;
      const isSustainToken = ev.value === '_';
      for (let off = 0; off < dur; off++) {
        steps.push({
          stepIndex: steps.length,
          kind: isSustainToken ? 'sustain' : 'rest',
          token: isSustainToken ? '_' : ev.value,
          effects: [],
          spanId: id,
          spanOffset: off,
          spanLength: dur,
          isSustain: isSustainToken || off > 0,
        });
      }
      continue;
    }
    // kind === 'token' (percussion hit / generic token)
    const id = spanId++;
    steps.push({
      stepIndex: steps.length,
      kind: 'hit',
      token: ev.value,
      effects: [],
      spanId: id,
      spanOffset: 0,
      spanLength: 1,
      isSustain: false,
    });
  }

  return {
    patternName,
    shorthand: span.shorthand,
    readOnly,
    readOnlyReason,
    isCompact,
    statementKey,
    span,
    steps,
    instMarkers,
  };
}

function formatStepAtom(step: TrackerStep, duration?: number): string {
  // Effect suffixes belong on the atom, and `:N` follows the whole atom (`C4<vib:4,6>:4`).
  let out = step.token;
  if ((step.kind === 'note' || step.kind === 'hit') && step.effects.length > 0) {
    out += step.effects.map((effect) => `<${effect}>`).join('');
  }
  if (duration !== undefined && duration > 1) {
    out += `:${duration}`;
  }
  return out;
}

/**
 * Serialize steps + instrument markers back into a flat RHS token string.
 * Untouched multi-step spans preserve `:N` notation; mutated spans serialize cleanly.
 */
export function serializeFlatPatternRhs(
  steps: TrackerStep[],
  instMarkers: TrackerInstMarker[],
): string {
  const markersByStep = new Map<number, TrackerInstMarker[]>();
  for (const m of instMarkers) {
    const list = markersByStep.get(m.stepIndex) ?? [];
    list.push(m);
    markersByStep.set(m.stepIndex, list);
  }

  const out: string[] = [];
  const pushMarkersAt = (idx: number) => {
    const ms = markersByStep.get(idx);
    if (!ms) return;
    for (const m of ms) {
      if (m.kind === 'inline-inst') {
        out.push(`inst ${m.name}`);
      } else {
        out.push(m.duration !== undefined ? `inst(${m.name},${m.duration})` : `inst(${m.name})`);
      }
    }
  };

  let i = 0;
  while (i < steps.length) {
    const step = steps[i];
    pushMarkersAt(step.stepIndex);

    // Untouched multi-step span: preserve `:N`
    if (step.spanOffset === 0 && step.spanLength > 1 && !step.mutated) {
      let allSameSpanUntouched = true;
      for (let k = 1; k < step.spanLength; k++) {
        const next = steps[i + k];
        if (!next || next.spanId !== step.spanId || next.mutated) {
          allSameSpanUntouched = false;
          break;
        }
      }
      if (allSameSpanUntouched) {
        out.push(formatStepAtom(step, step.spanLength));
        for (let k = 1; k < step.spanLength; k++) {
          pushMarkersAt(steps[i + k].stepIndex);
        }
        i += step.spanLength;
        continue;
      }
    }

    // Mutated or split span: group contiguous sustain `_` steps after a note/rest into `:N` where possible
    if ((step.kind === 'note' || step.kind === 'rest') && i + 1 < steps.length) {
      let run = 1;
      while (
        i + run < steps.length
        && steps[i + run].spanId === step.spanId
        && steps[i + run].kind === 'sustain'
        && steps[i + run].isSustain
        && !markersByStep.has(steps[i + run].stepIndex)
      ) {
        run++;
      }
      if (run > 1) {
        out.push(formatStepAtom(step, run));
        i += run;
        continue;
      }
    }

    out.push(formatStepAtom(step));
    i++;
  }

  pushMarkersAt(steps.length);
  return out.join(' ');
}

function rewritePatSource(
  source: string,
  model: PatternEditorModel,
  nextSteps: TrackerStep[],
  nextMarkers: TrackerInstMarker[] = model.instMarkers,
): PatternEditResult {
  if (!model.span) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Pattern span unavailable.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }
  const rhs = serializeFlatPatternRhs(nextSteps, nextMarkers);
  const header = model.shorthand
    ? `${model.patternName} =`
    : `pat ${model.patternName} =`;
  const replacement = rhs.length > 0 ? `${header} ${rhs}` : header;

  const start = lineColToOffset(source, model.span.loc.start.line, model.span.loc.start.column);
  const end = lineColToOffset(source, model.span.loc.end.line, model.span.loc.end.column);
  const nextSource = source.slice(0, start) + replacement + source.slice(end);

  return {
    ok: true,
    model: { ...model, steps: nextSteps, instMarkers: nextMarkers },
    nextSource,
    requiresFlattenConfirm: model.isCompact,
    statementKey: model.statementKey,
  };
}

/**
 * Resize a pattern: growing appends rests, shrinking drops trailing steps (and
 * any instrument markers beyond the new end). One call = one edit result, so a
 * knob drag is a single undo (US6). Destructive shrinks are the caller's call —
 * the knob bar asks for confirmation first.
 */
export function setPatternLength(
  source: string,
  model: PatternEditorModel,
  nextLength: number,
): PatternEditResult {
  if (model.readOnly) return rejectEdit(model, source, model.readOnlyReason ?? 'Pattern is read-only.');
  const current = model.steps.length;
  const next = Math.max(0, Math.floor(nextLength));
  if (next === current) {
    return { ok: true, model, nextSource: source, requiresFlattenConfirm: false, statementKey: model.statementKey };
  }
  let steps: TrackerStep[];
  if (next > current) {
    steps = [...model.steps];
    for (let i = current; i < next; i++) {
      steps.push({
        stepIndex: i,
        kind: 'rest',
        token: '.',
        effects: [],
        spanId: -1 - i,
        spanOffset: 0,
        spanLength: 1,
        isSustain: false,
        mutated: true,
      });
    }
  } else {
    steps = model.steps.slice(0, next);
  }
  const markers = model.instMarkers.filter((m) => m.stepIndex <= next);
  return rewritePatSource(source, model, steps, markers);
}

/**
 * Set the length (in steps) of the note/hit span at `stepIndex`. Growing
 * inserts sustain steps after the span (later steps shift right). Shrinking
 * releases the dropped span steps to rests by default, keeping the pattern
 * length and its alignment with the other channels; with
 * `opts.shrink === 'delete'` those cells are removed instead and later cells
 * shift left. One call = one edit result (US6 length knob = one undo per drag).
 */
export function setStepSpanLength(
  source: string,
  model: PatternEditorModel,
  stepIndex: number,
  nextLength: number,
  opts: { shrink?: NoteLengthShrink } = {},
): PatternEditResult {
  const shrink = opts.shrink ?? 'rests';
  if (model.readOnly) return rejectEdit(model, source, model.readOnlyReason ?? 'Pattern is read-only.');
  const headIdx = noteHeadIndex(model, stepIndex);
  if (headIdx === null) return rejectEdit(model, source, 'No note at this step.');
  const head = model.steps[headIdx];
  const next = Math.max(1, Math.floor(nextLength));
  const spanId = head.spanId;
  const cur = head.spanLength;
  if (next === cur) {
    return { ok: true, model, nextSource: source, requiresFlattenConfirm: false, statementKey: model.statementKey };
  }
  let nextId = -1000;
  const nextSteps: TrackerStep[] = [];
  for (const s of model.steps) {
    if (s.spanId !== spanId) {
      nextSteps.push({ ...s, stepIndex: nextSteps.length });
      continue;
    }
    if (s.spanOffset < next) {
      nextSteps.push({ ...s, stepIndex: nextSteps.length, spanLength: next });
    } else {
      nextSteps.push({
        stepIndex: nextSteps.length,
        kind: 'rest',
        token: '.',
        effects: [],
        spanId: nextId--,
        spanOffset: 0,
        spanLength: 1,
        isSustain: false,
        mutated: true,
      });
    }
  }
  if (next > cur) {
    const insertAt = headIdx + cur; // index in the new array just past the span
    for (let k = cur; k < next; k++) {
      nextSteps.splice(insertAt + (k - cur), 0, {
        stepIndex: 0,
        kind: 'sustain',
        token: '_',
        effects: [],
        spanId,
        spanOffset: k,
        spanLength: next,
        isSustain: true,
        mutated: true,
      });
    }
    nextSteps.forEach((s, i) => { s.stepIndex = i; });
  } else if (shrink === 'delete') {
    // Delete the released cells instead of leaving rests: later cells shift left
    // and the pattern gets shorter.
    nextSteps.splice(headIdx + next, cur - next);
    nextSteps.forEach((s, i) => { s.stepIndex = i; });
  }
  const delta = next - cur;
  const insertAtOld = headIdx + cur;
  let markers: TrackerInstMarker[];
  if (delta > 0) {
    markers = model.instMarkers
      .filter((m) => m.stepIndex <= nextSteps.length)
      .map((m) => ({ ...m, stepIndex: m.stepIndex >= insertAtOld ? m.stepIndex + delta : m.stepIndex }));
  } else if (shrink === 'delete') {
    // Markers after the deleted cells shift left; a marker on a deleted cell moves
    // to the cell that follows, so the instrument change is kept.
    const seen = new Set<number>();
    markers = [];
    for (const m of model.instMarkers) {
      const stepIndex = m.stepIndex >= insertAtOld
        ? m.stepIndex + delta
        : m.stepIndex >= headIdx + next ? headIdx + next : m.stepIndex;
      if (stepIndex > nextSteps.length || seen.has(stepIndex)) continue;
      seen.add(stepIndex);
      markers.push({ ...m, stepIndex });
    }
  } else {
    markers = model.instMarkers.filter((m) => m.stepIndex <= nextSteps.length);
  }
  return rewritePatSource(source, model, nextSteps, markers);
}

export function setStep(
  source: string,
  model: PatternEditorModel,
  stepIndex: number,
  input: StepInput,
): PatternEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Pattern is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }
  if (stepIndex < 0 || stepIndex > model.steps.length) {
    return {
      ok: false,
      reason: `Step index ${stepIndex} out of range.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }

  const nextSteps: TrackerStep[] = model.steps.map((s) => ({
    ...s,
    effects: [...s.effects],
  }));

  const newToken = input.kind === 'rest'
    ? (input.value ?? '.')
    : input.kind === 'sustain'
      ? '_'
      : input.value;
  const newEffects = (input.kind === 'note' || input.kind === 'hit')
    ? [...(input.effects ?? [])]
    : [];

  if (stepIndex === nextSteps.length) {
    nextSteps.push({
      stepIndex,
      kind: input.kind,
      token: newToken,
      effects: newEffects,
      spanId: nextSteps.length + 1000,
      spanOffset: 0,
      spanLength: 1,
      isSustain: input.kind === 'sustain',
      mutated: true,
    });
    return rewritePatSource(source, model, nextSteps);
  }

  const target = nextSteps[stepIndex];
  const oldSpanId = target.spanId;

  // Mark all steps in the affected span as mutated
  for (const s of nextSteps) {
    if (s.spanId === oldSpanId) {
      s.mutated = true;
    }
  }

  // If editing an interior sustain step of a multi-step span with a non-sustain token,
  // convert any trailing sustain steps of the old span into rests so the new note doesn't inherit old sustain.
  if (target.spanOffset > 0 && input.kind !== 'sustain') {
    for (let j = stepIndex + 1; j < nextSteps.length; j++) {
      if (nextSteps[j].spanId === oldSpanId && nextSteps[j].isSustain) {
        nextSteps[j].kind = 'rest';
        nextSteps[j].token = '.';
        nextSteps[j].isSustain = false;
        nextSteps[j].effects = [];
        nextSteps[j].spanId = oldSpanId * 1000 + j;
        nextSteps[j].spanOffset = 0;
        nextSteps[j].spanLength = 1;
      }
    }
  }

  target.kind = input.kind;
  target.token = newToken;
  target.effects = newEffects;
  target.isSustain = input.kind === 'sustain';
  if (input.kind !== 'sustain') {
    target.spanId = oldSpanId * 1000 + stepIndex + 1;
    target.spanOffset = 0;
  }

  return rewritePatSource(source, model, nextSteps);
}

/**
 * Batch edit (spec 134 FR-004): fold `setStep` over `edits` in ascending step
 * order, re-projecting the model between edits, and return a single
 * `PatternEditResult` — one source edit, one undo entry. All indices are
 * validated up front, so a read-only model or an out-of-range index rejects the
 * whole batch atomically with no partial write. Step indices refer to the model
 * as passed in; note/rest/clear edits never change the pattern length, so they
 * need no remapping.
 */
export function setSteps(
  source: string,
  model: PatternEditorModel,
  edits: Array<{ stepIndex: number; input: StepInput }>,
): PatternEditResult {
  if (model.readOnly) return rejectEdit(model, source, model.readOnlyReason ?? 'Pattern is read-only.');
  for (const { stepIndex } of edits) {
    if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex > model.steps.length) {
      return rejectEdit(model, source, `Step index ${stepIndex} out of range.`);
    }
  }
  if (edits.length === 0) {
    return { ok: true, model, nextSource: source, requiresFlattenConfirm: false, statementKey: model.statementKey };
  }
  const sorted = [...edits].sort((a, b) => a.stepIndex - b.stepIndex);
  let curSource = source;
  let curModel = model;
  let requiresFlattenConfirm = false;
  let last: PatternEditResult | null = null;
  for (const { stepIndex, input } of sorted) {
    const res = setStep(curSource, curModel, stepIndex, input);
    if (!res.ok) return res;
    last = res;
    curSource = res.nextSource;
    // Each edit rewrites the `pat` statement, so the statement's source span in
    // the returned model is stale for the next fold step. Re-resolve it against
    // the new source (same projection the host does on parse:success) before
    // folding the next edit — otherwise the next rewrite slices the wrong range.
    const span = findPatSpan(curSource, model.patternName) ?? res.model.span;
    curModel = { ...res.model, span };
    requiresFlattenConfirm = requiresFlattenConfirm || res.requiresFlattenConfirm;
  }
  return { ...last!, model: curModel, requiresFlattenConfirm };
}

export function setEffect(
  source: string,
  model: PatternEditorModel,
  stepIndex: number,
  effects: string[],
): PatternEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Pattern is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }
  let effectIndex = stepIndex;
  const selected = model.steps[stepIndex];
  if (selected?.kind === 'sustain' && selected.spanOffset > 0) {
    const head = model.steps.find((s) => s.spanId === selected.spanId && s.spanOffset === 0);
    if (head && (head.kind === 'note' || head.kind === 'hit')) effectIndex = head.stepIndex;
  }
  const target = model.steps[effectIndex];
  if (!target) {
    return {
      ok: false,
      reason: `Step index ${stepIndex} out of range.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }
  if (target.kind !== 'note' && target.kind !== 'hit') {
    return {
      ok: false,
      reason: 'Effects can only be set on note or hit steps.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
    };
  }

  const nextSteps: TrackerStep[] = model.steps.map((s) => ({
    ...s,
    effects: [...s.effects],
  }));
  for (const s of nextSteps) {
    if (s.spanId === target.spanId) s.mutated = true;
  }
  nextSteps[effectIndex].effects = effects.map((e) => e.trim()).filter(Boolean);

  return rewritePatSource(source, model, nextSteps);
}

function rejectEdit(model: PatternEditorModel, source: string, reason: string): PatternEditResult {
  return {
    ok: false,
    reason,
    model,
    nextSource: source,
    requiresFlattenConfirm: false,
    statementKey: model.statementKey,
  };
}

function noteHeadIndex(model: PatternEditorModel, stepIndex: number): number | null {
  const step = model.steps[stepIndex];
  if (!step) return null;
  if (step.kind === 'sustain' && step.spanOffset > 0) {
    const head = model.steps.find((s) => s.spanId === step.spanId && s.spanOffset === 0);
    if (head && (head.kind === 'note' || head.kind === 'hit')) return head.stepIndex;
  }
  if (step.kind === 'note' || step.kind === 'hit') return step.stepIndex;
  return null;
}

/** Write the same effect list onto this note and the next `noteCount - 1` note or hit heads. */
export function setEffectsOnNotes(
  source: string,
  model: PatternEditorModel,
  stepIndex: number,
  effects: string[],
  noteCount = 1,
): PatternEditResult {
  if (model.readOnly) return rejectEdit(model, source, model.readOnlyReason ?? 'Pattern is read-only.');
  const start = noteHeadIndex(model, stepIndex);
  if (start == null) return rejectEdit(model, source, 'Effects can only be set on note or hit steps.');

  const cleaned = effects.map((effect) => effect.trim()).filter(Boolean);
  const nextSteps: TrackerStep[] = model.steps.map((s) => ({ ...s, effects: [...s.effects] }));
  let left = Math.max(1, Math.floor(noteCount));
  for (const step of nextSteps) {
    if (step.stepIndex < start) continue;
    if (step.kind !== 'note' && step.kind !== 'hit') continue;
    step.effects = [...cleaned];
    for (const sibling of nextSteps) {
      if (sibling.spanId === step.spanId) sibling.mutated = true;
    }
    left -= 1;
    if (left === 0) break;
  }
  return rewritePatSource(source, model, nextSteps);
}

/**
 * Inline or temporary instrument that is in force at `stepIndex`.
 * The channel's instrument is not an override.
 */
export function instrumentMarkerCoveringStep(
  model: PatternEditorModel,
  stepIndex: number,
): TrackerInstMarker | null {
  let persistent: TrackerInstMarker | null = null;
  let temp: TrackerInstMarker | null = null;
  let tempLeft = 0;
  for (const step of model.steps) {
    if (step.stepIndex > stepIndex) break;
    for (const marker of model.instMarkers) {
      if (marker.stepIndex !== step.stepIndex) continue;
      if (marker.kind === 'temp-inst' && marker.duration && marker.duration > 0) {
        temp = marker;
        tempLeft = marker.duration;
      } else {
        persistent = marker;
      }
    }
    if (step.stepIndex === stepIndex) return tempLeft > 0 && temp ? temp : persistent;
    if ((step.kind === 'note' || step.kind === 'hit') && tempLeft > 0) {
      tempLeft -= 1;
      if (tempLeft <= 0) temp = null;
    }
  }
  return null;
}

/** Place, replace, or clear the instrument marker that starts at `stepIndex`. `notes` null keeps `inst name`. */
export function setInstrumentAtStep(
  source: string,
  model: PatternEditorModel,
  stepIndex: number,
  input: { name: string; notes: number | null } | null,
): PatternEditResult {
  if (model.readOnly) return rejectEdit(model, source, model.readOnlyReason ?? 'Pattern is read-only.');
  if (!model.steps[stepIndex]) return rejectEdit(model, source, `Step index ${stepIndex} out of range.`);

  const markers = model.instMarkers.filter((marker) => marker.stepIndex !== stepIndex);
  if (input) {
    const name = input.name.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
      return rejectEdit(model, source, 'Choose an instrument name.');
    }
    if (input.notes != null && input.notes > 0) {
      markers.push({
        stepIndex,
        kind: 'temp-inst',
        name,
        duration: Math.floor(input.notes),
      });
    } else {
      markers.push({ stepIndex, kind: 'inline-inst', name });
    }
    markers.sort((a, b) => a.stepIndex - b.stepIndex);
  }
  const steps = model.steps.map((step) => ({ ...step, effects: [...step.effects] }));
  return rewritePatSource(source, model, steps, markers);
}

export interface AppendPatternResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  patternName: string;
}

export interface TrackerBlockAnchor {
  channelId: number;
  patName: string;
  seqName: string | null;
  startStep: number;
  endStep: number;
  channelItemIndex?: number | null;
  repeatIndex?: number | null;
  itemIndexInSeq?: number;
}

export interface TrackerPatternContext {
  channelId: number | null;
  instrument: string | null;
  seqName: string | null;
  /** 1-based inclusive start and end steps when tethered to a Pattern Grid block. */
  stepWindow: { start: number; end: number } | null;
  /** Sequence-item modifiers active on the tethered block (e.g. `['oct(-1)']`). */
  modifiers: string[];
  /** Total occurrences of `patternName` across all channel timelines in `ast`. */
  usageCount: number;
  /** True when `anchor` matches `patternName`. */
  tethered: boolean;
}

function splitSeqToken(raw: unknown): { baseName: string; modifiers: string[]; repeat: number } {
  const text = typeof raw === 'string'
    ? raw.trim()
    : raw && typeof raw === 'object' && 'name' in raw
      ? String((raw as { name?: unknown }).name ?? '').trim()
      : '';
  if (!text || text === ',' || text.includes('=')) {
    return { baseName: '', modifiers: [], repeat: 1 };
  }
  const repMatch = text.match(/\*(\d+)(?=$|:)/);
  const repeat = repMatch ? Math.max(1, Number(repMatch[1])) : 1;
  const clean = text.replace(/\*\d+/g, '');
  const [baseName = '', ...modifiers] = clean.split(':').map((part) => part.trim()).filter(Boolean);
  return { baseName, modifiers, repeat };
}

function channelTokensFromAstChannel(ch: { seqSpecTokens?: unknown; pat?: unknown }): unknown[] {
  if (Array.isArray(ch.seqSpecTokens)) return ch.seqSpecTokens;
  if (typeof ch.pat === 'string') return ch.pat.split(/[\s,]+/).filter(Boolean);
  return [];
}

/**
 * Song-level context for `patternName` in the Pattern Tracker header (spec 105 FR-014).
 * Purely derived from `ast` and an optional Pattern Grid block `anchor`.
 */
export function describeTrackerPatternContext(
  ast: AST | null,
  patternName: string | null,
  anchor?: TrackerBlockAnchor | null,
): TrackerPatternContext {
  if (!ast || !patternName) {
    return {
      channelId: null,
      instrument: null,
      seqName: null,
      stepWindow: null,
      modifiers: [],
      usageCount: 0,
      tethered: false,
    };
  }

  let usageCount = 0;
  let firstSeqName: string | null = null;
  const seqs = (ast.seqs ?? {}) as Record<string, unknown[] | undefined>;

  const walkTokens = (
    tokens: unknown[],
    multiplier: number,
    enclosingSeq: string | null,
    visiting: Set<string>,
  ): void => {
    for (const token of tokens) {
      const { baseName, repeat } = splitSeqToken(token);
      if (!baseName) continue;
      if (baseName === patternName) {
        usageCount += multiplier * repeat;
        if (firstSeqName === null && enclosingSeq) firstSeqName = enclosingSeq;
        continue;
      }
      const nested = seqs[baseName];
      if (!Array.isArray(nested) || visiting.has(baseName)) continue;
      const nextVisiting = new Set(visiting);
      nextVisiting.add(baseName);
      walkTokens(nested, multiplier * repeat, enclosingSeq ?? baseName, nextVisiting);
    }
  };

  for (const ch of ast.channels ?? []) {
    walkTokens(channelTokensFromAstChannel(ch as { seqSpecTokens?: unknown; pat?: unknown }), 1, null, new Set());
  }

  const tethered = Boolean(anchor && anchor.patName === patternName);
  if (tethered && anchor) {
    const ch = (ast.channels ?? []).find((c) => Number(c.id) === anchor.channelId);
    const instrument = ch?.inst ? String(ch.inst) : fallbackPatternInstrument(patternName, ast);
    const stepWindow = anchor.endStep > anchor.startStep
      ? { start: anchor.startStep + 1, end: anchor.endStep }
      : null;
    let modifiers: string[] = [];
    if (anchor.seqName && Array.isArray(seqs[anchor.seqName]) && typeof anchor.itemIndexInSeq === 'number') {
      const raw = seqs[anchor.seqName]?.[anchor.itemIndexInSeq];
      const parsed = splitSeqToken(raw);
      if (parsed.baseName === patternName) modifiers = parsed.modifiers;
    } else if (!anchor.seqName && ch) {
      const expanded: Array<{ baseName: string; modifiers: string[] }> = [];
      for (const tok of channelTokensFromAstChannel(ch as { seqSpecTokens?: unknown; pat?: unknown })) {
        const parsed = splitSeqToken(tok);
        if (!parsed.baseName) continue;
        for (let r = 0; r < parsed.repeat; r++) {
          expanded.push({ baseName: parsed.baseName, modifiers: parsed.modifiers });
        }
      }
      const idx = anchor.itemIndexInSeq ?? anchor.channelItemIndex ?? -1;
      const picked = idx >= 0 ? expanded[idx] : undefined;
      if (picked && picked.baseName === patternName) modifiers = picked.modifiers;
    }

    return {
      channelId: anchor.channelId,
      instrument,
      seqName: anchor.seqName,
      stepWindow,
      modifiers,
      usageCount,
      tethered: true,
    };
  }

  const found = findChannelForNamedItem(ast as Parameters<typeof findChannelForNamedItem>[0], patternName);
  return {
    channelId: found?.id ?? null,
    instrument: found?.inst ?? (Object.keys(ast.insts ?? {})[0] ?? null),
    seqName: firstSeqName,
    stepWindow: null,
    modifiers: [],
    usageCount,
    tethered: false,
  };
}

/** 0-based offset just after line `lineIndex` (0-based), including its trailing newline when present. */
function offsetAfterLineIndex(source: string, lineIndex: number): number {
  if (lineIndex < 0) return 0;
  let line = 0;
  let i = 0;
  while (i < source.length && line <= lineIndex) {
    if (source[i] === '\r') {
      i += source[i + 1] === '\n' ? 2 : 1;
      line += 1;
    } else if (source[i] === '\n') {
      i += 1;
      line += 1;
    } else {
      i += 1;
    }
  }
  return i;
}

/** 0-based offset at the start of line `lineIndex` (0-based). */
function offsetAtLineIndex(source: string, lineIndex: number): number {
  if (lineIndex <= 0) return 0;
  let line = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\r') {
      const step = source[i + 1] === '\n' ? 2 : 1;
      line += 1;
      if (line === lineIndex) return i + step;
      i += step - 1;
    } else if (source[i] === '\n') {
      line += 1;
      if (line === lineIndex) return i + 1;
    }
  }
  return source.length;
}

/**
 * Insert `pat name = rhs` after the last existing `pat` (before `seq` / `channel` /
 * arrangement). Falls back to before the first seq/channel/section/form, after the
 * last `inst` line, then end of file.
 */
export function insertPatternDefinition(source: string, name: string, rhs: string): string {
  const patternName = name.trim();
  const body = rhs.trim().length > 0 ? rhs.trim() : '.';
  const block = `pat ${patternName} = ${body}`;

  let lastPatEnd: number | null = null;
  let firstArrangementStart: number | null = null;
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') {
      lastPatEnd = lineColToOffset(source, span.loc.end.line, span.loc.end.column);
    } else if (
      firstArrangementStart === null
      && (span.kind === 'seq' || span.kind === 'channel' || span.kind === 'channel-auto')
    ) {
      firstArrangementStart = lineColToOffset(source, span.loc.start.line, span.loc.start.column);
    }
  }

  // `inst` / `section` / `form` are not in StatementSpan — scan lines for fallbacks.
  const lines = source.split(/\r\n|\r|\n/);
  let lastInstIdx = -1;
  let firstCompIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^inst\b/i.test(t)) lastInstIdx = i;
    if (firstCompIdx < 0 && /^(section|form)\b/i.test(t)) firstCompIdx = i;
  }

  let insertAt: number | null = null;
  let afterStatement = false;
  if (lastPatEnd !== null) {
    insertAt = lastPatEnd;
    afterStatement = true;
  } else if (firstArrangementStart !== null) {
    insertAt = firstArrangementStart;
  } else if (firstCompIdx >= 0) {
    insertAt = offsetAtLineIndex(source, firstCompIdx);
  } else if (lastInstIdx >= 0) {
    // Already points past the inst line's trailing newline.
    insertAt = offsetAfterLineIndex(source, lastInstIdx);
  }

  if (insertAt === null) {
    const base = source.length === 0 || /(?:\r?\n)$/.test(source) ? source : `${source}\n`;
    return `${base}${block}\n`;
  }

  let at = insertAt;
  if (afterStatement) {
    if (source[at] === '\r') at += 1;
    if (source[at] === '\n') at += 1;
  }

  const before = source.slice(0, at);
  const after = source.slice(at);
  const lead = before.length > 0 && !/(?:\r?\n)$/.test(before) ? '\n' : '';
  return `${before}${lead}${block}\n${after}`;
}

/**
 * Append `pat name = .` when `name` is free.
 * New Pattern / form placement still appends at EOF so later section edits can use
 * the current AST locations. Clone Unique uses {@link insertPatternDefinition} instead.
 */
export function appendPattern(source: string, name: string): AppendPatternResult {
  const patternName = name.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(patternName)) {
    return {
      ok: false,
      reason: 'Use a name that starts with a letter or underscore.',
      nextSource: source,
      patternName,
    };
  }
  if (listStatementSpans(source).some((span) => span.kind === 'pat' && span.name === patternName)) {
    return {
      ok: false,
      reason: `Pattern '${patternName}' already exists.`,
      nextSource: source,
      patternName,
    };
  }
  const base = source.length === 0 || /(?:\r?\n)$/.test(source) ? source : `${source}\n`;
  return {
    ok: true,
    nextSource: `${base}pat ${patternName} = .\n`,
    patternName,
  };
}
