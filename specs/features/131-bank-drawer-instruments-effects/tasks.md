# Tasks: Bank drawer for instruments and effects (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: depends on 129 (effect drop machinery + effect editor)
and 128 (instrument page editor for double-click). Land 129 first or build
the drop targets as a shared task. **Scope conflict with shipped 133**
(Song-page drawer + drop targets removed by 133 decisions 4/7) must be
resolved by the maintainer before Phase 2 — see plan.md and T900.

**Status note (2027-01-01)**: the **instrument scope is pulled forward**
(spec.md decision log 2027-01-01) and is being implemented on the
`feat/128-instrument-page-mockup-conformance` branch together with the
128 Visual Mode redesign. **Landed 2027-01-01**: bank-model `instruments`
group (T000 instrument half — reuses 128 T000's `instrumentUsageCounts`,
extended to count bare hit tokens naming a known instrument); drawer
Instruments group on the Instrument + Pattern pages (T010 instrument
half — `bankGroupsForPage` replaces `bankFocusForPage`); click-to-edit
via the existing `instrument-editor:open` event; + New in the drawer
header; per-item rename (reference-updating) / duplicate / delete with
referenced-confirm (Phase 3 instrument half). 7 new jsdom tests in
`apps/desktop/tests/desktop-sequence-page-chrome.test.ts`.
**Still open**: the Phase 2 instrument drag source → Pattern step cell
INS drop target (the step editor has no drop-target infrastructure
today; only the pattern grid consumes arrange drags) and all effects
scope. Task checkboxes below are updated as that work lands.

## Phase 0: Foundation

- [ ] T000 [P] `packages/app-core/src/editor/bank-model.ts`: extend
  `buildBankModel` (:186) with instruments and effects groups (FR-001/002) —
  instrument items: name, type tag, channel colour when bound, used ×N
  (channel inst refs via the `channelInstruments` projection +
  pattern INS markers via `instrumentMarkerCoveringStep`,
  `packages/app-core/src/editor/pattern-editor-model.ts:909`); effect
  items: name + used ×N / Unused via the shared suffix walk (consume 129's
  `effect-bank-model.ts` projection — build it once, use in both specs).
  Extend `packages/app-core/tests/bank-model.test.ts`: counts match actual
  references; unbound instruments show no channel colour; songs without
  instruments/effects yield empty groups.
- [ ] T001 [P] `apps/desktop/src/renderer/src/lib/arrangement-drag.ts`:
  extend `ArrangeDragPayload` (:37) with bank items `'inst' | 'effect'`
  (payload parse/serialize round-trip tests included).

**Checkpoint**: app-core projection + payload tests green.

## Phase 1: Drawer groups + item anatomy (US1)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`:
  per-page groups per plan decision 2 (proposed: one drawer, collapsible
  groups) — Pattern page shows Instruments + Effects groups alongside
  patterns; Sequence page keeps patterns/sequences; Song page stays
  `'none'` per 133 (pending T900 scope decision). Item anatomy (FR-002):
  instrument rows show name, type tag, channel colour when bound, used ×N;
  effect rows show name + used ×N / Unused tag, visually distinct when
  unused. Token-only styles in
  `apps/desktop/src/renderer/src/styles.css` (122; light + dark); preserve
  the <1280px overlay behavior (126 T012).

**Checkpoint**: US1 independently testable — drawer shows both new groups
with correct counts and tags on the Pattern page.

## Phase 2: Drag sources + drop targets (US2)

- [ ] T020 [US2] Drawer items become drag sources (FR-003): instrument and
  effect rows call `setArrangeDrag` with the new payload kinds (T001);
  existing pat/seq sources unchanged.
- [ ] T021 [US2] Drop targets on Pattern-page step cells
  (`apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx`,
  shared with 129): instrument drop writes the cell's instrument (INS)
  through the existing instrument-dialog write path
  (`apps/desktop/src/renderer/src/features/tracker/DesktopTrackerDialogs.tsx:450-475`)
  — no fork; effect drop applies the `<name>` suffix through 129's apply
  machinery; one undoable edit per drop; refused payloads show the
  refuse-outline + reason vocabulary (126 FR-002); shared-pattern gating
  (Make unique / Edit all ×N) behaves as in dialog applies.
- [ ] T022 [US2] Sequence-lane drops for pat/seq keep working unchanged
  (regression pass); Song-role drops are out of scope per the proposed 133
  amendment (T900) — if the maintainer keeps them, add a dedicated task
  here re-opening 133 decisions 4/7 first.

**Checkpoint**: US2 independently testable — dragging `lead` onto a cell
sets INS; dragging `vib` adds the suffix; each is one undo.

## Phase 3: Editors + definition write-back (FR-004/005)

- [ ] T030 [US1] Double-click / Enter on drawer items (FR-004): instrument
  opens the Instrument page editor (128), effect opens the effect editor
  (129), patterns keep `onOpenPattern` (:373); keyboard Enter equivalent.
- [ ] T031 `packages/app-core/src/editor/bank-definition-writeback.ts`:
  extend `renameDefinition` (:356) / `duplicateDefinition` (:384) /
  `deleteDefinition` (:421) to instruments and effects (FR-005). Rename
  MUST update references atomically (channel `inst` bindings, INS markers,
  effect suffixes) mirroring `renameSection`'s technique
  (`packages/app-core/src/editor/section-form-writeback.ts:913`); first
  verify whether instrument-rename reference updating already exists in
  `packages/app-core/src/editor/instrument-editor-writeback.ts` and reuse
  it. Delete refuses with a reason when references remain. Tests in
  `packages/app-core/tests/` covering reference updates and refusals.

**Checkpoint**: double-click opens the right editor; rename/duplicate/
delete round-trip with references intact and one undo each.

## Phase 4: Tests + conformance (SC-001/002)

- [ ] T040 [P] `apps/desktop/tests/bank-drawer-instruments-effects.test.ts`
  (new): jsdom — group rendering per page, item anatomy and tags, drag
  payload emission, double-click routing, unused visual distinction.
- [ ] T041 [P] Existing bank-drawer suites extended and green; full
  `npm test` including `mockups:check` (SC-002); no coverage reduced
  (constitution VII).
- [ ] T042 Side-by-side vs `specs/global/mockups/02-song-page.html` bank
  item vocabulary (and any drawer mockup changes) at 1024/1280/1920, both
  themes; record in `docs/qa/visual-composition-workspace.md`.

**Checkpoint**: SC-001/002 green.

## Polish

- [ ] T900 Resolve with the maintainer before Phase 2: (a) the 133 scope
  conflict — amend 131 to Sequence lanes + Pattern cells only (proposed),
  or re-open 133 decisions 4/7; (b) groups vs tabs (plan decision 2);
  (c) ordering vs 128/129. Record outcomes in `spec.md` (amend FR-003 and
  the Problem statement if the amendment is accepted).
- [ ] T901 When shipped: move folder to
  `specs/complete/131-bank-drawer-instruments-effects/`, update
  `specs/STATUS.md`, and link spec.md/plan.md/tasks.md from the
  implementation PR (issue #302).
