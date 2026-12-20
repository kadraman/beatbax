/**
 * Undo/redo availability for the shared document stack.
 *
 * Visual and Code mode share one undo stack: Monaco's undo stack on the single
 * editor model (visual write-backs go through `applyUndoableReplace` →
 * `executeEdits`). Monaco 0.45 exposes no public `canUndo`/`canRedo`, so the
 * availability is derived from `onDidChangeModelContent`:
 *
 * - `isFlush` (document load / `setValue`) resets the stack → both false, and
 *   records the base alternative version id.
 * - a normal change pushes one undo element and clears the redo stack →
 *   canUndo = true, canRedo = false.
 * - `isUndoing` consumes one undo element → canRedo = true; canUndo is exact
 *   because Monaco restores the element's previous alternative version id on
 *   undo, so canUndo ⇔ alternativeVersionId > baseId.
 * - `isRedoing` → canUndo = true; canRedo ⇔ alternativeVersionId < maxId.
 *
 * All APIs used are public (`IModelContentChangedEvent` flags,
 * `ITextModel.getAlternativeVersionId`).
 */

import type * as monaco from 'monaco-editor';
import { undoAvailability, type UndoAvailability } from '../stores/editor.store.js';

/**
 * Track `editor`'s undo stack and publish availability to the
 * `undoAvailability` store. Returns a dispose function that detaches the
 * listener.
 */
export function trackUndoAvailability(
  editor: monaco.editor.IStandaloneCodeEditor,
): () => void {
  let baseAltId = 0;
  let maxAltId = 0;
  let state: UndoAvailability = { canUndo: false, canRedo: false };

  const publish = (next: UndoAvailability): void => {
    if (next.canUndo === state.canUndo && next.canRedo === state.canRedo) return;
    state = next;
    undoAvailability.set(next);
  };

  const snapshotBase = (): void => {
    const model = editor.getModel();
    baseAltId = model?.getAlternativeVersionId() ?? 0;
    maxAltId = baseAltId;
  };

  snapshotBase();
  // Publish unconditionally: a previous tracker may have left the shared
  // store with history available, and the local-state dedupe in `publish`
  // would otherwise keep that stale value for a freshly mounted editor.
  state = { canUndo: false, canRedo: false };
  undoAvailability.set(state);

  const listener = editor.onDidChangeModelContent((e) => {
    const model = editor.getModel();
    const altId = model?.getAlternativeVersionId() ?? 0;
    if (e.isFlush) {
      baseAltId = altId;
      maxAltId = altId;
      publish({ canUndo: false, canRedo: false });
      return;
    }
    if (e.isUndoing) {
      publish({ canUndo: altId > baseAltId, canRedo: true });
      return;
    }
    if (e.isRedoing) {
      publish({ canUndo: true, canRedo: altId < maxAltId });
      return;
    }
    maxAltId = altId;
    publish({ canUndo: true, canRedo: false });
  });

  return () => {
    listener.dispose();
  };
}
