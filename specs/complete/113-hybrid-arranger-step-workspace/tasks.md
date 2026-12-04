# Tasks: Hybrid song arranger and multi-channel step workspace

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Clone Unique, edit intercept, and linked Dup ghosting (P1)

- [x] T000 [P] [US1] Add `clonePatternSlot` to `packages/app-core/src/editor/sequence-editor-writeback.ts` (copy `pat` RHS via `suggestPatternName` / `patternNameStem`, rewrite only the targeted classic `seq` / `channel` slot, preserve modifiers, set compact flatten confirm) and export from `packages/app-core/src/editor/index.ts`
- [x] T000a [P] [US1] Unit-test `clonePatternSlot` in `packages/app-core/tests/sequence-editor-writeback.test.ts` (name allocation, single-slot rewrite, modifier preserve, compact `pat*N` flatten confirm)
- [x] T000b [US1] Add **Clone Unique** to the selected-block bar in `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx` and beside `Used ×N` in `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx`; wire handoff in `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`
- [x] T000c [US1] Intercept first tracker content edit when `usageCount > 1` and a tethered block is set: **Make unique for this block** vs **Edit all ×N** (session-remember Edit all) before Expand in `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx`
- [x] T000d [US1] Ghost non-primary same-`patName` blocks per channel lane in `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx` + `apps/desktop/src/renderer/src/styles.css` (`bb-pgrid__block--linked-ghost`); keep selected / tracker-open full opacity; clarify Dup aria as linked
- [x] T000e [US1] Desktop tests in `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts` and `apps/desktop/tests/desktop-tracker-panel.test.ts`; update `docs/features/tracker-pattern-editor.md`

**Checkpoint**: Dup stays linked; Clone Unique forks one slot; first multi-use edit offers Make unique; grid ghosts linked instances.

## Phase 0b: Foundation — remaining assembly, `section`/`form`, and slice models in `app-core`

- [x] T001 [P] [US1] Add `swapSequenceItem` and `insertSequenceItem` to `packages/app-core/src/editor/sequence-editor-writeback.ts` and export from `packages/app-core/src/editor/index.ts`
- [x] T002 [P] [US2] Implement `section` role-item and `form` section writeback helpers (`moveFormSection`, `duplicateFormSection`, `deleteFormSection`, `cloneSectionInForm`, and section role `move`/`swap`/`insert`/`delete`/`clone`) in `packages/app-core/src/editor/section-form-writeback.ts`, sharing Beginner `use` → block conversion with `packages/app-core/src/editor/tracker-new-pattern.ts`
- [x] T003 [P] [US3] Implement `projectSliceStepMatrix` in `packages/app-core/src/editor/slice-step-matrix.ts` (per-channel step provenance, ghost repeat passes, transform badges, `:rev`/`:rot` read-only guard, and channel length mismatch markers)
- [x] T004 [US1] [US2] [US3] Add unit tests in `packages/app-core/tests/sequence-editor-writeback.test.ts`, `packages/app-core/tests/section-form-writeback.test.ts`, and `packages/app-core/tests/slice-step-matrix.test.ts`

**Checkpoint**: all assembly, composition-writeback, and multi-channel slice projection helpers pass unit tests in `app-core`.

## Phase 1: User Story 1 — Pattern assembly verbs & Pattern Bank (P1)

- [x] T010 [US1] Add **Swap ▾** and **+ Insert** controls to the selected-block bar in `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx` (Clone Unique shipped in Phase 0)
- [x] T011 [US1] Add collapsible **Pattern Bank** strip (usage counts, `Unused` badge, click-to-open in tracker, insert-onto-lane button) in `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx`
- [x] T012 [US1] Wire Pattern Bank selection handoff in `apps/desktop/src/renderer/src/lib/desktop-workspace.ts` and extend Desktop component tests in `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`

**Checkpoint**: composers can place unused patterns, swap block patterns, and fork repeated blocks in one undo step.

## Phase 2: User Story 2 — Visual `section` and `form` arrangement (P1)

- [x] T020 [US2] Enable `Form` section header grips (`◀`, `▶`, `Dup`, `Del`, `Clone`) and `section`-backed channel block edits (`Swap`, `Clone Unique`, `Insert`, `Move`, `Delete`) in `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx`, keeping `cat()` and `alias` read-only with **Go to text**
- [x] T021 [US2] Add Desktop component tests for `form` reordering/cloning and `section` role edits in `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`

**Checkpoint**: structured `section`/`form` songs are visually editable on the Pattern Grid with round-trip Undo.

## Phase 3: User Story 3 — Aligned Multi-Channel Slice Step View (P2)

- [x] T030 [US3] Add **`1 Lane` / `All Channels`** mode toggle and stacked horizontal multi-channel step matrix in `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx` (channel mute/solo dots, transform badges, ghost-repeat popover, tail mismatch markers, click-row-to-edit)
- [x] T031 [US3] Pass resolved `song` context from `apps/desktop/src/renderer/src/lib/desktop-workspace.ts` into `DesktopTrackerPanel` and add unit + Playwright e2e coverage (`apps/desktop/tests/desktop-tracker-panel.test.ts`, `apps/desktop/tests/e2e/`)

**Checkpoint**: multi-channel slice step editing works end-to-end with playhead tracking and Monaco Undo.

## Polish

- [x] T900 Update user-facing documentation in `docs/features/tracker-pattern-editor.md`
- [x] T901 Move this folder to `specs/complete/113-hybrid-arranger-step-workspace/` and update `specs/STATUS.md` when shipped
