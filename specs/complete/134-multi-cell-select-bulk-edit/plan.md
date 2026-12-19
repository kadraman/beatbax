# Implementation Plan: Multi-cell select + bulk edit in the step editor (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-16 | **Branch**: `feat/134-multi-cell-select-bulk-edit` (created when implementation starts)

## Summary

Two halves. (1) Renderer: drive the existing `VisualSelection`
(`packages/app-core/src/editor/visual-selection.ts`) from the step grid in
`DesktopTrackerPanel.tsx` — click = anchor, Shift+click = range, Ctrl/Cmd+click
= toggle, drag = range, Escape = clear — and render every selected cell with
`bb-stepcell--selected`. Plain-click behaviour (single `selectedStep`, knob
bar, keyboard entry) is preserved by treating the anchor as `selectedStep`.
(2) app-core write path: add `setSteps(source, model, edits)` to
`pattern-editor-model.ts` that folds `setStep` over the edits in ascending
step order (re-projecting the model between edits) and returns one
`PatternEditResult`; the panel routes it through the existing
`gateSharedEdit` / `commitEdit` so the batch is one undo entry and prompts
once for shared patterns. Bulk actions: Set rest, Set note, Clear — via a
context menu on the selection plus Delete/Backspace = Set rest.

## Technical context

- **Packages / surfaces**: `packages/app-core` (pattern-editor-model batch
  write, visual-selection reuse, unit tests), `apps/desktop` (tracker panel
  selection state, cell rendering, context menu, jsdom tests)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest — app-core unit tests (`packages/app-core`), desktop jsdom
  tests (`apps/desktop/tests/desktop-tracker-panel.test.ts` et al.); `npm test`
- **Client profile**: desktop-full (step editor is Desktop Visual only)
- **Performance / constraints**: batch folds ≤ pattern-length `setStep` calls
  (bounded, small); one undo entry per batch is the point, not a regression.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — batch write reuses
  `setStep` semantics verbatim; `.bax` output unchanged in shape
- [x] AST / ISM / scheduler / expansion impact identified — none; the batch
  composes the existing `setStep` source-rewrite path, no AST change
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
  (app-core editor model + desktop renderer only)
- [x] Determinism and compatibility preserved — deterministic ascending fold;
  no migration; existing single-edit undo entries unchanged
- [x] Tests planned for new behavior — SC-001..SC-004 (spec): jsdom selection
  tests, app-core batch tests incl. one-undo and shared-gate-once, regression
  run of 121 conformance tests

**Exceptions** (fill only if a principle cannot be met):

| Principle | Why needed | Simpler alternative rejected because |
|-----------|------------|-------------------------------------|
| | | |

## Project structure

- `packages/app-core/src/editor/pattern-editor-model.ts` — add `setSteps`
  batch (fold of `setStep`, ascending indices, model re-projection between
  edits, single `PatternEditResult`)
- `packages/app-core/src/editor/visual-selection.ts` — reuse as-is; add
  `indices()`-based helpers only if the panel needs them
- `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx` —
  selection state (`VisualSelection` alongside `selectedStep`),
  pointer handlers on cells (click/shift/ctrl/drag), context menu with bulk
  actions, keyboard Delete/Backspace = Set rest, Escape = clear
- `apps/desktop/src/renderer/src/styles.css` — multi-select affordances
  (`bb-stepcell--selected` already exists from 121; add drag-range and
  context-menu styles if needed, token-audit clean)
- `apps/desktop/tests/desktop-tracker-panel.test.ts` (or new
  `desktop-multi-cell-select.test.ts`) — selection + bulk-action jsdom tests
- `packages/app-core/tests/` — `setSteps` unit tests (batch = sequential
  equivalence, one result, read-only rejection, out-of-range rejection)
- `docs/features/visual-composition-workspace.md` — one paragraph on
  multi-select + bulk edit for composers

## Implementation

### AST changes

None.

### Parser / grammar changes

None.

### Desktop / web UI changes

1. `DesktopTrackerPanel.tsx`: hold `const selection = useMemo(() => new VisualSelection(), [])`;
   keep `selectedStep` as the anchor/focus. Cell pointer handlers: plain click →
   `selection.select(i)` + `setSelectedStep(i)`; Shift+click → `selection.extend(i)`;
   Ctrl/Cmd+click → `selection.toggle(i)`; pointer-down + move → range from drag
   start; Escape clears. Render: `bb-stepcell--selected` when
   `selection.has(stepIndex)` (in addition to the anchor cell's existing class).
2. Context menu on selection (right-click on a selected cell): Set rest / Set
   note… / Clear; Delete/Backspace with multi-selection = Set rest.
3. Bulk handler: build `edits = selection.indices().map(i => ({ stepIndex: i, input }))`,
   call `setSteps(source, model, edits)`, pass through `gateSharedEdit` with a
   replay closure — one prompt, one commit.
4. Knob bar (FR-007): when selection size > 1 and all selected cells share one
   token, knobs act on that token; otherwise knob bar shows disabled state.
   (Confirm exact behaviour against mockup vocabulary during implementation.)

### Export changes

None.

### Documentation updates

`docs/features/visual-composition-workspace.md`: multi-select + bulk edit
short section (selection gestures, bulk actions, one-undo-per-batch).

## Testing strategy

### Unit tests

- app-core: `setSteps` — batch equals sequential `setStep` results; single
  `nextSource`; read-only model rejects; out-of-range index rejects whole batch
  atomically (no partial write); sustain-interior edits serialize like single
  edits
- app-core: `VisualSelection` already tested (117); add cases only if new
  helpers are introduced

### Integration tests

- desktop jsdom (`desktop-multi-cell-select.test.ts`): click/shift/ctrl/drag
  selection classes; Escape; bulk rest via keyboard and context menu; one
  commit per batch (spy on `commitEdit` call count); shared-pattern gate
  fires once

### Manual / QA

- SC-004: select steps 5–8 on a real song, Delete → all `·`, one Ctrl+Z
  restores all four; verify against `songs/` demo songs in both themes
