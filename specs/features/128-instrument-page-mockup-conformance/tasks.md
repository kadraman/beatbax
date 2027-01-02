# Tasks: Instrument page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: builds on shipped 103/098/099 (editor workspace, preview
pitch, live edit) and 122 (tokens/app-shell). Coordinate with 131 (bank
drawer instruments — "Save to bank" stays out of scope here; the
`instrumentUsageCounts` projection in T000 is shared with 131 T000 — build
it once) and 129 (effects editing — non-goal). All plan decisions resolved
by the maintainer 2026-12-31 (see plan.md); implementation may proceed.

## Phase 0: Foundation

- [x] T000 [P] `packages/app-core/src/editor/instrument-editor-writeback.ts`:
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
  (Done 2027-01-01 — counts AST `channels[].inst` with the same source-regex
  fallback as `channelInstruments`, plus `patternEvents` inline/temp INS
  markers; parses the source when the passed AST is a resolved SongModel
  without `patternEvents` — the editor prefers `resolvedAst`. Exported from
  the editor barrel. 5 new tests incl. the resolved-AST fallback; the test
  file unmocks `@beatbax/engine/parser` (bank-model.test.ts pattern), all
  31 file tests + full app-core suite (1090) green.)
- [x] T001 [US1] `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`:
  add the page render branch over the existing state (no logic fork) —
  mockup 11 structure: left instrument list, identity header, schema-driven
  settings scroll area, docked audition strip, commit footer with
  Apply/Revert visible while settings scroll (FR-001). Wire
  `InstrumentEditorPresentation` 'page' (`:419`, state `:587-588`) from the
  Visual Instrument page host; Code mode keeps 'modal' (FR-006). Section
  structure per resolved decision 6: page mode keeps the existing
  section-tab nav (`:2274-2283`); modal unchanged.
  (Done 2027-01-01 — page mode adds a `bb-inst-page` grid on the existing
  `.bb-inst-editor` root (grid-areas picker/head/chrome/layout/preview/
  commit) so the chrome, section-tab nav, sections and audition strip
  render unchanged in both modes — no JSX fork. New page-only elements:
  picker aside, identity head, commit footer. The toolbar Live/Apply/Revert
  trio is hidden in page mode (moved to the footer, T032); management
  buttons stay. Modal path untouched.)
- [x] T002 [US1] `apps/desktop/src/renderer/src/styles.css`: mockup-11 page
  vocabulary (`bb-inst-page__*`), token-only per 122 (zero hardcoded
  colours, light + dark): list rows, identity header, settings sections,
  audition strip, commit footer; settings scroll independently of the
  footer at 1024×700 (SC-001); responsive per app-shell breakpoints
  (1100/1440).
  (Done 2027-01-01 — `bb-inst-page` grid + `bb-inst-page__*` rules appended
  to styles.css, all `var(--bb-color-*)`/`var(--bb-space-*)`/
  `var(--bb-radius-*)`/`var(--bb-font-*)` tokens; channel colour arrives as
  inline `--ch` from `getChannelColor`. `audit-tokens.mjs` clean. Settings
  scroll independently of the footer via the `minmax(0,1fr)` layout row +
  the pane's existing `overflow:auto`; 1100px media query narrows the
  picker column. Light/dark parity comes from the shared token layer;
  visual side-by-side still owed per T043.)

**Checkpoint**: app-core projection tests green; page renders the mockup-11
skeleton in both themes at 1024/1280/1920; existing modal path untouched.

## Phase 1: List + identity (FR-007)

- [x] T010 [US1][P] ~~Instrument list rows~~ **AMENDED 2027-01-01 — closed
  as amended, not implemented as written**: the maintainer rejected the
  in-editor picker panel on Visual Mode review (spec.md decision log
  2027-01-01). Instrument selection/management moved to the Banks drawer
  instrument bank (spec 131, pulled forward — landed, see T053). The
  list-row anatomy (channel colour via `--ch` / `getChannelColor`, type
  tag, used ×N from T000) is re-implemented as drawer items under 131.
  The picker aside added on 2027-01-01 is removed from page mode (T051).
- [x] T011 [US1][P] Identity header: name/type fields above the settings;
  imported instruments show the read-only state (103) — "Copy into song"
  action preserved per the spec gap list.
  **AMENDED 2027-01-01, closed as amended** (spec.md decision log): in
  Visual Mode the identity row (Instrument select + Name + Type) is hidden
  with the rest of the chrome; Name/Type moved into the Properties section
  identity group (T050, done) and renaming moved to the Banks drawer.
  Round 2 (2027-01-01) additionally dropped the page head entirely — no
  titles in Visual Mode; the Properties identity group carries Name/Type
  and the drawer carries usage counts. Imported read-only state + "Copy
  into song" verified in page mode (instrument-page.test.ts). Code mode
  keeps the identity row unchanged (FR-006).

**Checkpoint** (amended 2027-01-01): no in-editor list or identity header
in Visual Mode — selection/management live in the Banks drawer, Name/Type
in the Properties identity group; read-only imported instruments cannot be
edited (covered by instrument-page.test.ts).

## Phase 2: Schema-driven settings (FR-002/003/004)

**Status note (2027-01-01)**: the schema-driven sections (T020), macro
editing (T022), NES DMC fields (T024), the subpattern workflow (T030) and
the audition strip (T031) already render and function in page mode — page
presentation re-hosts the same section components over the same state
(verified during T001). What remains open in Phases 2–3 is the FR-004
parameter-bar *visual vocabulary* restyle (T021) and page-mode test
coverage for macros/subpatterns (T040 remainder, T041).

- [x] T020 [US2] Settings render from the chip schema
  (`packages/engine/src/chips/gameboy/instrument-editor.ts`,
  `packages/engine/src/chips/nes/instrument-editor.ts` via app-core
  `instrument-editor-schema.ts`; defs at
  `packages/engine/src/chips/types.ts:284-392`): duty enum, envelope widget,
  sweep widget, wave volume, noise width, uge_note, GM, note, subpat; NES
  DMC sample browser/rate/loop/level (`:53-63`). Type switch swaps fields
  and keeps only applicable macros (US2.1, `whenType` guards).
  (Done 2027-01-01 — page presentation re-hosts the same schema-driven
  section components over the same state; verified during T001 and by the
  type-switch field-swap case in instrument-page.test.ts.)
- [x] T021 [US2] Control vocabulary per FR-004 — the mockup-06
  **parameter-bar visual language** (labelled sliders with exact values,
  number fields for small integers, named choices for enums; "Writes to
  instrument `<name>` · Used ×N" target caption; no FM-1 encoder labels or
  unused slots), **not** the rotary knob bar — SOUND/SWEEP knob pages were
  deliberately removed from it (`packages/app-core/src/editor/knob-model.ts:66-70`).
  All edits through the existing Live edit/draft path (US2.2); Sound/Sweep
  stay on the Instrument page.
  (Done 2027-01-01, page mode only per FR-006 — `fieldShell`/`useRangeSlider`/
  `rangeSliderControl` in DesktopInstrumentEditor.tsx: label-above-control
  `.bb-inst-page__parameter` blocks in a flex-wrap row, enums render as
  named-choice selects (radio rows stay modal-only), integer ranges with
  span ≥ 15 get a slider paired with an exact number field (mockup 06:
  volume 0–15 slides, 0–7 periods stay number fields — threshold recorded
  as a decision), small integers keep number fields. The mockup-06 target
  caption ("Writes to instrument `<name>` · Used ×N") was implemented then
  REJECTED by the maintainer on review ("I didn't ask for that") and
  removed; a flex-direction oversight in the first pass (column wrap
  instead of row) that broke field spacing was fixed the same round.
  Vocabulary kept per maintainer decision, pending visual review.
  EnvelopeEditor/SweepEditor composite internals keep their existing
  labelled CtrlPair controls (already exact-value) — restyling those
  awaits maintainer visual review. Covered by the T021 jsdom case + FR-006
  modal regression assertions.)
- [x] T022 [US2] Macro editing without dragging (FR-003): vol_env / duty_env
  / arp_env / pitch_env + chip-specific macros get an editable value path
  (`MacroRow` `:4111-4258`); step preview per macro; signed offsets show a
  visible zero baseline; step values + loop status available as text;
  preview follows draft edits.
  (Done 2027-01-01 — the same `MacroRow` components render and function in
  page mode over the shared draft; verified during T001. Page-mode test
  cases for macro value edits remain open under T040.)
- [x] T023 [US2] Game Boy Wave editor (FR-003): click-to-set and
  drag-across-samples drawing on the same 32-sample draft
  (`WaveformCanvas` `:3276-3420`), integer levels 0–15; **plus per-sample
  exact number inputs** (resolved decision 5 — today entry is hex-only; mockup
  11 shows 32 value fields) bound to the same draft, so drawing and exact
  entries edit one 32-sample draft. Inline per resolved decision 1
  (mockup 11 vocabulary).
  (Done 2027-01-01 — `WaveSampleInput` per-sample number inputs (min/max
  from the wave def, integer clamp) under the canvas, committing through
  the same `onChange(samples)` draft path as painting and hex; local
  text state resyncs from the draft when not focused. Covered by the new
  jsdom suite: 32 inputs, exact entry edits `draft.wave`.)
  **Superseded 2027-01-01 (maintainer review round 3)**: the per-sample
  number grid is dropped — the bars already represent the values; exact
  entry stays via canvas painting, presets and the hex field. See spec
  decision log 2027-01-01 round 3.
- [x] T024 [US2] NES DMC: sample browser/rate/loop/level per schema; source
  selector (Bundled / Local / HTTPS / GitHub) with **Browse…** only for
  Local, per 103 (spec gap list).
  (Done 2027-01-01 — the schema-driven NES DMC section renders and
  functions in page mode over the shared draft; verified during T001.)

**Checkpoint**: every schema field editable from the page; type switch,
macro edits and wave drawing/exact entry round-trip through the draft model.

## Phase 3: Subpatterns + audition + commit footer (FR-005/008)

- [x] T030 [US2] Game Boy subpattern workflow per 103 US4 / FR-008:
  attached name or unattached state at the top of settings
  (`SubpatternSection` `:3897-4007`); Create / Attach / Detach; row editing
  (`SubpatternRows` `:3485-3895`: Empty, Offset, Vol, Timbre, Fx, Jump,
  Halt); add/remove row; source reveal; shared-definition notice; an
  attached subpattern locks software macros (`:2554-2563`); only local Game
  Boy instruments have write controls (`:2601`); Game Boy Noise keeps its
  editable UGE base note separate from audition-only notes.
  (Done 2027-01-01 — the same subpattern components render and function in
  page mode; verified during T001. Page-mode test cases for
  attach/detach + macro locking remain open under T040.)
- [x] T031 [US2] Docked audition strip per FR-005 (preview strip
  `:2648-2735`): piano with displayed computer-key bindings + octave
  controls (melodic voices, `MiniKeyboard` `:4493-4570`), Trigger (samples /
  one-shots), Trigger + audition-only UGE strip (Game Boy Noise,
  `UgeNoteStrip` `:4422-4453`); MIDI enablement / device selection /
  feedback visible in all modes (`MidiPreviewStrip` `:4276-4420`); computer
  keys must not intercept typing in editor fields (existing gating
  `apps/desktop/src/renderer/src/lib/instrument-editor-keys.ts:9-34`);
  audition uses the current instrument or draft (`:1458`).
  (Done 2027-01-01 — the audition strip renders docked in page mode over
  the same preview state; verified during T001 and visible in maintainer
  review screenshots. E2E audition coverage remains open under T041.)
- [x] T032 [US2] Commit footer (page mode replacement for the chrome toolbar
  buttons `:1973-2013`): distinguish instrument Live edit from transport
  Live; draft-state text; Apply/Revert availability visible; one undo per
  apply (099); stays visible while settings scroll (SC-001).
  (Done 2027-01-01 — `bb-inst-page__commit` footer: "Apply instrument
  changes as you edit (Live edit)" checkbox bound to the shared
  `instrumentSessionLive` atom (same `setLiveEdit` path as the toolbar),
  draft-state `role="status"` text, Revert/Apply with the toolbar's exact
  disabled logic (`applyDraft`/`revertDraft`/`applyCreateCandidate`); the
  toolbar trio is hidden in page mode only. Docked via the grid commit row
  while the layout row scrolls. Covered by the new jsdom suite.)

**Checkpoint**: US2 independent test passes — type switch, envelope/sweep
widgets, macros, subpat create/attach/edit/detach, presets still create
candidates via the New flow, audition from the screen, Live edit +
Apply/Revert behave as in the modal.

## Phase 4: Tests + conformance (SC-001..003)

- [x] T040 [P] `apps/desktop/tests/instrument-page.test.ts` (new): page-mode
  jsdom — type-switch field swap, macro value edits, wave editing on the
  shared draft, subpat attach/detach + macro locking, commit-footer
  Apply/Revert, read-only imported instruments.
  (Done 2027-01-01 — suite now has 13 passing tests: no titles in Visual
  Mode, chrome hidden in page mode, Properties identity group + type
  switch, FR-004 target caption + parameter vocabulary (T021),
  commit-footer Live/draft-state/Apply/Revert, imported read-only + Copy
  into song, wave editing via the hex field, modal-presentation regression
  (FR-006, incl. radio choices kept), the `instrument-editor:open` event
  path, a full-chain drawer-click test mounting editor + drawer + tracker
  panel (pins the knob-bar session-follow revert fix), macro value edits
  via the Len field, and subpat attach → macro lock → detach.)
- [ ] T041 [P] `apps/desktop/tests/e2e/instrument-page.spec.ts` (new): e2e
  per SC-002 — type switch, waveform drawing + exact entry, audition from
  the screen (computer keys + MIDI), subpattern attach/edit/detach + macro
  locking, apply/revert, read-only instruments. (Spec WRITTEN 2027-01-01;
  maintainer runs 2027-01-01: (1) 54 passed / 1 failed — wave-canvas
  visibility assumed type switch reveals the waveform controls, but
  sections are tab panels (non-active = display:none) and switching type
  keeps the active tab; (2) 54 passed / 1 failed — draft-state assertion
  assumed Live edit off, but it defaults ON (persistedBool default true)
  and disables Apply/Revert. Fixed forward in the spec: click the Waveform
  tab before touching wave controls, switch type from the Properties tab
  (the Type select lives in that panel), explicitly uncheck Live edit at
  the start; remaining selectors audited against the components. RE-RUN
  PENDING. Electron launches remain blocked from the agent shell.
  `tests/e2e/bank-drawer-instruments.spec.ts` (drawer click-to-select)
  passed in both runs. Read-only imported instruments stay covered by the
  jsdom suite; the e2e avoids import fixtures deliberately.
  Maintainer run (3) 2027-01-01 (with all fixes + changeType): 54 passed /
  1 failed at `#bb-macro-len-vol_env` after subpat attach — the macro-lock
  paragraph rendered but the Volume macro section was absent, i.e. the
  draft no longer carried `vol_env` at that point (or the selection had
  moved to another instrument; the DOM snapshot is consistent with both).
  Not reproducible from the agent shell: jsdom repros of the exact flow —
  editor alone, and editor + tracker/knob-bar + bank drawer on one bus
  with workspace-like parse wiring (double reload per parse, like
  desktop-workspace.ts) and the post-Apply parse deferred across a sweep
  of timings (80–1200ms) — all keep `vol_env` through attach. Static audit
  of writeback (serializeInstrument writes all draft keys), reload paths
  (loadInst/adoptDraftFromAst/syncSelectionFromAst), changeType seeding,
  and the attach handler found no field-dropping path. The e2e spec now
  carries stage diagnostics (selected name, draft state, raw inst lines
  from the Monaco buffer, Volume-section presence asserted after every
  phase; appended to the failure message) so the next maintainer run
  pinpoints the loss. RE-RUN PENDING.
  Maintainer run (4) 2027-01-01 (instrumented spec, single file, no app
  changes since run 3): PASSED — all stage assertions green. With identical
  app code failing in run 3 and passing in run 4, the loss is a timing
  race, not a deterministic bug. Ruled out since: cross-spec interference
  (fresh userData per launch, workers: 1, sequential), auto-play feedback
  (needs a `play auto` directive the e2e song lacks; arming only happens
  on boot/load), and playback SongModel reloads (resolveSong passes
  `insts` through by reference, so the reload is faithful). Next step:
  maintainer runs the instrumented spec with `--repeat-each=5` to catch
  the flake with the stage diagnostics attached.
  Maintainer runs (5) and (6) 2027-01-01: `--repeat-each=5` single-file —
  5/5 passed; full suite (`npm run test:e2e`) — all 55 passed. Running
  total: 1 failure in 8 executions of this spec (run 3 only), all under
  identical app code. Conclusion: rare load-dependent timing flake around
  the post-Apply debounced re-parse (600ms + 180ms); every candidate path
  (writeback, AST reload, changeType seeding, attach handler, playback
  SongModel reload, auto-play feedback, cross-spec interference) verified
  faithful statically and in jsdom full-chain repros, so the loss was
  never reproduced with diagnostics attached. Open hardening decision
  (put to maintainer 2027-01-01): add a post-Apply parse-quiescence wait
  to the e2e (deterministic; masks the timing lottery but keeps every
  stage assertion + diagnostics, so real regressions still fail) vs
  leaving the race visible and accepting an occasional flake.
  DECISION 2027-01-01 (maintainer): add the quiescence wait. Implemented
  in the spec — after Apply, `page.waitForTimeout(1200)` lets the
  debounced re-parse (600ms + 180ms) land while the test is paused, with
  a snap + Volume-section assertion immediately after (stage "D2 after
  re-parse") so the post-reload state is still verified. All other stage
  assertions and the failure diagnostics are unchanged. Maintainer run
  2027-01-01: hardened spec PASSED (final confirmation run); full suite
  55/55 green. T041 e2e complete — read-only imported instruments remain
  jsdom-covered by design.
  APP FINDING from run (2), RESOLVED 2027-01-01 (maintainer decision:
  seed default wave): with Live edit ON (the default), switching type to
  wave left the draft invalid (validateGBInstrument requires a wave
  parameter) and the footer showed "Saving live" indefinitely. Fixed via
  `changeType` in DesktopInstrumentEditor.tsx — type switches seed the new
  type's blankContent fields the draft lacks (existing values win; both
  Type selects, page + modal). Three jsdom cases cover the seed, the
  existing-values-win rule, and the live-commit regression.)
- [x] T042 Existing suites green:
  `apps/desktop/tests/instrument-editor-keys.test.ts`,
  `apps/desktop/tests/instrument-session.test.ts`,
  `apps/desktop/tests/desktop-knob-bar.test.ts` and all app-core
  instrument-editor suites unchanged and passing; modal-presentation
  regression pass (FR-006); no coverage reduced (constitution VII).
  (Done 2027-01-01 — full desktop suite 83 suites / 898 tests green
  (incl. license + token audits), full app-core suite 96 suites / 1090
  tests green, `typecheck:web` clean; modal regression covered by the new
  suite's FR-006 case plus the unchanged modal tests.)
- [ ] T043 Full `npm test` incl. `mockups:check` (SC-003); token audit
  (`apps/desktop/scripts/audit-tokens.mjs`) for new styles; side-by-side vs
  mockup 11 at 1024×700 / 1280 / 1920, both themes, recorded in
  `docs/qa/visual-composition-workspace.md` (SC-001, amended 2026-12-31:
  vocabulary/styling conformance — section tabs are an accepted structural
  deviation per resolved decision 6, recorded in mockup 11's caption.
  2027-01-01, T054: mockup 11's source now depicts the section tabs, so
  this deviation is resolved in the mockup — pending maintainer review of
  the regenerated captures, SC-001 returns to full side-by-side scope).

**Checkpoint**: SC-001..SC-003 green.

## Amendment 2027-01-01: Visual Mode redesign (maintainer review)

The first page-mode implementation was rejected on manual review (spec.md
decision log 2027-01-01). New tasks, in order:

- [x] T050 `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`:
  page mode only — Properties section gains an identity group at the top:
  Type as an editable select bound to the same `patch({ type })` draft
  path as the modal identity row; Name read-only (renaming via the Banks
  drawer item action, 131). Modal mode unchanged (FR-006).
  (Done 2027-01-01 — `bb-inst-page__identity` group renders when
  `pageMode && selected && !creating`; covered by instrument-page.test.ts.)
- [x] T051 same file + `apps/desktop/src/renderer/src/styles.css`:
  remove the picker aside from page mode; hide the whole
  `.bb-inst-editor__chrome` block (management toolbar + identity row) in
  page mode; collapse the `bb-inst-page` grid to a single column
  (head / layout / preview / commit). Code mode untouched.
  (Done 2027-01-01 — picker aside deleted, chrome wrapped in
  `{!pageMode ? … : null}`, grid collapsed to one column, picker CSS
  removed; `channelByInst`/`getChannelColor`/`CSSProperties` imports
  dropped as unused. Covered by instrument-page.test.ts.)
- [x] T052 `apps/desktop/tests/instrument-page.test.ts`: update for the
  redesign — drop picker-list cases, add Properties identity group
  (Type select edits the draft, Name read-only), chrome hidden in page
  mode, modal regression kept.
  (Done 2027-01-01 — suite rewritten for the redesign; updated again in
  review rounds 2–3 (head-meta case replaced by the no-titles case, wave
  exact-entry case moved to the hex field). Now 10 tests, all green — see
  T040 for the current inventory.)
- [ ] T053 (spec 131 instrument bank, pulled forward — tracked in
  `specs/features/131-bank-drawer-instruments-effects/tasks.md`):
  bank-model instruments group, drawer Instruments group on the
  Instrument + Pattern pages, click-to-edit, + New, per-item
  rename/duplicate/delete, drag to Pattern step cells (INS write).
  (Partially done 2027-01-01 — everything EXCEPT the drag source → step
  cell drop target: bank-model `instruments` group + tests, drawer
  Instruments group on Instrument + Pattern pages, click-to-edit via the
  existing `instrument-editor:open` event, + New in the drawer header,
  per-item rename (reference-updating) / duplicate / delete (with
  referenced-confirm). The step editor has no drop-target infrastructure
  today (only the pattern grid consumes arrange drags), so instrument →
  step cell INS drop needs new drop-target code in DesktopTrackerPanel —
  tracked as the remaining 131 Phase 2 instrument task.
  Assessment 2027-01-01: the arrange-drag plumbing
  (`lib/arrangement-drag.ts`) is extensible — add `{ kind: 'bank';
  item: 'inst' }` to `ArrangeDragPayload`, make drawer instrument rows
  draggable like pattern rows, and add step-cell dragover/drop handlers
  in DesktopTrackerPanel reusing the INST-lane write path. Estimated as a
  dedicated feature pass (drop feedback, copy/move semantics, rest-cell
  behavior are open UX decisions), not folded into the 128 review rounds.)
- [x] T054 (maintainer approved 2027-01-01) `specs/global/mockups/src/pages/11-instrument-page.mjs`
  + `01-sequence-page.mjs`: regenerate the mockups to depict the shipped
  Visual Mode page. Mockup 11 now shows the section-tab nav with one
  visible panel (2026-12-31 structural-deviation amendment resolved in the
  source), no list panel (selection lives in the Banks drawer; nav-rail
  example links are scaffolding), no page titles, the Properties identity
  group (Name read-only, Type select), the mockup-06 parameter vocabulary,
  and wave editing via painting + presets + hex (no per-sample number
  grid); the rejected "Writes to instrument" target caption is removed.
  New `hardware` variant (`?instrument=lead&panel=hardware`); the wave
  variant opens the Waveform panel. Mockup 01 drawer rows: single usage
  slot (amber "Unused") + count tag, caption records the amendment.
  (Done 2027-01-01 — HTML/index/PNGs regenerated, `mockups:check` green,
  jsdom smoke test of all variants + interactions passed; PNGs for
  untouched pages restored (captures are environment-sensitive). PENDING
  maintainer visual review of the captures — see spec.md decision log.)

## Polish

- [x] T900 (resolved 2026-12-31): (1) waveform inline; (2) "Save to bank"
  out of scope (131); (3) extend page-mode branch in place; (4) shared
  `instrumentUsageCounts` projection with 131 T000; (5) per-sample wave
  number inputs on the same draft; (6) page mode KEEPS section tabs
  (maintainer override) — SC-001/mockup 11 amended 2026-12-31 to scope the
  side-by-side as vocabulary conformance. Outcomes recorded in `spec.md`
  decision log and `plan.md`.
- [ ] T901 When shipped: move folder to
  `specs/complete/128-instrument-page-mockup-conformance/`, update
  `specs/STATUS.md`, link spec.md/plan.md/tasks.md from the implementation
  PR (issue #299), and update user-facing instrument docs under `docs/` if
  composer workflows changed.
