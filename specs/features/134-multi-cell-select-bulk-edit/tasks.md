# Tasks: Multi-cell select + bulk edit in the step editor (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Foundation — batch write in app-core (blocks US2)

- [ ] T001 [US2] Add `setSteps(source, model, edits: Array<{ stepIndex: number; input: StepInput }>)` to `packages/app-core/src/editor/pattern-editor-model.ts`: validate all indices up front (atomic reject), then fold `setStep` in ascending step order re-projecting the model between edits; return a single `PatternEditResult`.
- [ ] T002 [US2] Unit tests in `packages/app-core/tests/` (pattern-editor-model tests): batch equals sequential `setStep`; one `nextSource`; read-only rejects; out-of-range rejects atomically; interior-sustain edits serialize like single edits.

**Checkpoint**: app-core batch write proven equivalent to sequential single edits.

## Phase 1: User Story 1 — multi-cell selection in the panel (P1)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx`: add `VisualSelection` state alongside `selectedStep`; wire cell pointer handlers — click = select+anchor, Shift+click = extend, Ctrl/Cmd+click = toggle, drag = range, Escape = clear.
- [ ] T011 [US1] Render `bb-stepcell--selected` on every `selection.has(stepIndex)` cell in the step row and slice matrix (keep anchor cell's existing focus/playhead affordances).
- [ ] T012 [US1] jsdom tests (`apps/desktop/tests/desktop-multi-cell-select.test.ts`): click / shift+click / ctrl+click / drag / Escape selection classes; append `+` cell never selectable; selection cleared on page turn.

**Checkpoint**: US1 acceptance scenarios green; single-cell behaviour unchanged (121 tests still pass).

## Phase 2: User Story 2 — bulk actions (P1)

- [ ] T020 [US2] Bulk handler in `DesktopTrackerPanel.tsx`: build edits from `selection.indices()`, call `setSteps`, route through existing `gateSharedEdit`/`commitEdit` (one prompt, one undo).
- [ ] T021 [US2] Context menu on the selection (Set rest / Set note… / Clear) + keyboard: Delete/Backspace = Set rest, Escape = clear selection; disabled when selection empty or read-only.
- [ ] T022 [US2] jsdom tests: bulk rest via keyboard and menu; `commitEdit` called once per batch; shared-pattern gate fires once; knob bar disabled/indeterminate on heterogeneous multi-selection (FR-007).
- [ ] T023 [US2] Styles in `apps/desktop/src/renderer/src/styles.css` for context menu + drag-range affordance (token-audit clean).

**Checkpoint**: US2 acceptance scenarios green; one Ctrl+Z reverts a whole batch.

## Polish

- [ ] T900 Update `docs/features/visual-composition-workspace.md` with multi-select + bulk edit for composers.
- [ ] T901 Move this folder to `specs/complete/NNN-slug/` and update `specs/STATUS.md` when shipped.
