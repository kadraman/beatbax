/**
 * Platform-agnostic writeback for classic `seq` definitions and `channel N => ...` clauses.
 * Composition forms (`cat`, `alias`, `section`, `form`, `channel auto`) remain read-only (spec 105).
 */

import type { AST, SequenceItem } from '@beatbax/engine';
import { listStatementSpans, type StatementSpan } from '@beatbax/engine/parser';
import { extractStatementText, insertPatternDefinition, lineColToOffset } from './pattern-editor-model.js';
import { suggestClonePatternName } from './pattern-naming.js';

export type SequenceEditTarget =
  | { kind: 'seq'; seqName: string }
  | { kind: 'channel'; channelId: number };

export interface SequenceEditItem {
  name: string;
  modifiers: string[];
}

export interface SequenceEditorModel {
  target: SequenceEditTarget;
  readOnly: boolean;
  readOnlyReason?: string;
  isCompact: boolean;
  statementKey: string;
  span: StatementSpan | null;
  items: SequenceEditItem[];
  /** Channel IDs that reference this `seq` (populated for `kind: 'seq'`). */
  sharedConsumers: number[];
  /** For `kind: 'channel'`: preserved non-arrangement clauses (e.g. `inst lead`, `speed 2`, `lock ...`). */
  channelPrefixClauses?: string[];
  channelListKeyword?: 'seq' | 'pat';
}

export interface SequenceEditResult {
  ok: boolean;
  reason?: string;
  model: SequenceEditorModel;
  nextSource: string;
  requiresFlattenConfirm: boolean;
  statementKey: string;
  sharedConsumers: number[];
}

/** Result of forking one sequence slot into a new `pat` definition (spec 113). */
export interface ClonePatternSlotResult extends SequenceEditResult {
  /** New `pat` name written into the forked slot, or `''` when the edit failed. */
  newPatternName: string;
  /** Index of the forked item in the rewritten sequence item list. */
  itemIndex: number;
}

function formatSeqItem(item: SequenceEditItem): string {
  return item.modifiers.length > 0
    ? `${item.name}:${item.modifiers.join(':')}`
    : item.name;
}

function isCompactSequenceRhs(rhsText: string): boolean {
  return /\*/.test(rhsText) || /(?:^|\s)\(/.test(rhsText);
}

function serializeSeqModifier(mod: NonNullable<SequenceItem['transforms']>[number]): string {
  if (mod.raw) return mod.raw;
  if (mod.value !== undefined && mod.value !== null && String(mod.value).length > 0) {
    return `${mod.kind}(${mod.value})`;
  }
  return mod.kind;
}

function expandSequenceItems(rawItems: SequenceItem[]): SequenceEditItem[] {
  const out: SequenceEditItem[] = [];
  for (const item of rawItems) {
    const mods = (item.transforms ?? []).map(serializeSeqModifier);
    const rep = Math.max(1, Math.floor(item.repeat ?? 1));
    for (let r = 0; r < rep; r++) {
      out.push({ name: item.name, modifiers: [...mods] });
    }
  }
  return out;
}

function findSeqSpan(source: string, seqName: string): Extract<StatementSpan, { kind: 'seq' }> | null {
  let found: Extract<StatementSpan, { kind: 'seq' }> | null = null;
  for (const s of listStatementSpans(source)) {
    if (s.kind === 'seq' && s.name === seqName) found = s;
  }
  return found;
}

function findChannelSpan(source: string, channelId: number): Extract<StatementSpan, { kind: 'channel' }> | null {
  let found: Extract<StatementSpan, { kind: 'channel' }> | null = null;
  for (const s of listStatementSpans(source)) {
    if (s.kind === 'channel' && s.channel === channelId) found = s;
  }
  return found;
}

function parseChannelClauses(rhs: string): {
  prefixClauses: string[];
  listKeyword: 'seq' | 'pat' | null;
  listRhs: string;
  hasForm: boolean;
} {
  // Strip trailing comment if any
  const commentIdx = rhs.indexOf('#');
  const code = (commentIdx >= 0 ? rhs.slice(0, commentIdx) : rhs).trim();

  // Match `seq ...` or `pat ...` at top-level clause boundaries
  const seqOrPatMatch = code.match(/(?:^|\s)(seq|pat)\s+(.+)$/);
  const formMatch = /(?:^|\s)form\s+/.test(code);
  if (formMatch) {
    return { prefixClauses: [code], listKeyword: null, listRhs: '', hasForm: true };
  }
  if (!seqOrPatMatch || seqOrPatMatch.index === undefined) {
    return { prefixClauses: [code], listKeyword: null, listRhs: '', hasForm: false };
  }
  const keywordOffset = seqOrPatMatch[0].startsWith(' ') || seqOrPatMatch[0].startsWith('\t')
    ? seqOrPatMatch.index + 1
    : seqOrPatMatch.index;
  const prefix = code.slice(0, keywordOffset).trim();
  const listKeyword = seqOrPatMatch[1] as 'seq' | 'pat';
  const listRhs = seqOrPatMatch[2].trim();
  return {
    prefixClauses: prefix ? [prefix] : [],
    listKeyword,
    listRhs,
    hasForm: false,
  };
}

/**
 * Expand a classic flat seq/pat list, including engine RepeatSuffix spellings
 * (`name*3`, `name * 3`, `name *3`, `name* 3`) and `:mod` suffixes.
 */
function parseFlatTokenList(rhs: string): SequenceEditItem[] {
  const text = rhs.trim();
  if (!text) return [];
  const out: SequenceEditItem[] = [];
  let i = 0;
  const isSep = (c: string): boolean => c === ' ' || c === '\t' || c === ',' || c === '\n' || c === '\r';
  while (i < text.length) {
    while (i < text.length && isSep(text[i]!)) i++;
    if (i >= text.length || text[i] === '#') break;
    if (text[i] === '(') {
      // Grouped RHS stays compact/read-mostly elsewhere; skip balanced group + optional *N.
      let depth = 0;
      while (i < text.length) {
        const ch = text[i]!;
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          i++;
          if (depth === 0) break;
          continue;
        }
        i++;
      }
      while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
      if (i < text.length && text[i] === '*') {
        i++;
        while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
        while (i < text.length && /[0-9]/.test(text[i]!)) i++;
      }
      continue;
    }
    if (!/[A-Za-z_]/.test(text[i]!)) {
      i++;
      continue;
    }
    const start = i;
    while (i < text.length && /[A-Za-z0-9_-]/.test(text[i]!)) i++;
    while (i < text.length && text[i] === ':') {
      i++;
      while (i < text.length && /[A-Za-z0-9_()-]/.test(text[i]!)) i++;
    }
    const baseAndMods = text.slice(start, i);
    while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
    let rep = 1;
    if (i < text.length && text[i] === '*') {
      i++;
      while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
      const numStart = i;
      while (i < text.length && /[0-9]/.test(text[i]!)) i++;
      if (i > numStart) {
        rep = Math.max(1, parseInt(text.slice(numStart, i), 10) || 1);
      }
    }
    const parts = baseAndMods.split(':');
    const name = parts[0]!;
    const modifiers = parts.slice(1);
    for (let r = 0; r < rep; r++) {
      out.push({ name, modifiers: [...modifiers] });
    }
  }
  return out;
}

export function inspectSequenceTarget(
  source: string,
  _ast: AST,
  target: SequenceEditTarget,
): SequenceEditorModel {
  if (target.kind === 'seq') {
    const statementKey = `seq:${target.seqName}`;
    const span = findSeqSpan(source, target.seqName);
    const sharedConsumers: number[] = [];
    for (const s of listStatementSpans(source)) {
      if (s.kind !== 'channel') continue;
      const chText = extractStatementText(source, s);
      const arrowIdx = chText.indexOf('=>');
      const chRhs = arrowIdx >= 0 ? chText.slice(arrowIdx + 2) : '';
      const parsedCh = parseChannelClauses(chRhs);
      if (parsedCh.listKeyword === 'seq') {
        const refs = parseFlatTokenList(parsedCh.listRhs);
        if (refs.some((r) => r.name === target.seqName)) {
          sharedConsumers.push(s.channel);
        }
      }
    }

    if (!span) {
      return {
        target,
        readOnly: true,
        readOnlyReason: `Sequence '${target.seqName}' is generated or missing — this lane is read-only on the grid.`,
        isCompact: false,
        statementKey,
        span: null,
        items: [],
        sharedConsumers,
      };
    }

    if (span.isCat) {
      return {
        target,
        readOnly: true,
        readOnlyReason: `Sequence '${target.seqName}' uses cat() — this lane is read-only on the grid.`,
        isCompact: false,
        statementKey,
        span,
        items: [],
        sharedConsumers,
      };
    }

    const stmtText = extractStatementText(source, span);
    const eqIdx = stmtText.indexOf('=');
    const rhsRaw = eqIdx >= 0 ? stmtText.slice(eqIdx + 1) : '';
    const isCompact = isCompactSequenceRhs(rhsRaw);
    const rawItems = _ast.sequenceItems?.[target.seqName] ?? [];
    const items = rawItems.length > 0
      ? expandSequenceItems(rawItems)
      : (_ast.seqs?.[target.seqName] ?? []).map((name) => ({ name, modifiers: [] }));

    return {
      target,
      readOnly: false,
      isCompact,
      statementKey,
      span,
      items,
      sharedConsumers,
    };
  }

  // target.kind === 'channel'
  const statementKey = `channel:${target.channelId}`;
  const span = findChannelSpan(source, target.channelId);
  if (!span) {
    return {
      target,
      readOnly: true,
      readOnlyReason: `Channel ${target.channelId} is managed by channel auto / composition — this lane is read-only on the grid.`,
      isCompact: false,
      statementKey,
      span: null,
      items: [],
      sharedConsumers: [target.channelId],
    };
  }

  const stmtText = extractStatementText(source, span);
  const arrowIdx = stmtText.indexOf('=>');
  const rhsRaw = arrowIdx >= 0 ? stmtText.slice(arrowIdx + 2) : '';
  const parsed = parseChannelClauses(rhsRaw);
  if (parsed.hasForm || !parsed.listKeyword) {
    return {
      target,
      readOnly: true,
      readOnlyReason: `Channel ${target.channelId} uses composition form or has no seq/pat list — this lane is read-only on the grid.`,
      isCompact: false,
      statementKey,
      span,
      items: [],
      sharedConsumers: [target.channelId],
    };
  }

  const isCompact = isCompactSequenceRhs(parsed.listRhs);
  const items = parseFlatTokenList(parsed.listRhs);

  return {
    target,
    readOnly: false,
    isCompact,
    statementKey,
    span,
    items,
    sharedConsumers: [target.channelId],
    channelPrefixClauses: parsed.prefixClauses,
    channelListKeyword: parsed.listKeyword,
  };
}

function rewriteSequenceSource(
  source: string,
  model: SequenceEditorModel,
  nextItems: SequenceEditItem[],
): SequenceEditResult {
  if (!model.span) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Target span unavailable.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  if (nextItems.length === 0) {
    return {
      ok: false,
      reason: 'Cannot delete the last item in the sequence.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const formattedItems = nextItems.map(formatSeqItem).join(' ');
  let replacement: string;
  if (model.target.kind === 'seq') {
    replacement = `seq ${model.target.seqName} = ${formattedItems}`;
  } else {
    const prefix = (model.channelPrefixClauses ?? []).filter(Boolean).join(' ');
    const kw = model.channelListKeyword ?? 'seq';
    const listPart = `${kw} ${formattedItems}`;
    const body = prefix ? `${prefix} ${listPart}` : listPart;
    replacement = `channel ${model.target.channelId} => ${body}`;
  }

  const start = lineColToOffset(source, model.span.loc.start.line, model.span.loc.start.column);
  const end = lineColToOffset(source, model.span.loc.end.line, model.span.loc.end.column);
  const nextSource = source.slice(0, start) + replacement + source.slice(end);

  return {
    ok: true,
    model: { ...model, items: nextItems },
    nextSource,
    requiresFlattenConfirm: model.isCompact,
    statementKey: model.statementKey,
    sharedConsumers: model.sharedConsumers,
  };
}

export function moveItem(
  source: string,
  model: SequenceEditorModel,
  fromIndex: number,
  toIndex: number,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (
    fromIndex < 0 || fromIndex >= model.items.length
    || toIndex < 0 || toIndex >= model.items.length
    || fromIndex === toIndex
  ) {
    return {
      ok: false,
      reason: 'Move indices out of range or unchanged.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  const [moved] = nextItems.splice(fromIndex, 1);
  nextItems.splice(toIndex, 0, moved);
  return rewriteSequenceSource(source, model, nextItems);
}

export function duplicateItem(
  source: string,
  model: SequenceEditorModel,
  index: number,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (index < 0 || index >= model.items.length) {
    return {
      ok: false,
      reason: `Index ${index} out of range.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  const copy = { name: nextItems[index].name, modifiers: [...nextItems[index].modifiers] };
  nextItems.splice(index + 1, 0, copy);
  return rewriteSequenceSource(source, model, nextItems);
}

export function deleteItem(
  source: string,
  model: SequenceEditorModel,
  index: number,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (index < 0 || index >= model.items.length) {
    return {
      ok: false,
      reason: `Index ${index} out of range.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  // Empty `seq name =` / bare channel lists fail to parse; refuse the last item
  // (same posture as section-role delete in section-form-writeback).
  if (model.items.length <= 1) {
    return {
      ok: false,
      reason: 'Cannot delete the last item in the sequence.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  nextItems.splice(index, 1);
  return rewriteSequenceSource(source, model, nextItems);
}

function findPatSpan(source: string, patternName: string): Extract<StatementSpan, { kind: 'pat' }> | null {
  let found: Extract<StatementSpan, { kind: 'pat' }> | null = null;
  for (const s of listStatementSpans(source)) {
    if (s.kind === 'pat' && s.name === patternName) found = s;
  }
  return found;
}

function extractPatRhs(source: string, patternName: string): string | null {
  const span = findPatSpan(source, patternName);
  if (!span) return null;
  const stmtText = extractStatementText(source, span);
  const eqIdx = stmtText.indexOf('=');
  if (eqIdx < 0) return null;
  return stmtText.slice(eqIdx + 1).trim() || '.';
}

function existingPatNames(source: string): string[] {
  const names: string[] = [];
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') names.push(span.name);
  }
  return names;
}

function failClone(
  source: string,
  model: SequenceEditorModel,
  index: number,
  reason: string,
): ClonePatternSlotResult {
  return {
    ok: false,
    reason,
    model,
    nextSource: source,
    requiresFlattenConfirm: false,
    statementKey: model.statementKey,
    sharedConsumers: model.sharedConsumers,
    newPatternName: '',
    itemIndex: index,
  };
}

/**
 * Replace the pattern name at one classic `seq` / `channel` slot while preserving
 * that slot's modifiers (spec 113 Swap).
 */
export function swapSequenceItem(
  source: string,
  model: SequenceEditorModel,
  index: number,
  newPatternName: string,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (index < 0 || index >= model.items.length) {
    return {
      ok: false,
      reason: `Index ${index} out of range.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  const name = newPatternName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return {
      ok: false,
      reason: 'Pattern name must start with a letter or underscore.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (!existingPatNames(source).includes(name)) {
    return {
      ok: false,
      reason: `Pattern '${name}' is not defined.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  nextItems[index] = { name, modifiers: [...nextItems[index].modifiers] };
  return rewriteSequenceSource(source, model, nextItems);
}

/**
 * Insert an existing `pat` after `afterIndex` (or at the end when `afterIndex` is
 * null / past the last item) on a classic `seq` / `channel` list (spec 113 Insert).
 */
export function insertSequenceItem(
  source: string,
  model: SequenceEditorModel,
  patternName: string,
  afterIndex: number | null = null,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  const name = patternName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return {
      ok: false,
      reason: 'Pattern name must start with a letter or underscore.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  if (!existingPatNames(source).includes(name)) {
    return {
      ok: false,
      reason: `Pattern '${name}' is not defined.`,
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  const insertAt = afterIndex == null || afterIndex < 0
    ? nextItems.length
    : Math.min(afterIndex + 1, nextItems.length);
  nextItems.splice(insertAt, 0, { name, modifiers: [] });
  return rewriteSequenceSource(source, model, nextItems);
}

/**
 * Fork one classic `seq` / `channel` slot into a new `pat` with the same RHS,
 * rewriting only that slot (spec 113 Clone Unique). Compact parent statements
 * still require the 105 flatten confirmation before the expanded item list is kept.
 */
export function clonePatternSlot(
  source: string,
  model: SequenceEditorModel,
  index: number,
  options?: { newName?: string },
): ClonePatternSlotResult {
  if (model.readOnly) {
    return failClone(source, model, index, model.readOnlyReason ?? 'Sequence target is read-only.');
  }
  if (index < 0 || index >= model.items.length) {
    return failClone(source, model, index, `Index ${index} out of range.`);
  }

  const item = model.items[index];
  const rhs = extractPatRhs(source, item.name);
  if (rhs === null) {
    return failClone(source, model, index, `Pattern '${item.name}' is not a classic pat definition.`);
  }

  const existing = existingPatNames(source);
  const newPatternName = (options?.newName?.trim() && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(options.newName.trim())
    ? options.newName.trim()
    : suggestClonePatternName(item.name, existing));
  if (existing.includes(newPatternName)) {
    return failClone(source, model, index, `Pattern '${newPatternName}' already exists.`);
  }

  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  nextItems[index] = { name: newPatternName, modifiers: [...item.modifiers] };

  // Rewrite the sequence first so original span offsets stay valid, then place the
  // new `pat` after the last existing pattern (before seq / channel / section / form).
  const rewritten = rewriteSequenceSource(source, model, nextItems);
  if (!rewritten.ok) {
    return {
      ...rewritten,
      newPatternName: '',
      itemIndex: index,
    };
  }
  return {
    ...rewritten,
    nextSource: insertPatternDefinition(rewritten.nextSource, newPatternName, rhs),
    newPatternName,
    itemIndex: index,
  };
}

/** Format an item for serialization (`name` or `name:mod1:mod2`). */
export function formatSequenceItem(item: SequenceEditItem): string {
  return formatSeqItem(item);
}

/** Rewrite a sequence/channel statement to exactly `nextItems` (exported for compound gestures). */
export function rewriteSequenceItems(
  source: string,
  model: SequenceEditorModel,
  nextItems: SequenceEditItem[],
): SequenceEditResult {
  return rewriteSequenceSource(source, model, nextItems);
}

/** Insert an existing item (with preserved modifiers) after `afterIndex`. */
export function insertSequenceItemWithModifiers(
  source: string,
  model: SequenceEditorModel,
  item: SequenceEditItem,
  afterIndex: number | null = null,
): SequenceEditResult {
  if (model.readOnly) {
    return {
      ok: false,
      reason: model.readOnlyReason ?? 'Sequence target is read-only.',
      model,
      nextSource: source,
      requiresFlattenConfirm: false,
      statementKey: model.statementKey,
      sharedConsumers: model.sharedConsumers,
    };
  }
  const nextItems = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  const insertAt = afterIndex == null || afterIndex < 0
    ? nextItems.length
    : Math.min(afterIndex + 1, nextItems.length);
  nextItems.splice(insertAt, 0, { name: item.name, modifiers: [...item.modifiers] });
  return rewriteSequenceSource(source, model, nextItems);
}
