# Tasks: Visual groovebox controls (118)

**Input**: [spec.md](spec.md), [plan.md](plan.md); parent slice [117](../../complete/117-visual-composition-workspace/) (spec/plan/research/mockups, shared contracts).

Continuation of 117 — slice 3 of [#287](https://github.com/kadraman/beatbax/issues/287). Task IDs keep their 117 numbers so history stays traceable. Each phase adds its tests and ends with `npm test` passing. Already done in 117 and relied on here: T030 (step-editor height), T031 (Together window model), T032 (scope switcher), T040 (knob bar model).

## Phase A: Step cells in pages of 16 + next-pass looping (US4 remainder)

- [x] T033 Step cells in pages of 16 (desktop rows of 16)
- [x] T034 Play This pattern and Everything in the window, with loop; window loop re-resolves each pass independent of transport Live (FR-012); loop follows selection only on request
- [x] T035 Integration test: edit during loop heard on the next pass with Live off; audio never drops the loop

## Phase B: Knob bar, channel colours, overlays (US6)

- [x] T041 `DesktopKnobBar` attached to the step editor: drag and keyboard input, detents, target labels ("this note" / "instrument ×N"), one undo per completed drag
- [x] T042 Effect knobs via `setEffect`, with "this note only / all ×N" prompt for named effects
- [x] T043 Instrument knobs via instrument writeback, following Instrument Editor Live / Apply (099)
- [x] T043a Extract one shared instrument selection/draft/Live/Apply session for the Visual Instrument page, 103 modal and knob bar; dirty navigation and audition tests
- [x] T044 Verify the single per-chip channel colour and number source (`@beatbax/ui-tokens/channel-meta`) on grid, step editor, mixer and visualizer; add conformance tests rather than another palette (FR-014)
- [x] T045 Visualizer, Help and Copilot open as overlays or on demand in Visual Mode

## Phase C: Silence and auto-follow (US5, US1 remainder)

- [x] T050 Silence styling for all-rest patterns on grid, banks and step editor (dim plus hatch, length shown, still selectable); sustain-only patterns unchanged; tests
- [x] T051 Auto-follow: on by default, scroll only, never during a manual scroll; setting to turn it off (FR-008)

## Phase D: Docs, amendments and ship

- [x] T060 User docs for Visual Mode pages, bank drawer, drag and drop, edit scopes, knob bar and shortcuts
- [x] T060a Add `docs/qa/visual-composition-workspace.md` for responsive layouts, keyboard/pointer-only use, AltGr, themes, chip counts, undo and audible next-pass looping
- [x] T061 Amendment notes linking to 117 in specs 105 (FR-013), 113 (FR-005, block grips) and 116 (availability table)
- [x] T062 Verify desktop against `specs/global/ui-vocabulary.md` and the shared Desktop mockups in `specs/global/mockups/` (SC-005); confirm SC-006 regression suites pass
- [x] T063 Update [specs/STATUS.md](../../STATUS.md) and move this folder to `specs/complete/118-visual-groovebox-controls/` when shipped (117 is in `specs/complete/` since #290)

## Completion note (2026-12-12)

118's success criteria are met: `npm test` green per phase and at ship, desktop typecheck clean, QA checklist written (`docs/qa/visual-composition-workspace.md`), regression suites (117 SC-006) unchanged and passing. The one 117 SC-005 item that manual QA found not yet true — the step-editor canvas matching the shared mockups cell-for-cell — is tracked as [121](../../features/121-step-editor-mockup-conformance/) and deliberately not part of this slice.

## Post-ship follow-ups

Feedback from manual QA after ship (2026-12-12). All keep `.bax` text as the source of truth and stay Desktop-only.

- [x] T070 Length shrink option: the Length knob can either release the cells a shorter note gives up back to rests (default, pattern length unchanged) or delete them (later cells shift left, pattern shortens). `setStepSpanLength(..., { shrink })` in `pattern-editor-model.ts`, threaded through `applyKnobParam`; persisted as `ui.tracker.lengthShrink`; toggle beside the knobs on the NOTE page and in Settings → General → Step editor.
- [x] T071 Knob bar placement and pinning: the panel no longer scrolls as a whole — only the step cells scroll inside their own canvas (`bb-tracker-panel__steps`), so the header and knob bar always stay put — and the bar follows the two sequence-page mockups: beside the steps on wide panels, below on narrow ones. `auto` is resolved by a container query (`@container bb-tracker (min-width: 1100px)` in `styles.css`, contract `KNOB_BAR_AUTO_MIN_WIDTH` in `app-core/editor/step-editor-options.ts`); persisted as `ui.tracker.knobLayout`.
- [x] T074 Knob bar head per mockup 06/01: tabs and the "Writes to this note (step 7, G5)" target caption stack above the knobs instead of sitting beside them, and each knob shows its current value between label and target — switching pages no longer shifts the knob row.
- [x] T073 Length knob detents: `note.length` and `pat.length` now sweep 1–64 whole steps across the full 270° turn (`KNOB_LENGTH_DETENTS` in `knob-model.ts`) instead of mapping the step count straight onto the dial, and values beyond the range clamp to the top of the dial instead of hiding at 0% (`paramToKnobPercent` in `knob-writes.ts`).
- [x] T072 Step rows option: rows of 16 (default) or one row that scrolls sideways. `stepRows` in `app-core/editor/step-editor-options.ts`; persisted as `ui.tracker.stepRows`; amends the step-cell line in [specs/global/ui-vocabulary.md](../../global/ui-vocabulary.md).
