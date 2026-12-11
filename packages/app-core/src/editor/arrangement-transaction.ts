/**
 * Compound arrangement transactions (117 T011a). Each helper returns one
 * `nextSource` so the caller can apply a single undoable edit and one parse,
 * even when the operation touches two statements.
 */

import type { AST } from '@beatbax/engine';
import { listStatementSpans, parse } from '@beatbax/engine/parser';
import {
  deleteItem,
  formatSequenceItem,
  inspectSequenceTarget,
  insertSequenceItemWithModifiers,
  rewriteSequenceItems,
  type SequenceEditItem,
  type SequenceEditTarget,
} from './sequence-editor-writeback.js';

export interface CompoundEditResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  /** Name of the `seq` definition created by a group operation, when it succeeded. */
  newSeqName?: string;
}

function isIdentifier(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(name);
}

function existingSeqNames(source: string): Set<string> {
  const names = new Set<string>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'seq') names.add(span.name);
  }
  return names;
}

/** Suggest a free `seq` name (`group`, `group2`, …) not colliding with any `seq` or `pat`. */
export function suggestFreeSeqName(base: string, source: string): string {
  const taken = new Set<string>(existingSeqNames(source));
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') taken.add(span.name);
  }
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

/** Place a new `seq name = body` after the last existing `seq` (or at the top). */
export function insertSeqDefinition(source: string, name: string, body: string): string {
  const lines = source.split(/\r\n|\r|\n/);
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let lastSeqEnd = -1;
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'seq') lastSeqEnd = Math.max(lastSeqEnd, span.loc.end.line);
  }
  if (lastSeqEnd > 0) {
    lines.splice(lastSeqEnd, 0, `seq ${name} = ${body}`);
    return lines.join(eol);
  }
  return `seq ${name} = ${body}${eol}${source}`;
}

/**
 * Move one item from `fromTarget[fromIndex]` to `toTarget` after `insertAfter`.
 * The source must have more than one item (a lane cannot be left empty).
 */
export function transferSequenceItem(
  source: string,
  ast: AST,
  fromTarget: SequenceEditTarget,
  fromIndex: number,
  toTarget: SequenceEditTarget,
  insertAfter: number,
): CompoundEditResult {
  const fromModel = inspectSequenceTarget(source, ast, fromTarget);
  if (fromModel.readOnly) return { ok: false, reason: fromModel.readOnlyReason, nextSource: source };
  if (fromIndex < 0 || fromIndex >= fromModel.items.length) {
    return { ok: false, reason: 'Move index out of range.', nextSource: source };
  }
  if (fromModel.items.length <= 1) {
    return { ok: false, reason: 'Cannot move the last item out of a sequence.', nextSource: source };
  }
  const moving: SequenceEditItem = {
    name: fromModel.items[fromIndex]!.name,
    modifiers: [...fromModel.items[fromIndex]!.modifiers],
  };

  const removed = deleteItem(source, fromModel, fromIndex);
  if (!removed.ok) return { ok: false, reason: removed.reason, nextSource: source };

  let nextAst: AST;
  try {
    nextAst = parse(removed.nextSource);
  } catch {
    return { ok: false, reason: 'Move produced invalid source.', nextSource: source };
  }
  const toModel = inspectSequenceTarget(removed.nextSource, nextAst, toTarget);
  if (toModel.readOnly) return { ok: false, reason: toModel.readOnlyReason, nextSource: removed.nextSource };
  const inserted = insertSequenceItemWithModifiers(removed.nextSource, toModel, moving, insertAfter);
  if (!inserted.ok) return { ok: false, reason: inserted.reason, nextSource: removed.nextSource };
  return { ok: true, nextSource: inserted.nextSource };
}

/** Insert a linked duplicate of `fromTarget[fromIndex]` into `toTarget`. */
export function copySequenceItem(
  source: string,
  ast: AST,
  fromTarget: SequenceEditTarget,
  fromIndex: number,
  toTarget: SequenceEditTarget,
  insertAfter: number,
): CompoundEditResult {
  const fromModel = inspectSequenceTarget(source, ast, fromTarget);
  if (fromModel.readOnly) return { ok: false, reason: fromModel.readOnlyReason, nextSource: source };
  if (fromIndex < 0 || fromIndex >= fromModel.items.length) {
    return { ok: false, reason: 'Copy index out of range.', nextSource: source };
  }
  const copy: SequenceEditItem = {
    name: fromModel.items[fromIndex]!.name,
    modifiers: [...fromModel.items[fromIndex]!.modifiers],
  };
  const toModel = inspectSequenceTarget(source, ast, toTarget);
  if (toModel.readOnly) return { ok: false, reason: toModel.readOnlyReason, nextSource: source };
  const inserted = insertSequenceItemWithModifiers(source, toModel, copy, insertAfter);
  return inserted.ok
    ? { ok: true, nextSource: inserted.nextSource }
    : { ok: false, reason: inserted.reason, nextSource: source };
}


/**
 * Group a contiguous range `[startIndex, endIndex)` of one sequence into a new
 * `seq`, replacing the range with a single reference. Item modifiers are moved
 * into the new sequence's body so timing and pitch are preserved.
 */
export function groupSequenceItems(
  source: string,
  ast: AST,
  target: SequenceEditTarget,
  startIndex: number,
  endIndex: number,
  newName?: string,
): CompoundEditResult {
  const model = inspectSequenceTarget(source, ast, target);
  if (model.readOnly) return { ok: false, reason: model.readOnlyReason, nextSource: source };
  if (startIndex < 0 || endIndex > model.items.length || endIndex - startIndex < 2) {
    return { ok: false, reason: 'Group selection must contain at least two contiguous items.', nextSource: source };
  }
  const chosen = newName?.trim() && isIdentifier(newName.trim()) ? newName.trim() : suggestFreeSeqName('group', source);
  if (!isIdentifier(chosen)) {
    return { ok: false, reason: 'Name must start with a letter or underscore.', nextSource: source };
  }

  const selected = model.items.slice(startIndex, endIndex);
  const body = selected.map(formatSequenceItem).join(' ');
  const nextItems: SequenceEditItem[] = [
    ...model.items.slice(0, startIndex),
    { name: chosen, modifiers: [] },
    ...model.items.slice(endIndex),
  ];
  const rewritten = rewriteSequenceItems(source, model, nextItems);
  if (!rewritten.ok) return { ok: false, reason: rewritten.reason, nextSource: source };

  return { ok: true, nextSource: insertSeqDefinition(rewritten.nextSource, chosen, body), newSeqName: chosen };
}
