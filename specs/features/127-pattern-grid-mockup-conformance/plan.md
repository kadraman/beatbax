# Implementation Plan: Pattern Grid mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-22 | **Branch**: `feat/127-pattern-grid-mockup-conformance`

## Summary

Restyle the Pattern Grid on the Sequence page to the shared mockup 01
vocabulary (lane heads, ruler + playhead, block anatomy and states,
pitch-contour strips, insertion marker, drag ghost) and land the 2026-12-22
fold-in: lift the section-role drop gate (FR-005) and make drop targeting
snap to the nearest gap with trailing append space on every lane (FR-006).

Sequencing (user-approved 2026-12-22): **FR-005 first** — it is small and
unblocks dragging on section/form songs today — **then the US1 vocabulary
restyle together with FR-003/FR-006**, which share the same drop-rendering
code, so that code is touched once.

## Resolved decisions (2026-12-22)

1. **Class mirroring (121/126 precedent)**: the app never links the
   generated mockup stylesheet. Vocab classes are mirrored as `bb-pgrid__*`
   classes in `apps/desktop/src/renderer/src/styles.css` with
   `vocab-layout.css` values as the reference: `.lane`→`.bb-pgrid__lane`,
   `.lane-head`→`.bb-pgrid__lane-head`, `.chnum`→`.bb-pgrid__chnum`,
   `.ruler`→`.bb-pgrid__ruler`, `.playhead`→`.bb-pgrid__playhead`,
   `.block`→`.bb-pgrid__block` (existing hook kept), `.bn`→
   `.bb-pgrid__block-label` (existing hook kept), `.bl`→
   `.bb-pgrid__block-len` (new), `.notes`→`.bb-pgrid__block-notes` (new),
   `.insert-marker`→`.bb-pgrid__insert-marker` (existing),
   `.ghostdrag`→`.bb-pgrid__block--ghostdrag`. Existing state hooks
   (`--selected`, `--silence`, `--linked-ghost`, `--master`, `--filler`)
   are kept and restyled, not renamed, to minimise test churn. Lane-head
   column is 152px per mockup 01's page override (vocab default is 120px),
   since SC-001 compares against the mockup 01 captures.
2. **Layout mechanics stay**: the app's flex/percentage block layout and
   px-per-step zoom (specs 100/107) are kept; vocab *visual values*
   (colours, borders, hatches, outlines, marker/ghost styling) are adopted.
   Vocab's absolute-positioned blocks are a mockup capture mechanism, not a
   requirement.
3. **One colour channel**: channel colour reaches CSS only as the `--ch`
   custom property set per lane/block from `getChannelColor`
   (`@beatbax/ui-tokens/channel-meta`); all inline `hexToRgba`
   background/border styles are removed (FR-001).
4. **Contour source shared**: grid-block `.notes` strips call
   `rawContour`/`downsample` from
   `packages/app-core/src/editor/song-page-model.ts` — the same source the
   Song-page clips and the 126 bank mini-strips use (spec 126 decision 12).
   Downsample cap 36, matching the Song page.
5. **Section gap helpers**: FR-005 routes section-role drops through new
   gap-based helpers built on `inspectSectionRoleTarget` +
   `rewriteSectionRoleItems`, mirroring `insertArrangementAtGap` /
   `moveArrangementToGap`. `insertSectionRoleItem` is after-index based and
   cannot insert at the front, so the gap helpers splice cloned items and
   call `rewriteSectionRoleItems` directly, preserving its validations
   (defined-item names, non-empty role, read-only refusal).
   *(Refined during implementation 2026-12-22: the bank-insert helper
   `insertSectionRoleItemAtGap` lives in
   `packages/app-core/src/editor/section-form-writeback.ts` next to
   `insertSectionRoleItem`, reusing the internal `failRole` /
   `isDefinedArrangementItem` validators; `moveSectionRoleToGap` lives in
   `apps/desktop/src/renderer/src/lib/arrangement-drag.ts`.)*
6. **Nearest-gap drop rule** (spec open question 2, user decision
   2026-12-22): `laneInsertIndex`'s midpoint rule is replaced by
   nearest-gap snapping — a drop anywhere on the lane inserts at the
   nearest inter-block gap, end gap included.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer grid + styles),
  `packages/app-core` (section-form-writeback, song-page-model — consumed,
  not changed), `@beatbax/ui-tokens` (channel-meta — consumed)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest via `npm test`; Playwright e2e under
  `apps/desktop/tests/e2e/`; `npm run mockups:check`
- **Client profile**: desktop-full
- **Performance / constraints**: long-song grids must not re-measure per
  tick (existing note at `DesktopPatternGrid.tsx:769`); contour strips are
  downsampled, not per-step DOM

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — write-back
  reuses `section-form-writeback` / `sequence-editor-writeback`; `.bax`
  semantics unchanged
- [x] AST / ISM / scheduler / expansion impact identified — none:
  source-to-source rewrites only, same mechanism as 113/117/126
- [x] Plugins remain isolated; core does not gain plugin dependencies
- [x] Determinism and compatibility preserved — one deterministic
  `nextSource` per drop through the existing
  `commitArrangement`/`onApplySource` path and the shared undo stack
- [x] Tests planned for new behavior — see Testing strategy

**Exceptions**: none.

## Project structure

Changed:

- `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
  — lane heads, ruler/playhead, block anatomy + contour strips, drop
  handlers (FR-005 routing, FR-006 targeting), marker/ghost
- `apps/desktop/src/renderer/src/styles.css` — `bb-pgrid` vocabulary section
- `apps/desktop/src/renderer/src/lib/arrangement-drag.ts` — section-role
  gap helpers (`moveSectionRoleToGap`)
- `packages/app-core/src/editor/section-form-writeback.ts` — additive:
  `insertSectionRoleItemAtGap` (plan decision 5 refinement)
- `apps/desktop/tests/arrangement-drag.test.ts`,
  `channel-color-conformance.test.ts`, `desktop-pattern-grid-tracker.test.ts`,
  `desktop-sequence-page-chrome.test.ts`
- added: `apps/desktop/tests/desktop-pattern-grid-vocab.test.ts`
- `apps/desktop/tests/e2e/editing-mode.spec.ts` or
  `desktop-integration.spec.ts` — drag round-trip
- `docs/qa/visual-composition-workspace.md` — QA checklist records

Consumed, not changed: `packages/app-core/src/editor/song-page-model.ts`,
`@beatbax/ui-tokens/channel-meta`, `specs/global/mockups/src/vocab-layout.css`
(reference only; regenerate mockups via `generate.mjs`/`capture.mjs` only if
the vocab source itself changes).

## Implementation

### Phase A — FR-005: section-role drop gate (US3 scenario 1, SC-004)

Add gap-based section-role helpers in `lib/arrangement-drag.ts`
(`insertSectionRoleAtGap`, `moveSectionRoleToGap`) on top of
`inspectSectionRoleTarget` + `rewriteSectionRoleItems`, mirroring the
existing seq/channel gap helpers. In `handleTrackDrop` /
`handleTrackDragOver` (`DesktopPatternGrid.tsx` ~:1258/~:1313) replace the
`kind === 'section'` refusal with routing to those helpers for bank-pattern
inserts and within-role block moves. Keep `target.reason` refusals
(read-only / alias / nested sequence) with the 126 FR-002 refuse
presentation (outline + reason tooltip + Go to code). Reuse the existing
`pendingSeqFlatten` confirm path for compact roles. Every drop still
produces exactly one `onApplySource` call through `commitArrangement`.

### Phase B — US1: vocabulary restyle (FR-001/FR-002, SC-001/SC-002)

Land the `bb-pgrid` vocabulary section in `styles.css` (plan decision 1),
then restyle in `DesktopPatternGrid.tsx`: lane heads (chnum chip, name,
M/S, 152px column), block anatomy (`.bn`/`.bl` labels, linked dashed with
⛭, silence dim + hatch with ∅, selected outline, `ro` saturate) with all
inline colour styles removed in favour of `--ch`, `.notes` pitch-contour
strips from the shared `song-page-model.ts` source, and the ruler with bar
numbers + playhead aligned to lane bodies at all zoom levels (playhead
driven by the existing `playbackStatus` store).

### Phase C — FR-003 + FR-006: drop rendering and targeting (US3 scenarios 2–3, SC-005)

Lands together with Phase B because both touch the same marker/drop code:
restyle the insertion marker to vocab `.insert-marker` values and add the
drag ghost (`.bb-pgrid__block--ghostdrag`) per mockup 04 (FR-003); replace
the `laneInsertIndex` midpoint rule (:308) with nearest-gap snapping
including the end gap, updating `dropInsertIndex` and `laneGapFraction`
(FR-006); extend the `tailEvents` filler (:1999) so every lane — including
the longest — renders a minimum trailing append zone.

### Documentation updates

`docs/qa/visual-composition-workspace.md` (SC-001 side-by-side records) and
user-facing Desktop Visual docs under `docs/`: Sequence-page drag-drop now
edits section/form songs, and the drop rule changed from midpoint to
nearest-gap.

## Testing strategy

### Unit / jsdom

- `apps/desktop/tests/arrangement-drag.test.ts`: section gap helpers —
  insert front/middle/end, within-role move, read-only refusal, defined-name
  validation, exactly one edit per drop; nearest-gap drop-position cases.
- `apps/desktop/tests/desktop-pattern-grid-vocab.test.ts` (new): vocab
  classes present, `--ch` sourced from channel-meta, no inline colour
  styles (jsdom).
- `apps/desktop/tests/channel-color-conformance.test.ts`: extended to
  lanes/blocks (SC-002; absorbs 126's deferred T002).
- `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`: handler
  routing on a section-song fixture, nearest-gap unit cases, trailing-space
  render assertions, marker/ghost classes.
- `apps/desktop/tests/desktop-sequence-page-chrome.test.ts`: regression.

### Integration / e2e

`apps/desktop/tests/e2e/editing-mode.spec.ts` or
`desktop-integration.spec.ts`: bank drag onto a section-song lane
round-trip + exactly one undo reverts it (absorbs the grid portion of 126's
deferred T032; requires a running Electron app).

### Manual / QA

Side-by-side vs `specs/global/mockups/png/01-sequence-page-*.png` at
1024/1920, both themes, recorded in `docs/qa/visual-composition-workspace.md`
(SC-001). Hands-on scenario on `grassland_dash.bax`: drag from the bank onto
a lane end and onto a block body. `npm run mockups:check` green.

## Migration and compatibility

No `.bax` format change; write-back produces the same statement shapes as
the Song-page section edits (via `section-form-writeback`). Existing saved
songs are unaffected. Two behavior changes are intentional and specified:
Sequence-page drops on section/form songs now edit (previously refused —
this restores 126's original FR-002 promise), and on-block drops land at the
nearest gap instead of the midpoint rule (spec open question 2 decision).

## Open implementation questions

1. **Trailing append-zone size** (FR-006 requires space on every lane,
   longest included): proposal — minimum one bar (`stepsPerBar` steps) of
   trailing space, extending the existing `tailEvents` filler. Needs QA
   sign-off. **Resolved 2026-12-22: one bar (user decision)** — implemented
   as `layoutTotal = globalEventTotal + stepsPerBar` for all rendered
   geometry, musical logic unchanged (T032).
2. **Cross-role block drags on section songs** (drag a block from one
   role's lane to another role): FR-005's text covers "insert/move within
   the role's item list", and `rewriteSectionRoleItems` rewrites one role
   per call. Proposal: refuse cross-role block drags with a reason for now
   (bank inserts and within-role moves work); revisit if QA asks.
3. **Ruler bar numbers** derive from `stepsPerBar` × px-per-step; confirm
   the existing zoom/auto-fit recompute path feeds the ruler so FR-002
   alignment holds at all zoom levels.
