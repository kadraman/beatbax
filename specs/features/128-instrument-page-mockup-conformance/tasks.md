# Tasks: Instrument page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: builds on shipped 103/098/099 (editor workspace, preview
pitch, live edit) and 122 (tokens/app-shell). Coordinate with 131 (bank
drawer instruments — "Save to bank" stays out of scope here) and 129
(effects editing — non-goal).

## Phase 0: Page scaffold

- [ ] T001 [US1] `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`: add the page render branch over the existing state (no logic fork) — mockup 11 structure: left instrument list, identity header, schema-driven settings scroll area, docked audition strip, draft strip with Apply/Revert visible while settings scroll (FR-001). Wire `InstrumentEditorPresentation` 'page' (:421, state :587-588) from the Visual Instrument page host; Code mode keeps 'modal' (FR-006).
- [ ] T002 [US1] `apps/desktop/src/renderer/src/styles.css`: mockup-11 page vocabulary, token-only per 122 (zero hardcoded colours, light + dark): list rows, identity header, settings sections, audition strip, draft strip; settings scroll independently of the draft strip at 1024×700 (SC-001); responsive per app-shell breakpoints (1100/1440).

**Checkpoint**: page renders the mockup-11 skeleton in both themes at 1024/1280/1920; existing modal path untouched.

## Phase 1: List + identity (FR-007)

- [ ] T010 [US1][P] Instrument list rows: channel colour when bound (single per-chip colour source, 122 FR-014 / `instrument-meta.ts`), type tag, "used ×N" computed from the AST; selection drives the editor target.
- [ ] T011 [US1][P] Identity header: name/type fields above the settings; imported instruments show the read-only state (103) — "Copy into song" action per the spec gap list (decide in plan review, T900).

**Checkpoint**: list + identity match mockup 11; read-only imported instruments cannot be edited.

## Phase 2: Schema-driven settings (FR-002/003/004)

- [ ] T020 [US2] Settings render from the chip schema (`packages/engine/src/chips/gameboy/instrument-editor.ts`, `packages/engine/src/chips/nes/instrument-editor.ts` via app-core `instrument-editor-schema.ts`): duty enum, envelope widget, sweep widget, wave volume, noise width, uge_note, GM, note, subpat; NES DMC sample browser/rate/loop/level. Type switch swaps fields and keeps only applicable macros (US2.1).
- [ ] T021 [US2] Control vocabulary per FR-004 (mockup 06 pattern-bar vocabulary): labelled sliders with exact values, number fields for small integers, named choices for enums; instrument target visible; no FM-1 encoder labels or unused slots. All edits through the existing Live edit/draft path (US2.2); Sound/Sweep stay on the Instrument page.
- [ ] T022 [US2] Macro editing without dragging (FR-003): vol_env / duty_env / arp_env / pitch_env + chip-specific macros get an editable value path; step preview per macro; signed offsets show a visible zero baseline; step values + loop status available as text; preview follows draft edits.
- [ ] T023 [US2] Game Boy Wave editor (FR-003): click-to-set and drag-across-samples drawing on the same 32-sample draft, integer levels 0–15; exact entries and drawing edit the same draft. Inline vs tab per plan decision 1 (proposed inline per mockup 11).
- [ ] T024 [US2] NES DMC: sample browser/rate/loop/level per schema; source selector (bundled / Local / HTTPS / GitHub) with **Browse…** only for Local, per 103 (spec gap list).

**Checkpoint**: every schema field editable from the page; type switch, macro edits and wave drawing round-trip through the draft model.

## Phase 3: Subpatterns + audition + draft strip (FR-005/008)

- [ ] T030 [US2] Game Boy subpattern workflow per 103 US4 / FR-008: attached name or unattached state at the top of settings; Create / Attach / Detach; row editing (Empty, Offset, Vol, Timbre, Fx, Jump, Halt); add/remove row; source reveal; shared-definition notice; an attached subpattern locks software macros; only local Game Boy instruments have write controls; Game Boy Noise keeps its editable UGE base note separate from audition-only notes.
- [ ] T031 [US2] Docked audition strip per FR-005: piano with displayed computer-key bindings + octave controls (melodic voices), Trigger (samples / one-shots), Trigger + audition-only UGE strip (Game Boy Noise); MIDI enablement / device selection / feedback visible in all modes; computer keys must not intercept typing in editor fields; audition uses the current instrument or draft.
- [ ] T032 [US2] Draft strip: distinguish instrument Live edit from transport Live; Apply/Revert availability visible; one undo per apply (099); stays visible while settings scroll (SC-001).

**Checkpoint**: US2 independent test passes — type switch, envelope/sweep widgets, macros, subpat create/attach/edit/detach, presets still create candidates via the New flow, audition from the screen, Live edit + Apply/Revert behave as in the modal.

## Phase 4: Tests + conformance (SC-001..003)

- [ ] T040 [P] `apps/desktop/tests/instrument-page.test.ts` (new): page-mode jsdom — list rows (colour / type / used ×N), identity, type-switch field swap, macro value edits, wave draw + exact entry, subpat attach/detach + macro locking, draft-strip Apply/Revert, read-only imported instruments.
- [ ] T041 [P] `apps/desktop/tests/e2e/instrument-page.spec.ts` (new): e2e per SC-002 — type switch, waveform drawing + exact entry, audition from the screen (computer keys + MIDI), subpattern attach/edit/detach + macro locking, apply/revert, read-only instruments.
- [ ] T042 Existing suites green: `apps/desktop/tests/instrument-editor-keys.test.ts`, `apps/desktop/tests/instrument-session.test.ts` unchanged and passing (no coverage reduced, constitution VII).
- [ ] T043 Full `npm test` incl. `mockups:check` (SC-003); side-by-side vs mockup 11 at 1024×700 / 1280 / 1920, both themes, recorded in `docs/qa/` (SC-001).

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [ ] T900 Resolve the spec's open questions in `spec.md` with the maintainer before implementation starts (waveform inline vs tab; "Save to bank" scope vs 131) and record the mockup coverage-gap decisions (implement vs accepted gap).
- [ ] T901 When shipped: move folder to `specs/complete/128-instrument-page-mockup-conformance/`, update `specs/STATUS.md`, and link spec.md/plan.md/tasks.md from the implementation PR (issue #299).
