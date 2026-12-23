---
title: "Pattern Grid mockup conformance (Desktop): vocab.css lanes and blocks on the Sequence page"
id: 127
slug: "pattern-grid-mockup-conformance"
status: complete
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-23"
issue: "https://github.com/kadraman/beatbax/issues/298"
area: desktop
related:
  - "specs/complete/121-step-editor-mockup-conformance/spec.md (non-goal: Pattern Grid)"
  - "specs/complete/126-sequence-page-mockup-conformance/spec.md"
  - "specs/complete/118-visual-groovebox-controls/ (FR-014 channel colours)"
  - "specs/global/mockups/01-sequence-page.html, vocab-layout.css"
---

# Feature Specification: Pattern Grid mockup conformance (Desktop)

> **Status: complete.** Shipped in #319 (2026-12-23). Opened 2026-12-14;
> plan + tasks added 2026-12-22 (drag-drop fold-in same day). Spec 121
> explicitly excluded the Pattern Grid; this spec covered it. Still open at
> ship time (noted on tasks.md T904): docs update (T900), Electron e2e
> (T902), 126 test-gap extensions (T903), and the deferred engine
> audio-scheduling known issue (T909).

## Summary

Restyle the Pattern Grid (`features/pattern-grid/DesktopPatternGrid.tsx`) to
the shared mockup vocabulary in `vocab-layout.css`: lane heads (channel chip,
name, M/S), ruler with playhead, blocks with note mini-strip, linked / silence /
selected states, insertion marker and drag ghost — channel colours from
`channel-meta.ts` only.

On 2026-12-22 the Sequence-page drag-drop gaps found in user QA were folded
into this spec (user decision: record and fix here, not in a new spec): the
section-role drop gate, append-at-end drop targeting, and trailing lane drop
space. These are behaviour changes, so FR-004, US2, and the non-goals below
are amended accordingly.

## Problem

- Grid lanes and blocks render with ad-hoc inline styles instead of the
  `vocab.css` classes, so the Sequence page does not match mockup 01.
- Sequence-page drag-and-drop is refused on section/form songs: every lane
  block maps to a section role, and `handleTrackDrop` /
  `handleTrackDragOver` refuse `kind === 'section'` targets ("Arrange section
  roles on the Song page", `DesktopPatternGrid.tsx` ~1258/~1313). Spec 117
  deliberately excluded section-role drag-drop (Song page owns it, recorded
  only in a `lib/arrangement-drag.ts` comment); spec 126 US2/FR-002 then
  promised bank→lane drops insert patterns with only read-only lanes
  refused, and FR-006 assumed no behaviour change — the gap fell between
  the three specs. The right-click menu on the same blocks mostly works
  (`runArrange` handles section targets via `editArrangement`), so the gate
  is also internally inconsistent. The refusal surfaces only as a small
  status line plus a dragover outline, which reads as "nothing happens".
- Drop targeting has no trailing space: `laneInsertIndex` (:308) maps the
  pointer by segment midpoints, and the tail filler
  (`bb-pgrid__block--filler`, :1999) only renders when a lane is shorter
  than the longest lane — the longest lane ends flush at the track edge, so
  the append gap is a sliver at the screen edge. User QA report 2026-12-22:
  "if we drag onto a lane and are not between patterns, we should add it to
  the end. We should also have empty space at the end so it is easy to drag
  a pattern onto the end".

## User scenarios

### User Story 1 — Grid matches mockup 01 (Priority: P1)

**Independent test**: side-by-side with `png/01-sequence-page-1920.png` (dark
and light) passes for lanes, ruler, blocks, markers.

**Acceptance scenarios**:

1. **Given** a lane, **When** rendered, **Then** `.lane` + `.lane-head` with
   `.chnum` (channel colour bg), name, M/S buttons.
2. **Given** blocks, **When** rendered, **Then** `.block` with `.bn` name,
   `.bl` steps label, `.notes` pitch-contour strip (decision 2026-12-28:
   bar height = note pitch normalized within the block's own tokens; drum
   tokens mid-height; rests gaps — same contract as `song-page-model.ts`
   `rawContour`); `linked` dashed border with ⛭; `silence` hatch; `selected`
   outline.
3. **Given** the ruler, **When** rendered, **Then** bar numbers + `.playhead`
   line aligned with lane bodies.

### User Story 2 — No behaviour change outside drag-drop (Priority: P1)

**Independent test**: selection (click / Shift range / Ctrl toggle), right-click
menu, loop range — all behave as 113/117 shipped. Drag-drop from bank changes
only per FR-005/FR-006 (added 2026-12-22).

### User Story 3 — Sequence-page drag-drop works and is easy to target (Priority: P1)

Folded in 2026-12-22 (user decision). **Independent test**: on a section/form
song (e.g. `songs/gameboy/grassland_dash.bax`), drag a pattern from the bank
drawer onto a lane → the pattern inserts into that role's sequence as one
undoable edit; drag onto the lane body or the trailing space past the last
block → the insertion marker snaps to the nearest gap (end gap included).

**Acceptance scenarios**:

1. **Given** a section/form song on the Sequence page, **When** a bank
   pattern is dropped on a lane, **Then** it inserts into the section role's
   item list (via `section-form-writeback`) as one undoable `.bax` edit;
   read-only / alias / nested-sequence lanes are still refused with the
   reason and a Go to code action (126 FR-002 refuse presentation kept).
2. **Given** a lane, **When** a drag hovers or drops anywhere on the lane
   (block body or past the last block), **Then** the insertion marker snaps
   to the nearest gap — the end gap included — and the drop inserts there.
3. **Given** any lane including the longest, **When** rendered, **Then**
   trailing empty space follows the last block as an append drop zone.

## Requirements

### Functional requirements

- **FR-001**: Grid MUST use the `vocab-layout.css` classes listed above; no
  per-component inline colour styles; channel colour via `--ch` from
  `channel-meta.ts` (FR-014).
- **FR-002**: Ruler + playhead MUST align with lane bodies at all zoom levels
  (100/107 grid zoom) and window widths ≥ 1024.
- **FR-003**: Insertion marker (`.insert-marker`) MUST appear during bank drags
  per mockup 04. (Amended 2026-12-22, user decision: the mockup 04 drag ghost
  — `.block.ghostdrag` — was an illustration only, not a feature; it was
  implemented in T030 and removed again after user review.)
- **FR-004**: Behaviour (selection, context menu, write paths, undo) MUST be
  unchanged except the drag-drop changes in FR-005/FR-006 (amended
  2026-12-22; originally "MUST be unchanged").
- **FR-005** (added 2026-12-22): Sequence-page drag-drop MUST NOT refuse
  section-role lanes. Bank-pattern and block drags on a section/form song
  insert/move within the role's item list through `section-form-writeback`,
  one undoable edit each; the `kind === 'section'` gate in
  `handleTrackDrop`/`handleTrackDragOver` is lifted or routed to the section
  writeback. Read-only, alias, and nested-sequence refusals (126 FR-002)
  stay.
- **FR-006** (added 2026-12-22, drop rule decided 2026-12-22): Drop
  targeting MUST snap to the nearest gap — a drop anywhere on the lane
  (block body included) inserts at the nearest inter-block gap, with the
  end gap included, so there are no dead zones; every lane MUST render
  trailing empty space after its last block as an append drop zone (the
  longest lane included — today its `tailEvents` is 0 and it ends flush at
  the track edge). This replaces the `laneInsertIndex` midpoint rule
  (open question 2).
- **FR-007** (added 2026-12-23, user request; amended same day, user
  decision): Each head row owns its clear `✕` — the Bars row clears the loop
  range (or the start marker when no loop is set), the Sections row exits
  section focus (same path as Esc). An earlier same-day design had one `✕`
  peeling the whole precedence stack; the user replaced it with per-row
  buttons because a single `✕` looked like it applied to both rows. While
  section focus is active, an active loop range MUST be drawn dimmed (the
  Loop-off inactive style) with a tooltip stating that section focus takes
  precedence, so the two "what plays" selections never look equally in
  charge. Clicking a section name MUST NOT clear the loop range or start
  marker — they remain the fallback for when focus exits (spec 014
  precedence: section focus → active loop range → pending start → whole song).
- **FR-008** (added 2026-12-23, user decision; amended same day): The ruler
  and sections gutter heads MUST carry row labels — "Bars" for the ruler row
  and "Sections" for the sections row ("Form" on form songs; was the cryptic
  "Seq") — and each head's clear `✕` cell MUST right-align into the same
  column as the lane M/S buttons, so no `✕` floats unlabeled at the far left
  of the head. Both heads carry their own `✕` cell (FR-007).
- **FR-009** (added 2026-12-23, user report): Visual clarity round —
  (a) block name and "N st" labels MUST NOT collide (the name's
  `line-height: 1` + `overflow: hidden` clipped descenders like "arp_pat"
  into the steps line); (b) the selected + Insert lane MUST highlight its
  whole track background with a neutral grey band (a dark shade of grey in
  the dark theme; token-derived color-mix so both themes adapt — amended
  same day after the user clarified the colour), not just the head outline;
  (c) selecting a lane MUST NOT stack two bottom-bar messages — the
  ephemeral "Ch N ready for + Insert" toast is removed (the head outline +
  lane tint show the selection), and the arrangement read-only reasons MUST
  state the implication plainly ("… — read-only on the grid") instead of
  jargon ("not a classic seq definition", "edit it in Monaco"), with the
  existing "Go to code" button as the action; (d) block pattern names MUST
  render in full — overflow is handled by the label's CSS ellipsis
  (overflow:hidden + text-overflow:ellipsis + max-width:100%), which truncates
  only when the name exceeds the block width and responds to zoom resizes,
  instead of JS pre-shortening (amended same day, user request). The lane
  highlight selector must also out-specify the bar-lines track rule so the
  band actually renders (bugfix, same day); (e) the block steps label MUST
  spell out "N steps" when the block is wide enough (≥56px) and keep "N st"
  otherwise — width-aware so it follows zoom; and the block name/steps labels
  MUST carry a surface-token text-shadow halo so they stay readable when tall
  contour bars rise behind them (same day, user report); (f) the tracker-open
  tether outline MUST be solid, not dashed — a dashed border exclusively means
  a linked copy, so the two indicators can no longer be confused (same day,
  user decision; this was the likely cause of the "melody_alt_pat looks
  linked" report — it was the tracker-open tether, not a linked marker).
- **FR-010** (added 2026-12-23, user report): The context menu's
  "Insert pattern after…" / "Replace with…" items MUST open the pattern
  picker as a second page of the same menu — a title, a "← Back" item, and
  the song's pattern names ("Replace with…" excludes the block's own
  pattern) — not a `<select>` in the distant bottom arrange bar. The old
  picker was easy to miss at the bottom of the window and was suppressed
  entirely on block/target mismatch while the menu item stayed enabled, so
  the item appeared to do nothing. Choosing a pattern MUST apply the edit
  to the right-clicked block and close the menu; "← Back" returns to the
  command page; Escape / outside-click closes the menu from either page.
  The menu caps its height so long pattern banks scroll.

### Non-goals

- Sequence page chrome and step editor (126 / 121).
- New grid interactions beyond the FR-005/FR-006 drag-drop fixes (amended
  2026-12-22; originally "New grid interactions").
- The Song-page side of section-role arranging (113/117/133).

## Success criteria

- **SC-001**: Side-by-side vs mockup 01 passes both themes at 1024/1920.
- **SC-002**: Channel-colour conformance test (118 T044) extended to grid
  lanes/blocks passes.
- **SC-003**: Existing pattern-grid jsdom/e2e tests pass unchanged.
- **SC-004** (added 2026-12-22): On a section/form song, a bank-pattern drop
  on a Sequence-page lane inserts into the role with exactly one undo;
  read-only lanes still refuse with reason + Go to code.
- **SC-005** (added 2026-12-22): Every lane shows trailing append space; a
  drop anywhere on a lane snaps to the nearest gap (end gap included).

## Assumptions

- `vocab-layout.css` classes are the single vocabulary; `styles.css` grid
  rules shrink to layout only after migration.
- **Pitch contour everywhere** (user decision 2026-12-28, recorded in spec 126
  decision 12): block `.notes` strips render a pitch contour (bar height =
  normalized pitch; drum tokens mid-height; rests gaps), matching the amended
  mockup vocabulary (`src/helpers.js` `block()`) and the shared
  `song-page-model.ts` contour source. The presence-only reading of the
  original mockup is superseded.

## Open questions

1. Should the grid show "used ×N" chips on blocks like the instrument list?
2. (added 2026-12-22, resolved same day) Drop rule: **snap to the nearest
   gap** — a drop anywhere on the lane inserts at the nearest inter-block
   gap, end gap included (user decision 2026-12-22). This replaces the
   `laneInsertIndex` midpoint rule and changes 117-shipped insertion
   behaviour; FR-006 carries the requirement.

## References

- `specs/global/mockups/src/vocab-layout.css` (lane/block/marker rules)
- `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
- `apps/desktop/src/renderer/src/lib/arrangement-drag.ts` (117 section-role exclusion comment)
- `apps/desktop/src/renderer/src/lib/desktop-arrangement-edits.ts` (`inspectArrangementTarget`)
- `packages/app-core/src/editor/section-form-writeback.ts` (section-role writeback)
- `apps/desktop/tests/channel-color-conformance.test.ts`
