# Tasks: Instrument page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: builds on shipped 103/098/099 (editor workspace, preview
pitch, live edit) and 122 (tokens/app-shell). Coordinate with 131 (bank
drawer instruments — "Save to bank" stays out of scope here; the
`instrumentUsageCounts` projection in T000 is shared with 131 T000 — build
it once) and 129 (effects editing — non-goal). Plan decisions 1–6 need
maintainer sign-off (T900) before Phase 1.

## Phase 0: Foundation

- [ ] T000 [P] `packages/app-core/src/editor/instrument-editor-writeback.ts`:
  new `instrumentUsageCounts(ast, source)` projection (FR-007) — used ×N
  per instrument from channel inst refs (`channelInstruments`,
  `packages/app-core/src/editor/song-page-model.ts:244`) + pattern INS
  markers (`instrumentMarkerCoveringStep`,
  `packages/app-core/src/editor/pattern-editor-model.ts:909`); today only
  the boolean `instIsReferenced` (`:472`) exists. **Shared with 131 T000** —
  build once, consume in both specs. Tests in
  `packages/app-core/tests/instrument-editor.test.ts`: counts match actual
  references; unbound instruments count zero; songs without instruments
  yield an empty map.
- [ ] T001 [US1] `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`:
  add the page render branch over the existing state (no logic fork) —
  mockup 11 structure: left instrument list, identity header, schema-driven
  settings scroll area, docked audition strip, commit footer with
  Apply/Revert visible while settings scroll (FR-001). Wire
  `InstrumentEditorPresentation` 'page' (`:419`, state `:587-588`) from the
  Visual Instrument page host; Code mode keeps 'modal' (FR-006). Section
  structure per plan decision 6 (proposed: page mode = scrolling form +
  collapsible sections per mockup 11; modal keeps the section-tab nav
  `:2274-2283`).
- [ ] T002 [US1] `apps/desktop/src/renderer/src/styles.css`: mockup-11 page
  vocabulary (`bb-inst-page__*`), token-only per 122 (zero hardcoded
  colours, light + dark): list rows, identity header, settings sections,
  audition strip, commit footer; settings scroll independently of the
  footer at 1024×700 (SC-001); responsive per app-shell breakpoints
  (1100/1440).

**Checkpoint**: app-core projection tests green; page renders the mockup-11
skeleton in both themes at 1024/1280/1920; existing modal path untouched.

## Phase 1: List + identity (FR-007)

- [ ] T010 [US1][P] Instrument list rows: channel colour when bound (single
  per-chip colour source, 122 FR-014 / `getChannelColor` channel-meta), type
  tag, "used ×N" from the T000 projection + Unused tag; selection drives
  the editor target through the existing `selectInstrument` path with the
  dirty guard.
- [ ] T011 [US1][P] Identity header: name/type fields above the settings;
  imported instruments show the read-only state (103) — "Copy into song"
  action preserved per the spec gap list.

**Checkpoint**: list + identity match mockup 11; read-only imported
instruments cannot be edited.

## Phase 2: Schema-driven settings (FR-002/003/004)

- [ ] T020 [US2] Settings render from the chip schema
  (`packages/engine/src/chips/gameboy/instrument-editor.ts`,
  `packages/engine/src/chips/nes/instrument-editor.ts` via app-core
  `instrument-editor-schema.ts`; defs at
  `packages/engine/src/chips/types.ts:284-392`): duty enum, envelope widget,
  sweep widget, wave volume, noise width, uge_note, GM, note, subpat; NES
  DMC sample browser/rate/loop/level (`:53-63`). Type switch swaps fields
  and keeps only applicable macros (US2.1, `whenType` guards).
- [ ] T021 [US2] Control vocabulary per FR-004 — the mockup-06
  **parameter-bar visual language** (labelled sliders with exact values,
  number fields for small integers, named choices for enums; "Writes to
  instrument `<name>` · Used ×N" target caption; no FM-1 encoder labels or
  unused slots), **not** the rotary knob bar — SOUND/SWEEP knob pages were
  deliberately removed from it (`packages/app-core/src/editor/knob-model.ts:66-70`).
  All edits through the existing Live edit/draft path (US2.2); Sound/Sweep
  stay on the Instrument page.
- [ ] T022 [US2] Macro editing without dragging (FR-003): vol_env / duty_env
  / arp_env / pitch_env + chip-specific macros get an editable value path
  (`MacroRow` `:4111-4258`); step preview per macro; signed offsets show a
  visible zero baseline; step values + loop status available as text;
  preview follows draft edits.
- [ ] T023 [US2] Game Boy Wave editor (FR-003): click-to-set and
  drag-across-samples drawing on the same 32-sample draft
  (`WaveformCanvas` `:3276-3420`), integer levels 0–15; **plus per-sample
  exact number inputs** (plan decision 5 — today entry is hex-only; mockup
  11 shows 32 value fields) bound to the same draft, so drawing and exact
  entries edit one 32-sample draft. Inline vs tab per plan decision 1
  (proposed inline per mockup 11).
- [ ] T024 [US2] NES DMC: sample browser/rate/loop/level per schema; source
  selector (Bundled / Local / HTTPS / GitHub) with **Browse…** only for
  Local, per 103 (spec gap list).

**Checkpoint**: every schema field editable from the page; type switch,
macro edits and wave drawing/exact entry round-trip through the draft model.

## Phase 3: Subpatterns + audition + commit footer (FR-005/008)

- [ ] T030 [US2] Game Boy subpattern workflow per 103 US4 / FR-008:
  attached name or unattached state at the top of settings
  (`SubpatternSection` `:3897-4007`); Create / Attach / Detach; row editing
  (`SubpatternRows` `:3485-3895`: Empty, Offset, Vol, Timbre, Fx, Jump,
  Halt); add/remove row; source reveal; shared-definition notice; an
  attached subpattern locks software macros (`:2554-2563`); only local Game
  Boy instruments have write controls (`:2601`); Game Boy Noise keeps its
  editable UGE base note separate from audition-only notes.
- [ ] T031 [US2] Docked audition strip per FR-005 (preview strip
  `:2648-2735`): piano with displayed computer-key bindings + octave
  controls (melodic voices, `MiniKeyboard` `:4493-4570`), Trigger (samples /
  one-shots), Trigger + audition-only UGE strip (Game Boy Noise,
  `UgeNoteStrip` `:4422-4453`); MIDI enablement / device selection /
  feedback visible in all modes (`MidiPreviewStrip` `:4276-4420`); computer
  keys must not intercept typing in editor fields (existing gating
  `apps/desktop/src/renderer/src/lib/instrument-editor-keys.ts:9-34`);
  audition uses the current instrument or draft (`:1458`).
- [ ] T032 [US2] Commit footer (page mode replacement for the chrome toolbar
  buttons `:1973-2013`): distinguish instrument Live edit from transport
  Live; draft-state text; Apply/Revert availability visible; one undo per
  apply (099); stays visible while settings scroll (SC-001).

**Checkpoint**: US2 independent test passes — type switch, envelope/sweep
widgets, macros, subpat create/attach/edit/detach, presets still create
candidates via the New flow, audition from the screen, Live edit +
Apply/Revert behave as in the modal.

## Phase 4: Tests + conformance (SC-001..003)

- [ ] T040 [P] `apps/desktop/tests/instrument-page.test.ts` (new): page-mode
  jsdom — list rows (colour / type / used ×N from T000), identity,
  type-switch field swap, macro value edits, wave draw + per-sample exact
  entry editing the same draft, subpat attach/detach + macro locking,
  commit-footer Apply/Revert, read-only imported instruments.
- [ ] T041 [P] `apps/desktop/tests/e2e/instrument-page.spec.ts` (new): e2e
  per SC-002 — type switch, waveform drawing + exact entry, audition from
  the screen (computer keys + MIDI), subpattern attach/edit/detach + macro
  locking, apply/revert, read-only instruments. (No page-mode e2e exists
  today; `instrument-session.test.ts` is the only test mounting the editor.)
- [ ] T042 Existing suites green:
  `apps/desktop/tests/instrument-editor-keys.test.ts`,
  `apps/desktop/tests/instrument-session.test.ts`,
  `apps/desktop/tests/desktop-knob-bar.test.ts` and all app-core
  instrument-editor suites unchanged and passing; modal-presentation
  regression pass (FR-006); no coverage reduced (constitution VII).
- [ ] T043 Full `npm test` incl. `mockups:check` (SC-003); token audit
  (`apps/desktop/scripts/audit-tokens.mjs`) for new styles; side-by-side vs
  mockup 11 at 1024×700 / 1280 / 1920, both themes, recorded in
  `docs/qa/visual-composition-workspace.md` (SC-001).

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [ ] T900 Resolve plan decisions 1–6 with the maintainer before Phase 1:
  (1) waveform inline vs tab (proposed inline); (2) "Save to bank" scope vs
  131 (proposed out of scope); (3) architecture — extend the page-mode
  branch in place vs a new page component (proposed extend in place;
  sub-components are not exported and extracting them would fork the
  4,616-line file, cf. #326); (4) `instrumentUsageCounts` sharing with 131
  T000; (5) per-sample wave exact inputs (proposed yes, same draft as
  painting); (6) section tabs vs scrolling form in page mode (proposed
  scrolling form + collapsible sections; modal keeps tabs). Record outcomes
  in `spec.md` and the mockup coverage-gap decisions (implement vs accepted
  gap).
- [ ] T901 When shipped: move folder to
  `specs/complete/128-instrument-page-mockup-conformance/`, update
  `specs/STATUS.md`, link spec.md/plan.md/tasks.md from the implementation
  PR (issue #299), and update user-facing instrument docs under `docs/` if
  composer workflows changed.
