/**
 * Spec 136: trackUndoAvailability derives canUndo/canRedo from the Monaco
 * model's content-change events (isFlush/isUndoing/isRedoing) and the
 * alternative version id, publishing to the undoAvailability store.
 */

import type * as monaco from 'monaco-editor';
import { trackUndoAvailability } from '../src/editor/undo-availability';
import { undoAvailability } from '../src/stores/editor.store';

type ChangeEvent = {
  isFlush: boolean;
  isUndoing: boolean;
  isRedoing: boolean;
};

function createMockEditor(initialAltId = 1) {
  let altId = initialAltId;
  const listeners: Array<(e: ChangeEvent) => void> = [];
  const editor = {
    getModel: () => ({ getAlternativeVersionId: () => altId }),
    onDidChangeModelContent: (listener: (e: ChangeEvent) => void) => {
      listeners.push(listener);
      return { dispose: () => {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      } };
    },
  } as unknown as monaco.editor.IStandaloneCodeEditor;

  const fire = (event: Partial<ChangeEvent> = {}) => {
    const full: ChangeEvent = { isFlush: false, isUndoing: false, isRedoing: false, ...event };
    for (const listener of [...listeners]) listener(full);
  };

  return {
    editor,
    fire,
    /** Simulate a normal edit pushing a new undo element. */
    edit() {
      altId += 1;
      fire();
    },
    /** Simulate undo: Monaco restores the previous element's alternative id. */
    undo(toAltId: number) {
      altId = toAltId;
      fire({ isUndoing: true });
    },
    /** Simulate redo: Monaco moves forward to the next element's alternative id. */
    redo(toAltId: number) {
      altId = toAltId;
      fire({ isRedoing: true });
    },
    /** Simulate document load (setValue flushes the undo stack). */
    flush() {
      altId += 1;
      fire({ isFlush: true });
    },
    listenerCount: () => listeners.length,
  };
}

describe('trackUndoAvailability (spec 136)', () => {
  beforeEach(() => {
    undoAvailability.set({ canUndo: false, canRedo: false });
  });

  it('starts with both disabled and publishes the initial state', () => {
    const mock = createMockEditor();
    const dispose = trackUndoAvailability(mock.editor);
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: false });
    dispose();
  });

  it('enables undo and disables redo on a normal edit', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // altId 2
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: false });
    dispose();
  });

  it('disables undo when the last undo element is undone (back at base)', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // altId 2 (single undo element)
    mock.undo(1); // back to base alternative id
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: true });
    dispose();
  });

  it('keeps undo enabled when undoing one of several elements', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // altId 2
    mock.edit(); // altId 3
    mock.undo(2); // still above base
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: true });
    dispose();
  });

  it('disables redo after a full redo', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // altId 2
    mock.undo(1);
    mock.redo(2); // back to max
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: false });
    dispose();
  });

  it('keeps redo enabled on a partial redo', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // 2
    mock.edit(); // 3
    mock.undo(2);
    mock.undo(1);
    mock.redo(2); // max is 3, still redoable
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: true });
    dispose();
  });

  it('a new edit after undo clears the redo stack', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit(); // 2
    mock.undo(1);
    expect(undoAvailability.get().canRedo).toBe(true);
    mock.edit(); // 3 (new branch)
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: false });
    dispose();
  });

  it('resets both on a flush (document load / setValue)', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    mock.edit();
    mock.edit();
    expect(undoAvailability.get().canUndo).toBe(true);
    mock.flush();
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: false });
    // After a flush the base moved: one edit then undo-to-base disables undo.
    mock.edit();
    mock.undo(4); // flush made base 4
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: true });
    dispose();
  });

  it('resets the shared store when a new tracker starts with empty history', () => {
    // First editor accumulates undo history and is then unmounted without
    // resetting the shared store (dispose only detaches the listener).
    const first = createMockEditor(1);
    const disposeFirst = trackUndoAvailability(first.editor);
    first.edit(); // altId 2
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: false });
    disposeFirst();
    expect(undoAvailability.get()).toEqual({ canUndo: true, canRedo: false });

    // A newly mounted editor starts tracking with an empty stack: availability
    // must be reset immediately, without waiting for a content change.
    const second = createMockEditor(1);
    const disposeSecond = trackUndoAvailability(second.editor);
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: false });
    disposeSecond();
  });

  it('stops updating after dispose', () => {
    const mock = createMockEditor(1);
    const dispose = trackUndoAvailability(mock.editor);
    expect(mock.listenerCount()).toBe(1);
    dispose();
    expect(mock.listenerCount()).toBe(0);
    mock.edit();
    expect(undoAvailability.get()).toEqual({ canUndo: false, canRedo: false });
  });
});
