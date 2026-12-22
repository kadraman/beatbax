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

**Checkpoint**: SC-001 side-by-side vs
`specs/global/mockups/png/01-sequence-page-*.png` at 1024/1920, both themes,
recorded in `docs/qa/visual-composition-workspace.md`; SC-002 green.

## Phase 3: User Story 3 — FR-003/FR-006 drop rendering and targeting (P1)

- [ ] T030 [US3] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
  + `apps/desktop/src/renderer/src/styles.css`: insertion marker restyled to
  vocab `.insert-marker` values and drag ghost
  (`.bb-pgrid__block--ghostdrag`) during bank and block drags (FR-003,
  mockup 04).
- [ ] T031 [US3] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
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
- [ ] T032 [US3] same files: trailing append space on every lane including
  the longest — extend the `tailEvents` filler (:1999) to a minimum
  trailing zone (size per plan open question 1; default one bar) rendered
  as an append drop zone.
- [ ] T033 [US3] Tests: nearest-gap unit cases (drop on block body left/right
  half, past the last block, on the trailing space) and trailing-space
  render assertions in
  `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`; marker/ghost
  class assertions; drop-position cases in
  `apps/desktop/tests/arrangement-drag.test.ts`.

**Checkpoint**: SC-005 green — every lane shows trailing append space; a drop
anywhere on a lane snaps to the nearest gap (end gap included); SC-003
existing suite green (update selectors only where classes were renamed).

## Polish

- [ ] T900 Update `docs/qa/visual-composition-workspace.md` (SC-001
  side-by-side records) and the user-facing Desktop Visual docs under
  `docs/` — Sequence-page drag-drop now edits section/form songs; the drop
  rule changed from midpoint to nearest-gap.
- [ ] T901 Run full `npm test` and `npm run mockups:check`.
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
- [ ] T904 Move this folder to
  `specs/complete/127-pattern-grid-mockup-conformance/` and update
  `specs/STATUS.md` when shipped.
