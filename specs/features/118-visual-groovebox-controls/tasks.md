# Tasks: Visual groovebox controls (118)

**Input**: [spec.md](spec.md), [plan.md](plan.md); parent slice [117](../../complete/117-visual-composition-workspace/) (spec/plan/research/mockups, shared contracts).

Continuation of 117 — slice 3 of [#287](https://github.com/kadraman/beatbax/issues/287). Task IDs keep their 117 numbers so history stays traceable. Each phase adds its tests and ends with `npm test` passing. Already done in 117 and relied on here: T030 (step-editor height), T031 (Together window model), T032 (scope switcher), T040 (knob bar model).

## Phase A: Step cells in pages of 16 + next-pass looping (US4 remainder)

- [x] T033 Step cells in pages of 16 (desktop rows of 16)
- [x] T034 Play This pattern and Everything in the window, with loop; window loop re-resolves each pass independent of transport Live (FR-012); loop follows selection only on request
- [x] T035 Integration test: edit during loop heard on the next pass with Live off; audio never drops the loop

## Phase B: Knob bar, channel colours, overlays (US6)

- [ ] T041 `DesktopKnobBar` attached to the step editor: drag and keyboard input, detents, target labels ("this note" / "instrument ×N"), one undo per completed drag
- [ ] T042 Effect knobs via `setEffect`, with "this note only / all ×N" prompt for named effects
- [ ] T043 Instrument knobs via instrument writeback, following Instrument Editor Live / Apply (099)
- [ ] T043a Extract one shared instrument selection/draft/Live/Apply session for the Visual Instrument page, 103 modal and knob bar; dirty navigation and audition tests
- [ ] T044 Verify the single per-chip channel colour and number source (`@beatbax/ui-tokens/channel-meta`) on grid, step editor, mixer and visualizer; add conformance tests rather than another palette (FR-014)
- [ ] T045 Visualizer, Help and Copilot open as overlays or on demand in Visual Mode

## Phase C: Silence and auto-follow (US5, US1 remainder)

- [ ] T050 Silence styling for all-rest patterns on grid, banks and step editor (dim plus hatch, length shown, still selectable); sustain-only patterns unchanged; tests
- [x] T051 Auto-follow: on by default, scroll only, never during a manual scroll; setting to turn it off (FR-008)

## Phase D: Docs, amendments and ship

- [ ] T060 User docs for Visual Mode pages, bank drawer, drag and drop, edit scopes, knob bar and shortcuts
- [ ] T060a Add `docs/qa/visual-composition-workspace.md` for responsive layouts, keyboard/pointer-only use, AltGr, themes, chip counts, undo and audible next-pass looping
- [ ] T061 Amendment notes linking to 117 in specs 105 (FR-013), 113 (FR-005, block grips) and 116 (availability table)
- [ ] T062 Verify desktop against `specs/global/ui-vocabulary.md` and the shared Desktop mockups in `specs/global/mockups/` (SC-005); confirm SC-006 regression suites pass
- [ ] T063 Update [specs/STATUS.md](../../STATUS.md) and move this folder to `specs/complete/118-visual-groovebox-controls/` when shipped (117 is in `specs/complete/` since #290)
