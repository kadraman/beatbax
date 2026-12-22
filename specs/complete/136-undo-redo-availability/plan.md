# Implementation Plan: Undo/Redo availability (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-19 | **Branch**: `feat/136-undo-redo-availability`

## Summary

Visual and Code mode share one document undo stack: Monaco's undo stack on the
single editor model (visual write-backs go through `applyUndoableReplace` →
`executeEdits`, so they land in the same stack as typed edits). Availability
is therefore derived from the Monaco model and published as a nanostores
atom (`undoAvailability` in `editor.store.ts`) by a small tracker
(`trackUndoAvailability` in `packages/app-core/src/editor/undo-availability.ts`)
attached in `EditorPane.tsx`. The desktop workspace subscribes to the atom and
pushes the state into the toolbar (`tb-undo` / `tb-redo` `disabled` +
"Nothing to undo/redo" tooltip) and the in-app menu bar (Edit → Undo/Redo
`disabled` via existing `setItemEnabled`). Keyboard shortcuts (Ctrl+Z /
Ctrl+Shift+Z) keep working and no-op on an empty stack, exactly like Monaco.

## Technical context

- **Packages / surfaces**: `packages/app-core` (tracker + store atom, unit
  tests with a mock editor), `apps/desktop` (EditorPane attach, toolbar state,
  menu-bar item ids, workspace subscription, jsdom tests)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest — app-core unit tests (`packages/app-core/tests/`),
  desktop jsdom tests (`apps/desktop/tests/`); `npm test`
- **Client profile**: desktop-full (toolbar + in-app menu bar are Desktop-only)
- **Performance / constraints**: one `onDidChangeModelContent` listener; state
  updates are O(1) and only emitted when the booleans change.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — UI availability state only; `.bax` untouched
- [x] AST / ISM / scheduler / expansion impact identified — none; no parser change
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
- [x] Determinism and compatibility preserved — reads Monaco's undo stack via
  public API only (`onDidChangeModelContent` `isUndoing`/`isRedoing`/`isFlush` +
  `getAlternativeVersionId`); no deep imports of Monaco internals; undo
  granularity unchanged (one entry per batch edit remains 134's behavior)
- [x] Tests planned for new behavior — SC-001..SC-003: app-core tracker unit
  tests (mock editor: edit/undo/redo/flush transitions), desktop jsdom tests
  (toolbar `disabled` + tooltips, menu item `aria-disabled`)

**Exceptions**: none.

### Why `getAlternativeVersionId` is needed

Monaco 0.45 exposes no public `canUndo`/`canRedo`. `IModelContentChangedEvent`
gives `isUndoing`/`isRedoing` per undo/redo *operation*, but not whether the
stack is now empty. Monaco's alternative version id is restored to a previous
element's id on undo (documented: "returns the same values in the case of
undo-redo"), so `canUndo ⇔ alternativeVersionId > baseId`, where `baseId` is
the value captured on `isFlush` (document load / `setValue` resets the stack).
`canRedo ⇔ alternativeVersionId < maxId` after a redo. This is exact for
Monaco's linear undo stack and uses only public API.

## Project structure

- `packages/app-core/src/stores/editor.store.ts` — add
  `undoAvailability = atom<{ canUndo: boolean; canRedo: boolean }>`
- `packages/app-core/src/editor/undo-availability.ts` — new:
  `UndoAvailability` type + `trackUndoAvailability(editor): () => void`
- `packages/app-core/src/editor/index.ts` — export tracker + type
- `apps/desktop/src/renderer/src/components/EditorPane.tsx` — attach tracker
  after `createEditor`, dispose on unmount
- `apps/desktop/src/renderer/src/features/toolbar/DesktopToolbar.tsx` —
  `undoEnabled`/`redoEnabled` state, handle methods `setUndoEnabled` /
  `setRedoEnabled`, `disabled` + "Nothing to undo/redo" tooltip on `tb-undo` /
  `tb-redo`
- `apps/desktop/src/renderer/src/components/shell/menu-bar.ts` — `id: 'undo'` /
  `id: 'redo'` on the Edit items + `setUndoRedoEnabled(canUndo, canRedo)`
- `apps/desktop/src/renderer/src/lib/desktop-workspace.ts` — subscribe
  `undoAvailability` → toolbar handle + `menuBar.setUndoRedoEnabled(...)`;
  unsubscribe in `dispose()`
- `packages/app-core/tests/undo-availability.test.ts` — tracker unit tests
- `apps/desktop/tests/desktop-undo-redo-availability.test.tsx` — toolbar +
  menu-bar jsdom tests

## Implementation

### AST changes

None.

### Parser / grammar changes

None.

### Desktop / web UI changes

1. `trackUndoAvailability(editor)`: on each `onDidChangeModelContent` event,
   read `model.getAlternativeVersionId()` and update
   `{ canUndo, canRedo }` per the rules above (`isFlush` resets base+max and
   clears both; `isUndoing` → `canRedo=true`, `canUndo = vid > base`;
   `isRedoing` → `canUndo=true`, `canRedo = vid < max`; otherwise
   `canUndo=true`, `canRedo=false`, `max = vid`). Write to the
   `undoAvailability` atom only when the value changed. Return a dispose
   that removes the listener.
2. `EditorPane.tsx`: `const stopTracking = trackUndoAvailability(editor.editor)`
   after `createEditor`; call `stopTracking()` in the effect cleanup.
3. Toolbar: `tb-undo` gets `disabled={!undoEnabled}`,
   `title={undoEnabled ? `Undo (${shortcut})` : 'Nothing to undo'}`;
   same for `tb-redo`. Handle exposes `setUndoEnabled` / `setRedoEnabled`.
4. Menu bar: Edit → Undo/Redo items get stable ids; `setUndoRedoEnabled`
   toggles `bb-menu__item--disabled` + `aria-disabled` via `setItemEnabled`.
   (Disabled items already ignore click/keyboard activation.)
5. Workspace: after toolbar + menu bar are created, subscribe to
   `undoAvailability` and fan out to both; unsubscribe in `dispose()`.

### Export changes

None.

### Documentation updates

None required (UI affordance only; no user-doc behavior change).

### Scope note

The native macOS application menu (`apps/desktop/src/main/menu.ts`) has no
live enabled-state channel (existing `NativeMenuCheckState` covers check
items only); its Undo/Redo items keep sending `edit:undo`/`edit:redo`,
which no-op on an empty stack — same as the keyboard shortcuts (FR-004).

## Testing strategy

### Unit tests

- `packages/app-core/tests/undo-availability.test.ts` with a mock editor
  (capturing the `onDidChangeModelContent` listener, fake model with mutable
  alternative version id): initial `{false, false}`; normal change →
  `{true, false}`; undo to base → `{false, true}`; undo with more history →
  `{true, true}`; redo → `{true, false}` after full redo; `isFlush` (document
  load) resets to `{false, false}`; dispose stops updates.

### Integration tests

- `apps/desktop/tests/desktop-undo-redo-availability.test.tsx` (jsdom):
  `createDesktopToolbar` renders `tb-undo`/`tb-redo` disabled with
  "Nothing to undo/redo" titles; `setUndoEnabled(true)` enables `tb-undo`
  only; MenuBar Edit → Undo/Redo items start `aria-disabled="true"` and
  `setUndoRedoEnabled(true, false)` flips them.

### Manual / QA

- SC-001: fresh song → both disabled in toolbar and menu.
- SC-002: one visual edit → Undo enabled / Redo disabled; Ctrl+Z → Redo
  enabled, Undo disabled at base state; Ctrl+Shift+Z redoes.
- SC-003 covered by jsdom tests above.
