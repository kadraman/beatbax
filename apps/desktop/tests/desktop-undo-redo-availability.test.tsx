/// <reference path="./test-types.d.ts" />

/**
 * Spec 136: Undo/Redo availability — toolbar buttons (tb-undo / tb-redo) are
 * disabled with a "Nothing to undo/redo" tooltip when the shared document
 * undo/redo stack is empty, and the in-app menu bar's Edit → Undo/Redo items
 * mirror the same state. Keyboard shortcuts stay bound and no-op on an empty
 * stack (FR-004, unchanged behavior).
 */

import { act } from 'react';
import { EventBus } from '@beatbax/app-core/utils/event-bus';
import { createDesktopToolbar } from '../src/renderer/src/features/toolbar/DesktopToolbar';
import { MenuBar } from '../src/renderer/src/components/shell/menu-bar';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Desktop undo/redo availability (spec 136)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  const setupToolbar = async () => {
    const onUndo = jest.fn();
    const onRedo = jest.fn();
    let handle!: ReturnType<typeof createDesktopToolbar>;
    // The factory mounts its React root with flushSync — outside act() React
    // logs "not wrapped in act" warnings for the initial render's state updates.
    await act(async () => {
      handle = createDesktopToolbar(container, {
        eventBus: new EventBus(),
        onLoad: jest.fn(),
        onExport: jest.fn(),
        onUndo,
        onRedo,
      });
    });
    const undoBtn = () => container.querySelector<HTMLButtonElement>('#tb-undo');
    const redoBtn = () => container.querySelector<HTMLButtonElement>('#tb-redo');
    return { handle, onUndo, onRedo, undoBtn, redoBtn };
  };

  it('SC-001: fresh document → tb-undo and tb-redo disabled with "Nothing to…" tooltips', async () => {
    const { undoBtn, redoBtn } = await setupToolbar();
    expect(undoBtn()?.disabled).toBe(true);
    expect(redoBtn()?.disabled).toBe(true);
    expect(undoBtn()?.title).toBe('Nothing to undo');
    expect(redoBtn()?.title).toBe('Nothing to redo');
  });

  it('SC-002: one edit → Undo enabled / Redo disabled; after undo → Undo disabled at base, Redo enabled', async () => {
    const { handle, undoBtn, redoBtn } = await setupToolbar();

    act(() => handle.setUndoEnabled(true));
    act(() => handle.setRedoEnabled(false));
    expect(undoBtn()?.disabled).toBe(false);
    expect(redoBtn()?.disabled).toBe(true);
    expect(undoBtn()?.title).toContain('Undo (');
    expect(redoBtn()?.title).toBe('Nothing to redo');

    act(() => handle.setUndoEnabled(false));
    act(() => handle.setRedoEnabled(true));
    expect(undoBtn()?.disabled).toBe(true);
    expect(redoBtn()?.disabled).toBe(false);
    expect(undoBtn()?.title).toBe('Nothing to undo');
    expect(redoBtn()?.title).toContain('Redo (');
  });

  it('disabled buttons do not fire onUndo/onRedo', async () => {
    const { handle, onUndo, onRedo, undoBtn, redoBtn } = await setupToolbar();
    act(() => {
      undoBtn()?.click();
      redoBtn()?.click();
    });
    expect(onUndo).not.toHaveBeenCalled();
    expect(onRedo).not.toHaveBeenCalled();

    act(() => handle.setUndoEnabled(true));
    act(() => {
      undoBtn()?.click();
    });
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('menu bar Edit → Undo/Redo items mirror the disabled state', () => {
    const menuBar = new MenuBar({
      container,
      eventBus: new EventBus(),
      onUndo: jest.fn(),
      onRedo: jest.fn(),
    });

    const undoItem = () => container.querySelector<HTMLElement>('[data-item-id="undo"]');
    const redoItem = () => container.querySelector<HTMLElement>('[data-item-id="redo"]');
    expect(undoItem()).not.toBeNull();
    expect(redoItem()).not.toBeNull();

    // Default: enabled in the menu definition; the workspace drives the real state.
    menuBar.setUndoRedoEnabled(false, false);
    expect(undoItem()?.classList.contains('bb-menu__item--disabled')).toBe(true);
    expect(undoItem()?.getAttribute('aria-disabled')).toBe('true');
    expect(redoItem()?.classList.contains('bb-menu__item--disabled')).toBe(true);

    menuBar.setUndoRedoEnabled(true, false);
    expect(undoItem()?.classList.contains('bb-menu__item--disabled')).toBe(false);
    expect(undoItem()?.getAttribute('aria-disabled')).toBe('false');
    expect(redoItem()?.classList.contains('bb-menu__item--disabled')).toBe(true);

    menuBar.dispose();
  });

  it('disabled menu items do not fire their action', () => {
    const onUndo = jest.fn();
    const menuBar = new MenuBar({
      container,
      eventBus: new EventBus(),
      onUndo,
    });
    const undoItem = container.querySelector<HTMLElement>('[data-item-id="undo"]')!;
    menuBar.setUndoRedoEnabled(false, false);
    act(() => {
      undoItem.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onUndo).not.toHaveBeenCalled();
    menuBar.dispose();
  });
});
