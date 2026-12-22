# Tasks: Undo/Redo availability (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Foundation — availability source in app-core

- [x] T001 `packages/app-core/src/stores/editor.store.ts`: add `UndoAvailability` type + `undoAvailability` atom (`{ canUndo: false, canRedo: false }`).
- [x] T002 `packages/app-core/src/editor/undo-availability.ts` (new): `trackUndoAvailability(editor): () => void` — updates the atom from `onDidChangeModelContent` (`isFlush`/`isUndoing`/`isRedoing` + `getAlternativeVersionId`), emits only on change; export type + function from `packages/app-core/src/editor/index.ts`.
- [x] T003 `packages/app-core/tests/undo-availability.test.ts`: mock-editor unit tests — initial state, edit → canUndo, undo to base → canUndo=false/canRedo=true, undo with history → both true, full redo → canRedo=false, `isFlush` reset, dispose stops updates.

**Checkpoint**: availability state derived exactly from the Monaco undo stack.

## Phase 1: Desktop surfaces

- [x] T010 [P] `apps/desktop/src/renderer/src/components/EditorPane.tsx`: attach `trackUndoAvailability(editor.editor)` after `createEditor`, dispose in effect cleanup.
- [x] T011 [P] `apps/desktop/src/renderer/src/features/toolbar/DesktopToolbar.tsx`: `undoEnabled`/`redoEnabled` state (default false), `setUndoEnabled`/`setRedoEnabled` on the handle + `createDesktopToolbar` wrapper, `disabled` + "Nothing to undo/redo" tooltip on `tb-undo`/`tb-redo`.
- [x] T012 [P] `apps/desktop/src/renderer/src/components/shell/menu-bar.ts`: `id: 'undo'` / `id: 'redo'` on Edit items + public `setUndoRedoEnabled(canUndo, canRedo)` via `setItemEnabled`.
- [x] T013 `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`: subscribe `undoAvailability` → `toolbar.setUndoEnabled/setRedoEnabled` + `menuBar?.setUndoRedoEnabled(...)`; unsubscribe in `dispose()`.

**Checkpoint**: toolbar buttons and menu items mirror the stack state in both modes.

## Phase 2: Tests + verification

- [x] T020 `apps/desktop/tests/desktop-undo-redo-availability.test.tsx`: jsdom — toolbar buttons disabled initially with correct titles, enable via handle; menu-bar Edit items `aria-disabled` + `setUndoRedoEnabled` flips them; disabled item click does not fire `onUndo`.
- [x] T021 Run `npm test` (full suite incl. pretest builds).

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [x] T900 Move this folder to `specs/complete/136-undo-redo-availability/` and update `specs/STATUS.md` when shipped. — Shipped in #312 (merged 2026-12-20); closeout 2026-12-22. All implementation tasks T001–T021 done, no deferrals.
