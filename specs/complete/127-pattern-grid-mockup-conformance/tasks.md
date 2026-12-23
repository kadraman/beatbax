# Tasks: Pattern Grid mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Foundation (blocks stories)

- [x] T001 [P] `apps/desktop/src/renderer/src/styles.css`: add the `bb-pgrid`
  vocabulary section — tokens, the `--ch` mechanism, and base rules for
  lane / lane-head / chnum / ruler / playhead / block / block-notes /
  insert-marker / ghostdrag with values copied from
  `specs/global/mockups/src/vocab-layout.css` (plan decision 1; 152px head
  column per mockup 01's override). No component changes yet.
  **Done 2026-12-22**: new-element base rules appended with `--bb-color-*`
  token mapping (audit-tokens clean); the existing `.bb-pgrid__block` /
  `.bb-pgrid__insert-marker` restyle stays with T020/T021/T030.
- [x] T002 [P] Verify consumed APIs are unchanged: `getChannelColor` in
  `@beatbax/ui-tokens/channel-meta`, `rawContour`/`downsample` exports in
  `packages/app-core/src/editor/song-page-model.ts`,
  `inspectSectionRoleTarget`/`rewriteSectionRoleItems` in
  `packages/app-core/src/editor/section-form-writeback.ts`.
  **Done 2026-12-22**: all present (channel-meta.ts:87, song-page-model.ts:80/98,
  section-form-writeback.ts:420/633).

**Checkpoint**: vocabulary section compiles in both themes; `npm run mockups:check`
green (vocab source untouched).

## Phase 1: User Story 3 — FR-005 section-role drop gate (P1)

- [x] T010 [US3] `apps/desktop/src/renderer/src/lib/arrangement-drag.ts`: add
  gap-based section-role helpers (`insertSectionRoleAtGap`,
  `moveSectionRoleToGap`) built on `inspectSectionRoleTarget` +
  `rewriteSectionRoleItems`, mirroring `insertArrangementAtGap` /
  `moveArrangementToGap` (plan decision 5); preserve defined-name
  validation, non-empty-role and read-only refusals; one deterministic
  `nextSource` per call.
  **Done 2026-12-22**: `moveSectionRoleToGap` in arrangement-drag.ts; the
  bank-insert helper landed as `insertSectionRoleItemAtGap` in
  `section-form-writeback.ts` next to `insertSectionRoleItem` so it reuses
  the internal validators (plan decision 5 refined).
- [x] T011 [US3] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
  in `handleTrackDrop` / `handleTrackDragOver` (~:1258/~:1313) replace the
  `kind === 'section'` refusal with routing to the T010 helpers for
  bank-pattern inserts and within-role block moves; keep `target.reason`
  refusals (read-only / alias / nested) with the 126 FR-002 refuse
  presentation (outline + reason tooltip + Go to code); reuse the
  `pendingSeqFlatten` confirm path for compact roles.
  **Done 2026-12-22**: `sectionDropRefusal` helper + routing in both
  handlers; cross-role block moves refused with a reason (plan open
  question 2 proposal); compact roles keep the flatten-confirm path.
- [x] T012 [US3] Tests: `apps/desktop/tests/arrangement-drag.test.ts` — gap
  insert front/middle/end into a section role, within-role move, read-only
  refusal, exactly one `onApplySource` per drop; handler routing on a
  section-song fixture (shape of
  `apps/desktop/build/songs/gameboy/grassland_dash.bax`) in
  `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts` or a new
  sibling file.
  **Done 2026-12-22**: 4 helper tests + 3 component drop tests (bank insert,
  within-role copy-drop, cross-role refusal). Targeted 35/35, related
  desktop suites 127/127, app-core 971/971, typecheck + audit-tokens +
  mockups:check clean.

**Checkpoint**: SC-004 green — on a section/form song, a bank-pattern drop on a
Sequence-page lane inserts into the role with exactly one undo; read-only
lanes still refuse with reason + Go to code.

## Phase 2: User Story 1 — Grid matches mockup 01 (P1)

- [x] T020 [US1] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
  + `apps/desktop/src/renderer/src/styles.css`: lane heads —
  `.bb-pgrid__lane` grid with `.bb-pgrid__lane-head` (`.bb-pgrid__chnum`
  chip, channel name, M/S buttons) in the 152px head column; `--ch` set
  from `getChannelColor`; remove the inline `hexToRgba` tone
  backgrounds/borders from blocks (~:1955).
  **Done 2026-12-22 (adapted)**: the grid already renders a left gutter
  column beside the track column, which reads as the mockup's head+body
  pairing — the gutter rows were enriched in place (`.bb-pgrid__chnum`
  chip + `.bb-pgrid__lane-name` from `getChannelMeta(chip, id).label`,
  `--ch` on the row, M/S kept) instead of merging gutter and tracks into a
  literal `.bb-pgrid__lane` grid. A structural merge would disturb the
  scroller/row-alignment machinery; revisit only if SC-001 side-by-side QA
  demands it.
- [x] T021 [US1] same files: block anatomy and states to vocab values —
  `.bb-pgrid__block-label` name + `.bb-pgrid__block-len` steps label,
  linked dashed with ⛭, silence dim + hatch with ∅, selected outline,
  `ro` saturate; keep the existing state class hooks (plan decision 1).
  **Done 2026-12-22**: inline `hexToRgba` backgrounds/borders removed from
  blocks and the lane-target dot ( `--ch` custom property instead); vocab
  override rules appended to styles.css (color-mix backgrounds from --ch,
  5px radius, column layout, selection-outline token, ⛭ after linked
  labels); the per-pattern tone machinery (`hashPatternName`,
  `toneLevels`, `hexToRgba`) deleted. Existing silence hatch, master edge,
  slice and dimming rules kept.
- [x] T022 [US1] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
  `.bb-pgrid__block-notes` pitch-contour strips on grid blocks using
  `rawContour`/`downsample` from
  `packages/app-core/src/editor/song-page-model.ts` (bar height = normalized
  pitch within the block's own tokens; drum tokens mid-height; rests gaps;
  downsample cap 36) — the same contract as the Song-page clips and the 126
  bank mini-strips.
  **Done 2026-12-22**: `contourByPattern` memo reads `ast.patternEvents`
  through `rawContour`/`downsample(…, 36)` with the bank mini-strip's exact
  bar-height contract (rests 0-height gaps, min 15%); all-rest patterns and
  compact blocks render no strip.
- [x] T023 [US1] same files: `.bb-pgrid__ruler` with bar numbers +
  `.bb-pgrid__playhead` aligned with lane bodies at all zoom levels and
  window widths ≥ 1024 (FR-002); playhead driven by the existing
  `playbackStatus` store (`@beatbax/app-core/stores/playback.store`).
  **Done 2026-12-22 (adapted)**: the interactive ruler track
  (`.bb-pgrid__track--ruler`, click-start / drag-loop) and the DOM-painted
  global playhead cursor already existed — bar numbers were added as
  `.bb-pgrid__ruler-bar` spans positioned by `stepPct` from
  `ast.stepsPerBar ?? ast.time ?? 4`, and the existing global cursor was
  restyled to the vocab playhead values instead of reimplementing it.
- [x] T024 [US1] Tests: extend
  `apps/desktop/tests/channel-color-conformance.test.ts` to lanes/blocks
  (SC-002; absorbs 126's deferred T002) and add
  `apps/desktop/tests/desktop-pattern-grid-vocab.test.ts` asserting vocab
  classes, `--ch` sourcing, and no inline colour styles (jsdom).
  **Done 2026-12-22**: new `desktop-pattern-grid-vocab.test.ts` (4 tests:
  chnum/name/--ch, block --ch + no inline colour, steps label + contour
  strip, ruler bar numbers); the lane-dot conformance test was updated from
  the old inline-background contract to the `--ch` custom-property
  contract. 11 related suites / 166 tests green, typecheck + audit-tokens
  clean.

**User-requested refinements 2026-12-22** (review feedback on the running
app, folded into Phase 2): tools row given a definite 40px height with the
zoom buttons enlarged from 14px to the mockup control-button size (24px,
11px font) and chips at min-height 26px — the 14px buttons were why the row
read as cramped; M/S buttons enlarged to 24×24px with the shared controls
cell widened 36px→54px; the channel head cell (number/name area) now
selects the lane for + Insert on click (replacing the removed circle dot),
with a channel-coloured `--lane-selected` outline and M/S keeping their own
actions via stopPropagation; context-menu items padded 7px/10px with
line-height 1.5 for vertical room; plain mouse wheel over the timeline now
zooms about the cursor (user decision — Shift+wheel scrolls sideways,
Ctrl/Cmd+wheel keeps its global-contract zoom meaning, horizontal trackpad
swipes scroll natively). Two new vocab tests cover head-click selection and
M/S isolation; 5 related suites / 51 tests green, typecheck + audit-tokens
clean.

**User-requested refinements 2026-12-22 (round 2, review of the Phase 3
build)**: trailing filler kept as plain empty lane space (a late
`.bb-pgrid__block--filler` transparency rule wins over the block-chrome rule
that was repainting it as an empty pattern); context menu clamped inside the
viewport via a measured `useLayoutEffect` (edge opens flip inward); block
hover tooltip trimmed to name + Master/Linked role + silence note; MASTER/
LINKED text badges removed — Master keeps the solid border, Linked renders
dashed (late `border-style` rule wins the cascade over the block border
shorthand; the spec-113 hatch overlay and ⛭ glyph stay); the −/Auto/Fit/+
cluster and static Zoom chip replaced by a graphical S/M/L segmented control
(bar-density SVG icons, 4/8/16 px-per-step presets, active = nearest preset
to the effective scale so wheel zoom moves the highlight); the "Patterns
within the selected sequence" tools-row label and the "Pos" ruler-gutter
label removed; double-clicking the step-editor divider toggles
`bb-pattern-grid-host--hug` (grid hugs its content, editor takes the rest; a
manual drag exits hug mode; engaging hug clears any pinned panel height).
Chrome + tracker tests updated; full apps/desktop suite 76/765 green,
typecheck + audit-tokens clean.

**Zoom geometry fix 2026-12-22 (round 3)**: user report — S/M/L and wheel
zoom changed only the background bar-line spacing, not block sizes. Root
cause: blocks and overlays were sized as percentages of the track while the
track width is clamped to the viewport, so zooming out below fit rescaled
nothing but the px-based background gradient. Fix: all horizontal grid
geometry is now px-per-step (step × pxPerStep) — block flex bases, fillers,
ruler loop/start/bar numbers, loop/start/focus overlays, insert marker, drop
targeting, ruler drags and zoom anchoring; cursor refs store global steps and
paint converts at paint time, with pxPerStep added to the re-paint effect deps
so zoom recomputes overlays. The content strip keeps its viewport clamp, so
lanes span the full window and the empty tail absorbs the slack when zoomed
out (mockup model). Three geometry assertions updated to px values (ruler
click/drag mock re-based to 4px/step, playhead 12px/36px, trailing filler
480px at the fixture's auto-fit scale). Full suite 76/765 green, typecheck
clean.

**Checkpoint**: SC-001 side-by-side vs
`specs/global/mockups/png/01-sequence-page-*.png` at 1024/1920, both themes,
recorded in `docs/qa/visual-composition-workspace.md`; SC-002 green.

## Phase 3: User Story 3 — FR-003/FR-006 drop rendering and targeting (P1)

- [x] T030 [US3] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
  + `apps/desktop/src/renderer/src/styles.css`: insertion marker restyled to
  vocab `.insert-marker` values and drag ghost
  (`.bb-pgrid__block--ghostdrag`) during bank and block drags (FR-003,
  mockup 04).
  **Done 2026-12-22**: marker restyled to the mockup vocabulary (selection-
  colour token, 3px, glow, arrow caps via ::before/::after; the hardcoded
  `#ffd54a` is gone); a floating `.bb-pgrid__drag-ghost` block (ghostdrag
  look: opacity/shadow/tilt) follows the cursor on every drag path including
  refusals, cleared on dragleave/dragend. Bank-drag ghosts show the pattern
  name only (the payload carries no length); block-drag ghosts show name +
  `N st`.
  **Amended 2026-12-22 (user decision)**: the drag ghost was a mockup 04
  illustration, not a feature — removed entirely (state, dragover tracking,
  render, both CSS rules, test assertions). The insertion marker stays as the
  drop-position feedback; FR-003 amended in spec.md accordingly.
- [x] T031 [US3] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
  replace the `laneInsertIndex` midpoint rule (:308) with nearest-gap
  snapping — a drop anywhere on the lane inserts at the nearest inter-block
  gap, end gap included (FR-006; spec open question 2 decision); update
  `dropInsertIndex` and marker positioning (`laneGapFraction`) to match.
  **Analysis 2026-12-22**: the existing midpoint rule is mathematically
  equivalent to nearest-gap snapping — every pointer fraction already maps
  to the nearest inter-block gap with the end gap included (verified by
  walking the boundary distances). No code change required for the snapping
  itself; the user-visible end-drag difficulty comes from the missing
  trailing space (T032), which needs a layout-total design pass because
  `globalEventTotal` is woven through loop ranges, playhead cursors, slice
  windows and zoom. Tracked as the Phase 3 design task below.
  **Done 2026-12-22 (with T032)**: `dropInsertIndex`/`laneGapFraction` now
  take `layoutTotal` so the pointer fraction spans the rendered track and
  the trailing zone resolves to the end gap.
- [x] T032 [US3] same files: trailing append space on every lane including
  the longest — extend the `tailEvents` filler (:1999) to a minimum
  trailing zone (size per plan open question 1; default one bar) rendered
  as an append drop zone.
  **Done 2026-12-22 (user decision: one bar)**: new `layoutTotal =
  globalEventTotal + stepsPerBar` is the rendered track length; all on-screen
  geometry (block flex bases, fillers, ruler numbers/loop/start overlays,
  playhead percentages, focus column, zoom fit/auto + anchor, content width,
  insert marker, drop targeting) uses `layoutTotal`, while musical logic
  (playback progress mapping, loop/start step values clamped in
  `rulerStepAt`, step boundaries) keeps `globalEventTotal`. Every lane —
  longest included — now renders a one-bar filler as the append drop zone;
  bar numbers span the trailing bar like the mockup's empty tail.
- [x] T033 [US3] Tests: nearest-gap unit cases (drop on block body left/right
  half, past the last block, on the trailing space) and trailing-space
  render assertions in
  `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`; marker/ghost
  class assertions; drop-position cases in
  `apps/desktop/tests/arrangement-drag.test.ts`.
  **Done 2026-12-22**: trailing-filler render assertion (25% of track for
  the 12-step fixture) and bar-numbers-spanning-trailing-bar assertion in
  `desktop-pattern-grid-vocab.test.ts`; playhead percentage expectations
  updated to the rendered geometry (18.75%/56.25%) and a
  marker + ghost-during-drag + dragend-cleanup test added in
  `desktop-pattern-grid-tracker.test.ts`. Full apps/desktop suite green:
  76 suites / 765 tests; typecheck + audit-tokens clean.

**Checkpoint**: SC-005 green — every lane shows trailing append space; a drop
anywhere on a lane snaps to the nearest gap (end gap included); SC-003
existing suite green (update selectors only where classes were renamed).

## Polish

- [x] T907 [US1] Clarity round (user report 2026-12-23, FR-007 amendment +
  FR-008 amendment + FR-009): per-row clear ✕ buttons (Bars = loop/start,
  Sections = exit section focus; peel design reverted); block name/"N st"
  label spacing fixed (descender clipping); whole-lane neutral grey band
  for the selected + Insert lane (user clarified the colour same day;
  selector specificity fixed so the band renders over the bar-lines rule);
  block names render in full with CSS ellipsis on overflow (no JS
  pre-shortening); steps label spells out "N steps" on wide blocks (≥56px)
  and keeps "N st" otherwise; name/steps labels carry a surface-token
  text-shadow halo for readability over tall contour bars; tracker-open
  tether outline made solid so dashed exclusively means linked copy (user
  decision — resolves the "melody_alt_pat looks linked" confusion); bar
  numbering kept as-is (1-based on barlines, user decision); removed the duplicate "ready for + Insert"
  toast on lane select and reworded the arrangement read-only reasons to
  state the implication ("read-only on the grid"). app-core dist rebuilt.
  Tests updated: playback-selection, row-labels, vocab lane-select.
- [x] T906 [US1] Row labels for the ruler/sections heads (user decision
  2026-12-23, FR-008): "Bars" / "Sections" labels (was a bare floating ✕
  and "Seq"); the ruler ✕ cell right-aligns into the lane M/S column
  (`margin-left: auto`). Removed the dead `.bb-pgrid__dot`,
  `.bb-pgrid__dot--spacer` and `.bb-pgrid__controls--section` rules. Tests:
  `apps/desktop/tests/desktop-pattern-grid-row-labels.test.ts`.
- [x] T905 [US1] Playback-selection clear parity (user request 2026-12-23,
  FR-007): the ruler-cell `✕` peels the spec-014 precedence stack —
  section focus first (new `onExitSectionFocus` grid option wired to
  `sectionFocusController.exit()` in `desktop-workspace.ts`), then the loop
  range, then the start marker; an active loop range is drawn dimmed while
  section focus overrides it (lane overlay, ruler loop, nav chip, each with
  a reason tooltip). Tests:
  `apps/desktop/tests/desktop-pattern-grid-playback-selection.test.ts`.
  Amends shipped 014's `✕` row — see that spec's amendment note.
- [x] T908 [US1] Context-menu pattern picker (user report 2026-12-23,
  FR-010): "Insert pattern after…" / "Replace with…" now open a second page
  of the context menu listing the song's patterns (title, "← Back"; swap
  excludes the block's own pattern) instead of a `<select>` in the distant
  bottom arrange bar — the old picker was easy to miss and was suppressed
  on mismatch targets while the menu item stayed enabled, so the item
  looked like it did nothing. Choosing a pattern runs the arrange edit on
  the right-clicked block and closes the menu. Removed the `chooser` state,
  the bottom-bar select and the dead `.bb-pgrid__arrange-select` rule; the
  menu caps its height so long banks scroll. Tests: new "Context menu
  pattern picker" describe (4 tests) in
  `apps/desktop/tests/desktop-sequence-page-chrome.test.ts`; the
  tracker-coupling tests in `desktop-pattern-grid-tracker.test.ts` updated
  to the menu-page flow.
- [ ] T909 Known issue (deferred 2026-12-23, user decision): intermittent
  engine audio scheduling error surfaced by the pattern-grid e2e test
  (`apps/desktop/tests/e2e/desktop-integration.spec.ts` "pattern grid
  renders desktop React UI and navigates to patterns", fails ~50–60% of
  runs). `sample.bax` ends with `play auto repeat`, so the song autoplays
  on load and live WebAudio scheduling runs during the test. Error:
  `setValueAtTime(0.8, T) overlaps setValueCurveAtTime(..., T, 0.109375)`
  — the snare envelope (level 12 → 12/15 = 0.8; period 1 → 7 steps ×
  15.625 ms = 0.109375 s). Mechanism: in
  `packages/engine/src/chips/gameboy/noise.ts` (and identically `wave.ts`)
  the GB-envelope try/catch fallback calls `g.setValueAtTime(vals[0],
  start)` unguarded; when the curve scheduled successfully but a later call
  in the try threw (late scheduling clamps event times into the curve
  window), the fallback re-throws at `start` — inside the just-scheduled
  curve window — and the error escapes to the tick scheduler, failing the
  test's zero-console-error assertion. Pre-existing (engine audio last
  touched by PRs #253/#271/#280), not caused by spec 127. Deserves its own
  engine spec item: guard the catch fallbacks (audit `pulse.ts` too) plus
  engine/parity tests. Until then this e2e test is flaky. (The separate
  desktop-smoke status-regex race was fixed in b50a6226.)
- [ ] T900 Update `docs/qa/visual-composition-workspace.md` (SC-001
  side-by-side records) and the user-facing Desktop Visual docs under
  `docs/` — Sequence-page drag-drop now edits section/form songs; the drop
  rule changed from midpoint to nearest-gap.
- [x] T901 Run full `npm test` and `npm run mockups:check`.
  **Done 2026-12-23**: full suite green on main at b130f232 (post-#319
  merge) — engine + all workspaces (apps/desktop 78 suites / 783 tests) +
  `mockups:check` (21 generated files match src/), exit 0.
- [ ] T902 [US3] e2e in `apps/desktop/tests/e2e/editing-mode.spec.ts` or
  `apps/desktop/tests/e2e/desktop-integration.spec.ts`: bank drag onto a
  section-song lane round-trip + exactly one undo reverts it (absorbs the
  grid portion of 126's deferred T032; requires a running Electron app).
- [ ] T903 [US2] Close 126's deferred test gaps this spec touches:
  refuse-tooltip + copy-drag tooltip extensions (126 T022) and explicit
  one-undo-per-block-action counts (126 T030) in
  `apps/desktop/tests/arrangement-drag.test.ts` /
  `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`. 126 T031
  (128-step cap/tether) stays 126/121-owned.
- [x] T904 Move this folder to
  `specs/complete/127-pattern-grid-mockup-conformance/` and update
  `specs/STATUS.md` when shipped. — Shipped in #319 (2026-12-23); folder
  moved and STATUS.md updated 2026-12-23 (cross-references in 126's spec.md
  refreshed to the new path). Still open at ship time: T900 (docs update),
  T902 (Electron e2e), T903 (126 test-gap extensions), T909 (known engine
  audio-scheduling issue, deferred per user decision — deserves its own
  engine spec).
