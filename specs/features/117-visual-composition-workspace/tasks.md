# Tasks: Visual composition workspace

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md)

Research (former R001, R003, R005) is complete. Each phase adds its tests and ends with `npm test` passing.

## Phase 0: Mockups, vocabulary and language docs

- [x] T001 Produce the mockups listed in [research.md](research.md#mockups-to-produce), following its mockup constraints (selected note with FX visible, 1024 px and 1920 px layouts) — first set in [mockups/](mockups/index.html)
- [x] T001a Build/capture the current FM-1 composer in the pinned emulator and compare its native 240 × 240 primitives (grid, glyphs, step cells, selection and K1–K4 rows) with the revised static mockups; full amended-screen validation belongs to FM-1 feature 012 — Song screen of `beatbax-fm1-composer` in the Felucca panel emulator, 2026-12-08; recorded in [research.md](research.md#emulator-check-t001a-2026-12-08) and [ui-vocabulary.md](../../global/ui-vocabulary.md#verification). The current composer draws character rows, a yellow full-row cursor, and K1–K4 text rows; it does not draw step cells or the amended pages
- [x] T002 Write `specs/global/ui-vocabulary.md` (US7, FR-015): logical step cell/states, channel colours and numbering per chip, platform-specific selection and knob rendering, page names and order, FM-1 button map, 24 × 20 grid / 10 × 12 cells / 3 × 5 at 2× type and icon rules; link it from `specs/global/README.md`
- [x] T003 Document nested `seq` references and cycle handling in `specs/global/language.md` and `docs/grammar/sequences.md`, with deterministic parsed nesting and cycle-warning fixtures (FR-017)
- [x] T004 Mockup review: fix the remaining shortcuts (pages, drawer, edit scope, play pattern / window) within FR-006, record them in [spec.md](spec.md#resolved-decisions), and constrain FM-1 mockups to the real character-grid rendering profile
- [x] T005 Open an FM-1 feature issue and spec/plan/tasks for feature 012 `shared-visual-vocabulary`, linking `ui.md` and spec 005 D1 to `specs/global/ui-vocabulary.md`; firmware implementation is outside 117 — issue [#26](https://github.com/kadraman/beatbax-fm1/issues/26), spec folder `012-shared-visual-vocabulary`

## Phase 1: Shared page, command, bank and drag foundations (US1, US3)

- [x] T020 Page switcher (Song, Sequence, Pattern, Instrument, Mix) remembered per document; Instrument is a true Visual page sharing 103/099 state, Mix hosts the mixer, and Code keeps existing behaviour (FR-003)
- [x] T009 Shared source-backed block/bank selection model and Visual command registry, including contiguous multi-selection and keyboard focus; unit tests
- [x] T010 App-core bank model: patterns and sequences with recursive usage counts, Unused flags, generated `<section>_<role>` sequences (read-only), all-rest silence flag; unit tests
- [x] T010a App-core pattern/sequence definition writeback: New, Duplicate, Rename across all references, Delete with use listing and invalid-empty refusal; unit tests
- [x] T011 App-core sequence writeback: insert at index, move to index, replace, preserving authored item identity and modifiers; compact `seq` flatten confirmation (105); unit tests
- [x] T011a Compound cross-lane transfer and contiguous Group into Sequence with cycle refusal; one source transaction per gesture; unit tests
- [x] T012 `DesktopBankDrawer`: Pattern Bank and Sequence Bank, search, New / Duplicate / Rename / Delete (delete of used entry lists uses), Edit (double-click), Preview (087); the listed bank follows the page (sequences on Song, patterns on Sequence and Pattern); left drawer, push at ≥ 1280 px, overlay that closes after a drop below; replaces the 113 Pattern Bank strip
- [x] T013 Pattern Grid drag sources and targets: bank to lane, block along and between lanes, insertion marker, copy modifier (linked duplicate), refusal with reason and Go to code on read-only lanes, edge auto-scroll
- [x] T014 Block context menu (move, duplicate, delete, swap, insert, clone unique, replace with, edit, go to code) and keyboard equivalents; remove the block text-button row (FR-007)
- [x] T015 Visual-Mode-scoped shortcuts for Delete, Ctrl/Cmd+D, Ctrl/Cmd+C/V, Shift and Ctrl/Cmd selection, arrow keys (FR-006)
- [x] T016 Integration tests: drag, menu and keyboard give identical text and one undo each

## Phase 2: Song page (US2)

- [x] T021 App-core section / form writeback: create, rename, duplicate, reorder, delete sections; drop pattern or sequence into a role (block and `use` forms); refuse deleting the last section or role item; unit tests
- [x] T022 Group into sequence from a contiguous block multi-selection in one editable lane, refusing cycles and cross-lane grouping (depends on T003 and T011a) — app-core `groupSelectedBlocksIntoSequence` (seq / channel / section-role lanes) with cross-lane, non-contiguous, read-only, name-collision and seq-cycle refusals; one compound source edit; unit tests in `packages/app-core/tests/group-selection.test.ts`
- [x] T023 Song page UI: section buttons with add new, role lanes accepting drops, form editing, timeline view — plus per-role-lane clip multi-selection (Shift range / Ctrl-Cmd toggle / arrows) with a context menu (right-click, Shift+F10) whose Group into sequence runs T022's `groupSelectedBlocksIntoSequence` (refusals surface as the page notice), and right-click → Rename… on section buttons via `renameSection`
- [x] T024 Classic songs: explanation and valid rest-backed "create first section" role/form scaffold with collision-free names; existing channel bindings unchanged and no silent conversion — verified in `packages/app-core/tests/visual-song-page.test.ts` (parses, rest-backed roles, byte-identical channel lines, no `channel auto`, collision-free `intro`/`intro_rest` naming, NES 5 roles, CRLF preserved, refused when a form already exists)
- [x] T025 Integration test: US2 independent test end to end with undo — `visual-song-page.test.ts`: group two patterns into `chorus_lead`, create section `chorus`, drop `chorus_lead` into its mel role, add `chorus` to the form twice; each gesture asserted a single contiguous edit (`minimalTextEdit`) that re-parses, and undo walks back to the original source. Also covers the new real `deleteSection` (definition + all form references in one edit, refused when it is a form's last section, Beginner `use` form) exposed as Delete in the section-button context menu

## Phase 3: Step editor scopes and looping (US4)

- [ ] T030 Height-resizable step editor with min / max, remembered per editing mode (FR-010)
- [x] T031 App-core Together window model: 113 window, repeat passes, continues and loop-restart markers, 64-step capped Cycle window with fallback warning, editable mask; unit tests
- [ ] T032 Scope switcher Alone / Alone with ghosts / Together; `:rev` / `:rot` read-only, `:oct` with pitch-offset notice
- [ ] T033 Step cells in pages of 16 (desktop rows of 16)
- [ ] T034 Play This pattern and Everything in the window, with loop; window loop re-resolves each pass independent of transport Live (FR-012); loop follows selection only on request
- [ ] T035 Integration test: edit during loop heard on the next pass with Live off; audio never drops the loop

## Phase 4: Knob bar and channel colours (US6)

- [x] T040 App-core knob bar model: selection to pages (NOTE, VIB, ARP, BEND, SOUND, SWEEP, PATTERN) per the US6 table, labels and ranges from the chip editor schema, no note volume; unit tests per chip
- [ ] T041 `DesktopKnobBar` attached to the step editor: drag and keyboard input, detents, target labels ("this note" / "instrument ×N"), one undo per completed drag
- [ ] T042 Effect knobs via `setEffect`, with "this note only / all ×N" prompt for named effects
- [ ] T043 Instrument knobs via instrument writeback, following Instrument Editor Live / Apply (099)
- [ ] T043a Extract one shared instrument selection/draft/Live/Apply session for the Visual Instrument page, 103 modal and knob bar; dirty navigation and audition tests
- [ ] T044 Verify the single per-chip channel colour and number source (`@beatbax/ui-tokens/channel-meta`) on grid, step editor, mixer and visualizer; add conformance tests rather than another palette (FR-014)
- [ ] T045 Visualizer, Help and Copilot open as overlays or on demand in Visual Mode

## Phase 5: Silence and auto-follow (US5, US1)

- [ ] T050 Silence styling for all-rest patterns on grid, banks and step editor (dim plus hatch, length shown, still selectable); sustain-only patterns unchanged; tests
- [ ] T051 Auto-follow: on by default, scroll only, never during a manual scroll; setting to turn it off (FR-008)

## Phase 6: Docs, amendments and ship

- [ ] T060 User docs for Visual Mode pages, bank drawer, drag and drop, edit scopes, knob bar and shortcuts
- [ ] T060a Add `docs/qa/visual-composition-workspace.md` for responsive layouts, keyboard/pointer-only use, AltGr, themes, chip counts, undo and audible next-pass looping
- [ ] T061 Amendment notes linking to 117 in specs 105 (FR-013), 113 (FR-005, block grips) and 116 (availability table)
- [ ] T062 Verify desktop against `specs/global/ui-vocabulary.md` and FM-1 mockups (SC-005); confirm SC-006 regression suites pass
- [ ] T063 Update [specs/STATUS.md](../../STATUS.md) and move to `specs/complete/117-visual-composition-workspace/` when shipped
