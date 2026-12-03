/**
 * Project a focused arrangement window onto aligned multi-channel step rows
 * for the Pattern Tracker All-Channels mode (spec 113).
 */

import type { AST, SequenceItem } from '@beatbax/engine';
import { listStatementSpans } from '@beatbax/engine/parser';
import { buildChannelTimelines, getAstChannelSpecTokens } from './arrangement-slice.js';
import { extractStatementText, patternStepCount } from './pattern-editor-model.js';

export interface SliceWindow {
  startStep: number;
  endStep: number;
}

export interface SliceStepCell {
  /** Absolute song step (16th). */
  songStep: number;
  channelId: number;
  patName: string;
  /** Local step inside the authored `pat` (0-based). */
  localStep: number;
  /** Which pass of a repeating pattern this cell belongs to (0 = primary). */
  passIndex: number;
  /** True when this cell is a later loop pass of a short pattern in the window. */
  isGhostRepeat: boolean;
  /** Sequence / slot transforms such as `oct(-1)`, `rev`, `rot(4)`. */
  transforms: string[];
  /** Non-null when the cell must not be edited from slice view. */
  readOnlyReason: string | null;
  seqName: string | null;
  channelItemIndex: number | null;
  repeatIndex: number;
}

export interface SliceChannelRow {
  channelId: number;
  instrument: string | null;
  /** True when this channel ends before the window end. */
  endsEarly: boolean;
  /** Exclusive end step of this channel's timeline. */
  channelEndStep: number;
  cells: SliceStepCell[];
}

export interface SliceStepMatrix {
  window: SliceWindow;
  /** Column headers: absolute song steps in the window. */
  steps: number[];
  rows: SliceChannelRow[];
  /** True when at least one channel ends before the window end. */
  hasLengthMismatch: boolean;
}

function serializeSeqModifier(mod: NonNullable<SequenceItem['transforms']>[number]): string {
  if (mod.raw) return mod.raw;
  if (mod.value !== undefined && mod.value !== null && String(mod.value).length > 0) {
    return `${mod.kind}(${mod.value})`;
  }
  return mod.kind;
}

interface SequencePass {
  name: string;
  transforms: string[];
  pass: number;
}

function expandSequencePasses(ast: AST, seqName: string, stack = new Set<string>()): SequencePass[] {
  if (stack.has(seqName)) return [];
  stack.add(seqName);
  const passes: SequencePass[] = [];
  const passesByLocation = new Map<number, number>();
  for (const item of ast.sequenceItems?.[seqName] ?? []) {
    const mods = (item.transforms ?? []).map(serializeSeqModifier);
    const nested = ast.sequenceItems?.[item.name] ? expandSequencePasses(ast, item.name, stack) : null;
    const loc = item.loc?.start.offset;
    const basePass = loc == null ? 0 : passesByLocation.get(loc) ?? 0;
    const endPass = basePass + (item.repeat ?? 1);
    if (loc != null) passesByLocation.set(loc, endPass);
    // The parser also represents grouped/repeated items as multiple copies of
    // the same source span. Distinct slots with the same name have distinct spans.
    for (let pass = basePass; pass < endPass; pass++) {
      if (nested) {
        passes.push(...nested.map((leaf) => ({ ...leaf, transforms: [...leaf.transforms, ...mods], pass: Math.max(pass, leaf.pass) })));
      } else {
        passes.push({ name: item.name, transforms: mods, pass });
      }
    }
  }
  stack.delete(seqName);
  return passes;
}

function isTimeReorderTransform(mod: string): boolean {
  return /^(?:rev|reverse|rot|rotate|pal|palindrome|slow|fast|arp|every|off|lag|pick|chunk|shuffle)(?:\(|$)/i.test(mod.trim());
}

function patternLength(ast: AST | null | undefined, song: any, patName: string): number {
  const fromEvents = patternStepCount(ast?.patternEvents?.[patName]);
  if (fromEvents > 0) return fromEvents;
  const tokens = song?.pats?.[patName];
  if (Array.isArray(tokens) && tokens.length > 0) return tokens.length;
  return 1;
}

/**
 * Build the All-Channels slice matrix for `[window.startStep, window.endStep)`.
 */
export function projectSliceStepMatrix(
  source: string,
  song: any,
  ast: AST | null | undefined,
  window: SliceWindow,
): SliceStepMatrix {
  const startStep = Math.max(0, Math.floor(window.startStep));
  const endStep = Math.max(startStep, Math.floor(window.endStep));
  const steps: number[] = [];
  for (let s = startStep; s < endStep; s++) steps.push(s);

  const timelines = buildChannelTimelines(source, song, ast);
  const declarationMods = new Map<string, string[]>();
  const sequencePasses = new Map<string, SequencePass[]>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') {
      const head = span.hasDeclarationModifier ? extractStatementText(source, span).split('=', 1)[0]! : '';
      declarationMods.set(span.name, head.split(':').slice(1).map((mod) => mod.trim()));
    }
  }
  const rows: SliceChannelRow[] = timelines.map((row) => {
    const channelEndStep = row.segments.length > 0
      ? row.segments[row.segments.length - 1]!.endStep
      : 0;
    const endsEarly = channelEndStep < endStep;
    const cells: SliceStepCell[] = [];

    const tokens = getAstChannelSpecTokens(ast?.channels.find((ch) => ch.id === row.channelId));
    const indices = new Map<string, number>();
    for (const seg of row.segments) {
      if (seg.startStep >= endStep) break;
      const key = `${seg.channelItemIndex}:${seg.seqName}:${seg.repeatIndex}`;
      const index = indices.get(key) ?? 0;
      indices.set(key, index + 1);
      if (seg.endStep <= startStep) continue;
      let slot: SequencePass | undefined;
      if (ast && seg.seqName) {
        if (!sequencePasses.has(seg.seqName)) sequencePasses.set(seg.seqName, expandSequencePasses(ast, seg.seqName));
        slot = sequencePasses.get(seg.seqName)?.[index];
      }
      const channelToken = seg.channelItemIndex == null ? '' : tokens[seg.channelItemIndex] ?? '';
      const channelMods = channelToken.replace(/\s*\*\s*\d+\s*$/, '').split(':').slice(1);
      const decl = declarationMods.get(seg.patName) ?? [];
      const transforms = [...new Set([...(slot?.transforms ?? []), ...channelMods, ...decl])];
      const readOnlyReason = transforms.some(isTimeReorderTransform)
        ? 'Transforms that change timing or step order (such as :rev / :rot) are read-only in All Channels view.'
        : decl.length ? 'Patterns with declaration modifiers are read-only; edit them in Monaco.'
        : slot && slot.name !== seg.patName ? 'This step does not map to an authored pattern item.'
        : null;
      const patLen = patternLength(ast, song, seg.patName);
      for (let songStep = Math.max(startStep, seg.startStep); songStep < Math.min(endStep, seg.endStep); songStep++) {
        const offset = songStep - seg.startStep;
        const passIndex = Math.max(seg.repeatIndex, slot?.pass ?? 0, Math.floor(offset / patLen));
        cells.push({
          songStep,
          channelId: row.channelId,
          patName: seg.patName,
          localStep: offset % patLen,
          passIndex,
          isGhostRepeat: passIndex > 0,
          transforms,
          readOnlyReason,
          seqName: seg.seqName,
          channelItemIndex: seg.channelItemIndex,
          repeatIndex: seg.repeatIndex,
        });
      }
    }

    return {
      channelId: row.channelId,
      instrument: row.inst,
      endsEarly,
      channelEndStep,
      cells,
    };
  });

  return {
    window: { startStep, endStep },
    steps,
    rows,
    hasLengthMismatch: rows.some((r) => r.endsEarly),
  };
}
