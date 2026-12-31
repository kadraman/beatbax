/**
 * 117 (T013) drag-and-drop arranging: transport payloads and absolute-index
 * writebacks for classic `seq` / `channel` lanes. Section roles arrange on the
 * Song page (T023), so they are out of scope here.
 */

import type { AST } from '@beatbax/engine';
import { parse } from '@beatbax/engine/parser';
import {
  inspectSequenceTarget,
  rewriteSequenceItems,
  type SequenceEditItem,
  type SequenceEditResult,
  type SequenceEditTarget,
} from '@beatbax/app-core/editor/sequence-editor-writeback';
import {
  rewriteSectionRoleItems,
  type SectionRoleEditItem,
  type SectionRoleEditResult,
  type SectionRoleEditorModel,
} from '@beatbax/app-core/editor/section-form-writeback';

/** dataTransfer MIME type carrying one arrange drag payload. */
export const ARRANGE_DRAG_MIME = 'application/x-beatbax-arrange';

/**
 * Chromium (and Electron) return an empty string from `dataTransfer.getData`
 * during dragenter and dragover. The drop is refused unless those events call
 * `preventDefault`, which the grid can only do if it can still see the payload.
 * Same-document drags keep it here from dragstart until dragend.
 */
let activeArrangeDrag: ArrangeDragPayload | null = null;
let arrangeDragEndArmed = false;

/** A bank entry (pattern or sequence) dragged from the bank drawer. */
export type ArrangeDragPayload =
  | { kind: 'bank'; item: 'pat' | 'seq'; name: string }
  | {
      kind: 'block';
      channelId: number;
      seqName: string | null;
      patName: string;
      channelItemIndex: number | null;
      repeatIndex: number;
      itemIndexInSeq: number;
      startStep: number;
      endStep: number;
    };

/** Minimal structural shape shared by the React DragEvent and test doubles. */
export interface ArrangeDragEvent {
  dataTransfer: DataTransfer;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

function parseArrangePayload(raw: string): ArrangeDragPayload | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as ArrangeDragPayload;
    if (!value || (value.kind !== 'bank' && value.kind !== 'block')) return null;
    if (value.kind === 'bank' && value.item !== 'pat' && value.item !== 'seq') return null;
    return value;
  } catch {
    return null;
  }
}

function readTransfer(dataTransfer: DataTransfer, type: string): string {
  try {
    return dataTransfer.getData(type) ?? '';
  } catch {
    return '';
  }
}

function transferTypes(dataTransfer: DataTransfer): string[] {
  const types = dataTransfer.types;
  if (!types) return [];
  return Array.from(types as ArrayLike<string>);
}

function armArrangeDragEnd(): void {
  if (arrangeDragEndArmed || typeof window === 'undefined') return;
  arrangeDragEndArmed = true;
  window.addEventListener('dragend', () => {
    activeArrangeDrag = null;
    document.body.classList.remove('bb-arrange-drag-active');
  });
  // Fallback: if the drop lands outside any handler, dragend still fires on the
  // source. Also clear on drop at document level for safety.
  window.addEventListener('drop', () => {
    activeArrangeDrag = null;
    document.body.classList.remove('bb-arrange-drag-active');
  });
}

export function setArrangeDrag(event: ArrangeDragEvent, payload: ArrangeDragPayload): void {
  activeArrangeDrag = payload;
  if (typeof document !== 'undefined') {
    document.body.classList.add('bb-arrange-drag-active');
  }
  const json = JSON.stringify(payload);
  event.dataTransfer.setData(ARRANGE_DRAG_MIME, json);
  // text/plain survives Electron builds that drop custom MIME types on drop.
  event.dataTransfer.setData('text/plain', `${ARRANGE_DRAG_MIME} ${json}`);
  event.dataTransfer.effectAllowed = 'copyMove';
  armArrangeDragEnd();
}

/** Forget a drag that ended without a drop. Tests call this; the window listener covers the app. */
export function endArrangeDrag(): void {
  activeArrangeDrag = null;
  if (typeof document !== 'undefined') {
    document.body.classList.remove('bb-arrange-drag-active');
  }
}

export function readArrangeDrag(event: ArrangeDragEvent): ArrangeDragPayload | null {
  const fromMime = parseArrangePayload(readTransfer(event.dataTransfer, ARRANGE_DRAG_MIME));
  if (fromMime) return fromMime;
  const text = readTransfer(event.dataTransfer, 'text/plain');
  const marker = `${ARRANGE_DRAG_MIME} `;
  if (text.startsWith(marker)) {
    const fromText = parseArrangePayload(text.slice(marker.length));
    if (fromText) return fromText;
  } else if (text) {
    return null;
  }
  if (!activeArrangeDrag) return null;
  const types = transferTypes(event.dataTransfer);
  if (types.includes('Files')) return null;
  if (types.length > 0 && !types.includes(ARRANGE_DRAG_MIME) && !types.includes('text/plain')) return null;
  return activeArrangeDrag;
}

/** Copy modifier is Option on macOS, Ctrl on Windows/Linux (spec 117 decision 13). */
export function isCopyModifier(event: ArrangeDragEvent): boolean {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMac ? event.altKey : event.ctrlKey;
}

/** Build the `SequenceEditTarget` for a dragged block. */
export function blockSequenceTarget(payload: Extract<ArrangeDragPayload, { kind: 'block' }>): SequenceEditTarget {
  return payload.seqName
    ? { kind: 'seq', seqName: payload.seqName }
    : { kind: 'channel', channelId: payload.channelId };
}

export type { SequenceEditItem, SequenceEditResult, SequenceEditTarget } from '@beatbax/app-core/editor/sequence-editor-writeback';

function sameTarget(a: SequenceEditTarget, b: SequenceEditTarget): boolean {
  if (a.kind === 'seq' && b.kind === 'seq') return a.seqName === b.seqName;
  if (a.kind === 'channel' && b.kind === 'channel') return a.channelId === b.channelId;
  return false;
}

function cloneItem(item: SequenceEditItem): SequenceEditItem {
  return { name: item.name, modifiers: [...item.modifiers] };
}

function cloneItems(model: { items: SequenceEditItem[] }): SequenceEditItem[] {
  return model.items.map(cloneItem);
}

function clampIndex(index: number, length: number): number {
  return Math.max(0, Math.min(index, length));
}

function fail(
  source: string,
  model: { statementKey: string; sharedConsumers: number[]; readOnlyReason?: string },
  reason: string,
): SequenceEditResult {
  return {
    ok: false,
    reason,
    model: model as SequenceEditResult['model'],
    nextSource: source,
    requiresFlattenConfirm: false,
    statementKey: model.statementKey,
    sharedConsumers: model.sharedConsumers,
  };
}

/**
 * Insert `item` before the absolute gap `insertAt` (0..items.length). Unlike the
 * 113 after-index inserters, this supports the front of the list.
 */
export function insertArrangementAtGap(
  source: string,
  ast: AST,
  target: SequenceEditTarget,
  item: SequenceEditItem,
  insertAt: number,
): SequenceEditResult {
  const model = inspectSequenceTarget(source, ast, target);
  if (model.readOnly) return fail(source, model, model.readOnlyReason ?? 'Sequence target is read-only.');
  const items = cloneItems(model);
  items.splice(clampIndex(insertAt, items.length), 0, cloneItem(item));
  return rewriteSequenceItems(source, model, items);
}

/**
 * Move the item at `fromIndex` to before the absolute gap `insertAt` (a gap in
 * the pre-move list). Returns a no-op `nextSource === source` when unchanged.
 */
export function moveArrangementToGap(
  source: string,
  ast: AST,
  target: SequenceEditTarget,
  fromIndex: number,
  insertAt: number,
): SequenceEditResult {
  const model = inspectSequenceTarget(source, ast, target);
  if (model.readOnly) return fail(source, model, model.readOnlyReason ?? 'Sequence target is read-only.');
  if (fromIndex < 0 || fromIndex >= model.items.length) {
    return fail(source, model, 'Move index out of range.');
  }
  const items = cloneItems(model);
  const [moved] = items.splice(fromIndex, 1);
  const dest = fromIndex < insertAt ? insertAt - 1 : insertAt;
  items.splice(clampIndex(dest, items.length), 0, moved!);
  return rewriteSequenceItems(source, model, items);
}

/**
 * Transfer (move) or linked-copy the item at `fromIndex` from `fromTarget` to
 * `toTarget` before absolute gap `insertAt`. Handles within-lane and cross-lane
 * in one deterministic source edit.
 */
export function transferArrangementToGap(
  source: string,
  ast: AST,
  fromTarget: SequenceEditTarget,
  fromIndex: number,
  toTarget: SequenceEditTarget,
  insertAt: number,
  copy: boolean,
): SequenceEditResult {
  const fromModel = inspectSequenceTarget(source, ast, fromTarget);
  if (fromModel.readOnly) return fail(source, fromModel, fromModel.readOnlyReason ?? 'Sequence source is read-only.');
  if (fromIndex < 0 || fromIndex >= fromModel.items.length) {
    return fail(source, fromModel, 'Move index out of range.');
  }
  const moving = cloneItem(fromModel.items[fromIndex]!);

  if (sameTarget(fromTarget, toTarget)) {
    return copy
      ? insertArrangementAtGap(source, ast, toTarget, moving, insertAt)
      : moveArrangementToGap(source, ast, toTarget, fromIndex, insertAt);
  }

  if (!copy && fromModel.items.length <= 1) {
    return fail(source, fromModel, 'Cannot move the last item out of a sequence.');
  }

  let nextSource = source;
  let nextAst = ast;
  if (!copy) {
    const without = cloneItems(fromModel).filter((_, index) => index !== fromIndex);
    const removed = rewriteSequenceItems(source, fromModel, without);
    if (!removed.ok) return removed;
    nextSource = removed.nextSource;
    nextAst = parse(nextSource);
  }

  const toModel = inspectSequenceTarget(nextSource, nextAst, toTarget);
  if (toModel.readOnly) return fail(nextSource, toModel, toModel.readOnlyReason ?? 'Sequence target is read-only.');
  const items = cloneItems(toModel);
  items.splice(clampIndex(insertAt, items.length), 0, moving);
  return rewriteSequenceItems(nextSource, toModel, items);
}

function cloneRoleItems(model: SectionRoleEditorModel): SectionRoleEditItem[] {
  return model.items.map((item) => ({ name: item.name, modifiers: [...item.modifiers] }));
}

function failRoleGap(source: string, model: SectionRoleEditorModel, reason: string): SectionRoleEditResult {
  return { ok: false, reason, model, nextSource: source, statementKey: model.statementKey };
}

/**
 * Move (or linked-copy when `copy`) the item at `fromIndex` to before the
 * absolute gap `insertAt` (a gap in the pre-move list) within one section
 * role. Spec 127 FR-005; cross-role moves are refused by the caller
 * (plan open question 2). Bank-pattern inserts use
 * `insertSectionRoleItemAtGap` from section-form-writeback.
 */
export function moveSectionRoleToGap(
  source: string,
  model: SectionRoleEditorModel,
  fromIndex: number,
  insertAt: number,
  copy: boolean,
): SectionRoleEditResult {
  if (model.readOnly) return failRoleGap(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  if (fromIndex < 0 || fromIndex >= model.items.length) {
    return failRoleGap(source, model, 'Move index out of range.');
  }
  const moving = model.items[fromIndex]!;
  if (copy) {
    const items = cloneRoleItems(model);
    items.splice(clampIndex(insertAt, items.length), 0, { name: moving.name, modifiers: [...moving.modifiers] });
    return rewriteSectionRoleItems(source, model, items);
  }
  const items = cloneRoleItems(model);
  const [moved] = items.splice(fromIndex, 1);
  const dest = fromIndex < insertAt ? insertAt - 1 : insertAt;
  items.splice(clampIndex(dest, items.length), 0, moved!);
  return rewriteSectionRoleItems(source, model, items);
}
