# Tasks: Effects bank and editor (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: 131 (bank drawer instruments/effects) consumes this
spec's drop targets and editor view — land 129 first or build the drop
machinery as a shared task. 128 (instrument page) hosts the effects section
per plan decision 1; coordinate if 128 lands first.

## Phase 0: Foundation

- [ ] T000 Author the new effects-view mockup page under
  `specs/global/mockups/` and regenerate per 122 FR-015 so
  `npm run mockups:check` is green (SC-001). Blocked on plan decision 1
  (placement) — confirm with maintainer first (T900).
- [ ] T010 [P] `packages/app-core/src/editor/effect-bank-model.ts` (new):
  effects list projection — every `effect` definition from the AST with
  name, body preview, and usage count walking pattern-step effect suffixes
  (FR-001; "used ×N" / "Unused"). Extend
  `packages/app-core/tests/` with projection tests: counts match actual
  suffix usage (SC-002), unused effects tagged, songs without effects
  yield an empty list.

**Checkpoint**: projection unit tests green; mockup check green.

## Phase 1: Effects list + editor view (US1, US2)

- [ ] T020 [US1] Effects list UI (placement per plan decision 1 — grouped
  section on the Instrument page, `apps/desktop/src/renderer/src/features/instrument-editor/`):
  rows with name, body preview, used ×N / Unused tags (FR-001, FR-004);
  token-only styles in `apps/desktop/src/renderer/src/styles.css` (122:
  zero hardcoded colours, light + dark); unused effects visually distinct
  (US3).
- [ ] T021 [US2] Effect editor: edit the definition body through the
  existing catalog helpers (`parseEffectBody` / `draftEffectBody` /
  `formatEffectBody`, `packages/app-core/src/editor/tracker-effect-catalog.ts`)
  and write via `insertNamedEffect` upsert (:205) — exactly one
  `onApplySource` call per apply (FR-002); one undo restores the prior
  line. Reuse the TrackerEffectDialog field vocabulary
  (`apps/desktop/src/renderer/src/features/tracker/DesktopTrackerDialogs.tsx:186`)
  rather than forking it.

**Checkpoint**: US1/US2 independently testable — list shows correct counts;
editing a body round-trips through parse with one undo.

## Phase 2: Drop targets (US3)

- [ ] T030 [US3] `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx`:
  new `onDragOver`/`onDrop` handlers on Pattern-page step cells and the FX
  lane (none exist today). Accept the `effect` bank drag payload (payload
  extension owned by 131, `apps/desktop/src/renderer/src/lib/arrangement-drag.ts:37`);
  refuse other payload kinds with the existing refuse-outline vocabulary
  (126 FR-002). Drop applies the `<name>` suffix through the same apply
  machinery as TrackerEffectDialog (:2128) so shared-pattern gating
  (Make unique / Edit all ×N) and `commitEdit` behave identically; append
  if absent / no-op if present per plan decision 2; one undoable edit per
  drop (FR-003).
- [ ] T031 [US3] Keyboard equivalent: the effects list supports
  click-to-apply on the selected cell (pointer-only parity per 113 FR-005
  posture) — same write path as the drop.

**Checkpoint**: US3 independently testable — drag (and click) writes the
suffix with one undo; shared patterns ask once; refused drops show a reason.

## Phase 3: Tests + conformance (SC-001..003)

- [ ] T040 [P] `apps/desktop/tests/effects-page.test.ts` (new): jsdom —
  list rows and tags, editor round-trip (one `onApplySource` per apply),
  drop writes suffix, append/no-op semantics, undo restores prior text.
- [ ] T041 [P] Extend existing effect suites; full `npm test` green
  including `mockups:check` (SC-001, SC-003); no coverage reduced
  (constitution VII).
- [ ] T042 Side-by-side vs the new effects mockup at 1024/1280/1920, both
  themes; record in `docs/qa/visual-composition-workspace.md`.

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [ ] T900 Resolve plan decisions 1–3 with the maintainer before
  implementation (placement, append-vs-replace, mockup) and record them in
  `spec.md` (open questions section).
- [ ] T901 When shipped: move folder to
  `specs/complete/129-effects-bank-and-editor/`, update `specs/STATUS.md`,
  and link spec.md/plan.md/tasks.md from the implementation PR (issue #300).
