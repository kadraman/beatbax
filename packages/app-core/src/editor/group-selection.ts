/**
 * Group a contiguous block multi-selection in one editable lane into a new
 * `seq` definition (117 T022, US2 scenario 1).
 *
 * Accepts the per-lane `VisualSelection` models (T009) and applies one compound
 * source edit (T011a `groupSequenceItems` for classic `seq` / `channel` lanes,
 * `rewriteSectionRoleItems` + `insertSeqDefinition` for Song-page role lanes),
 * so the whole gesture is a single undoable edit followed by one parse.
 *
 * Refusals:
 * - the selection spans more than one lane (cross-lane grouping is refused with
 *   an explanation rather than guessing which lane to use),
 * - the selection in the lane is not a contiguous run of at least two blocks,
 * - the lane is read-only (cat(...) / composition / generated),
 * - grouping would create a `seq` reference cycle (a selected item already
 *   reaches the target `seq` through nested `seq` items, FR-017), matching the
 *   expander's cycle warning,
 * - an explicitly requested name is invalid or already taken.
 */

import type { AST } from '@beatbax/engine';

import { listStatementSpans } from '@beatbax/engine/parser';

import {
  groupSequenceItems,
  insertSeqDefinition,
  suggestFreeSeqName,
  type CompoundEditResult,
} from './arrangement-transaction.js';

import {
  formatSequenceItem,
  inspectSequenceTarget,
  type SequenceEditTarget,
} from './sequence-editor-writeback.js';

import {
  inspectSectionRoleTarget,
  rewriteSectionRoleItems,
  type SectionRoleEditItem,
} from './section-form-writeback.js';

import type { VisualSelection } from './visual-selection.js';

/** A lane whose blocks can be grouped: classic `seq`, classic `channel`, or a Song-page section role. */
export type GroupLaneTarget =
  | SequenceEditTarget
  | { kind: 'role'; sectionName: string; role: string };

export interface LaneBlockSelection {
  target: GroupLaneTarget;
  selection: VisualSelection;
}

export interface GroupSelectionResult extends CompoundEditResult {
  newSeqName?: string;
}

function fail(source: string, reason: string): GroupSelectionResult {
  return { ok: false, reason, nextSource: source };
}

function isIdentifier(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(name);
}

function isNameTaken(source: string, name: string): boolean {
  for (const span of listStatementSpans(source)) {
    if ((span.kind === 'seq' || span.kind === 'pat') && span.name === name) return true;
  }
  return false;
}

/** `seq` → `seq` reference edges from the parsed AST (FR-017: a `seq` item may name another `seq`). */
function seqReferenceGraph(ast: AST): Map<string, string[]> {
  const items = ast.sequenceItems ?? {};
  const graph = new Map<string, string[]>();
  for (const [name, list] of Object.entries(items)) {
    const refs: string[] = [];
    for (const item of list ?? []) {
      if (item && typeof item.name === 'string' && Object.prototype.hasOwnProperty.call(items, item.name)) {
        refs.push(item.name);
      }
    }
    graph.set(name, refs);
  }
  return graph;
}

/** True when `from` reaches `to` through `seq` references (including `from === to`). */
export function seqReferences(ast: AST, from: string, to: string): boolean {
  if (from === to) return true;
  const graph = seqReferenceGraph(ast);
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === to) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const next of graph.get(current) ?? []) stack.push(next);
  }
  return false;
}

function cloneRoleItem(item: SectionRoleEditItem): SectionRoleEditItem {
  return { name: item.name, modifiers: [...item.modifiers] };
}

/**
 * Group the selected blocks of one lane into a new `seq`.
 *
 * `lanes` carries one entry per lane that participates in the gesture; entries
 * with an empty selection are ignored. Exactly one lane must hold a contiguous
 * selection of at least two block indices.
 */
export function groupSelectedBlocksIntoSequence(
  source: string,
  ast: AST,
  lanes: LaneBlockSelection[],
  newName?: string,
): GroupSelectionResult {
  const active = lanes.filter((lane) => lane.selection.size > 0);
  if (active.length === 0) {
    return fail(source, 'Select at least two contiguous blocks in one lane to group them into a sequence.');
  }
  if (active.length > 1) {
    return fail(
      source,
      `Group into sequence works within one lane; the selection spans ${active.length} lanes. Narrow the selection to a single lane.`,
    );
  }

  const { target, selection } = active[0]!;
  const indices = selection.indices();
  if (indices.length < 2 || !selection.isContiguous) {
    return fail(source, 'Group into sequence needs a contiguous multi-selection of at least two blocks in one lane.');
  }

  const requested = newName?.trim() ?? '';
  if (requested && !isIdentifier(requested)) {
    return fail(source, 'Sequence name must start with a letter or underscore.');
  }
  if (requested && isNameTaken(source, requested)) {
    return fail(source, `Sequence or pattern '${requested}' already exists.`);
  }
  const chosen = requested || suggestFreeSeqName('group', source);

  const start = indices[0]!;
  const end = indices[indices.length - 1]! + 1;

  if (target.kind === 'role') {
    const model = inspectSectionRoleTarget(source, ast, target.sectionName, target.role);
    if (model.readOnly) return fail(source, model.readOnlyReason ?? 'Section role is read-only.');
    if (start < 0 || end > model.items.length) {
      return fail(source, 'Selection is out of range for this lane.');
    }
    const body = model.items.slice(start, end).map(formatSequenceItem).join(' ');
    const nextItems: SectionRoleEditItem[] = [
      ...model.items.slice(0, start).map(cloneRoleItem),
      { name: chosen, modifiers: [] },
      ...model.items.slice(end).map(cloneRoleItem),
    ];
    const rewritten = rewriteSectionRoleItems(source, model, nextItems);
    if (!rewritten.ok) return fail(source, rewritten.reason ?? 'Could not rewrite the role.');
    return { ok: true, nextSource: insertSeqDefinition(rewritten.nextSource, chosen, body), newSeqName: chosen };
  }

  const model = inspectSequenceTarget(source, ast, target);
  if (model.readOnly) return fail(source, model.readOnlyReason ?? 'Lane is read-only.');
  if (start < 0 || end > model.items.length) {
    return fail(source, 'Selection is out of range for this lane.');
  }

  if (target.kind === 'seq') {
    for (const index of indices) {
      const name = model.items[index]?.name;
      if (name && seqReferences(ast, name, target.seqName)) {
        return fail(source, `Grouping would create a cycle: '${name}' already references '${target.seqName}'.`);
      }
    }
  }

  const res = groupSequenceItems(source, ast, target, start, end, chosen);
  if (!res.ok) return fail(source, res.reason ?? 'Could not group the selection.');
  return { ok: true, nextSource: res.nextSource, newSeqName: chosen };
}
