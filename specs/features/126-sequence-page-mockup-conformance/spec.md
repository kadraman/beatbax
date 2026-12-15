---
title: "Sequence page mockup conformance (Desktop): mockup 01 lanes/blocks, drag-drop, context menu"
id: 126
slug: "sequence-page-mockup-conformance"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-15"
issue: "https://github.com/kadraman/beatbax/issues/297"
area: desktop
related:
  - "specs/features/119-sequence-view-editing/spec.md"
  - "specs/features/127-pattern-grid-mockup-conformance/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/"
  - "specs/complete/117-visual-composition-workspace/"
  - "specs/global/mockups/01-sequence-page.html, 04-context-menu-drag.html"
---

# Feature Specification: Sequence page mockup conformance (Desktop)

> **Status: draft.** Opened 2026-12-14. Fills in the TBD requirements of
> [119](../../119-sequence-view-editing/spec.md) from the mockup side.

## Summary

Restyle the Sequence page to shared mockup 01 — channel lanes with pattern
blocks (linked / selected / silence states), the docked step editor below
with its tether chip, a Pattern-only bank drawer, and the right-click context
menu per mockup 04. When opened from a Song role, show the section/role/sequence
context and a return path; Song itself assigns sequences to roles, while this
page edits the patterns inside them.

## Problem

- The Sequence page shows the Pattern Grid and step editor with ad-hoc styles,
  not the `vocab.css` lane/block vocabulary; drag-and-drop and context-menu
  actions (shipped in 113/117) are not presented per the mockups.

## User scenarios

### User Story 1 — Sequence page reads like mockup 01 (Priority: P1)

**Independent test**: open the Sequence page at 1024 and 1920, both themes;
side-by-side with `png/01-sequence-page-*.png` passes.

**Acceptance scenarios**:

1. **Given** channel lanes, **When** rendered, **Then** each lane has a lane head
   (chnum chip, name, M/S) and blocks use the vocab classes (channel-colour
   border/fill, note mini-strip, `linked` dashed, `silence` hatch,
   `selected` outline).
2. **Given** a block selected, **When** rendered, **Then** the step editor
   below shows the tether chip (Ch · seq · steps x–y) and the block's steps.
3. **Given** the ruler, **When** rendered, **Then** bar numbers sit above
   the lanes with a playhead line.
4. **Given** the Sequence page, **When** the bank drawer is open, **Then** it
   lists patterns only; the Sequence Bank is available on Song, whose role
   blocks represent sequences rather than their constituent patterns.
5. **Given** the Sequence page opened from a Song role, **When** rendered,
   **Then** its context identifies the Song section, role and sequence and
   provides a return action to Song.

### User Story 2 — Drag and context menu per mockups (Priority: P1)

**Independent test**: drag a pattern from the bank drawer onto a lane →
insertion marker shows at the drop position (mockup 04); right-click a block →
context menu with the 113/117 actions styled per mockup 04.

## Requirements

### Functional requirements

- **FR-001**: Sequence page lanes/blocks MUST use the `vocab.css` classes
  (`.lane`, `.lane-head`, `.block`, `.chnum`, markers) with channel colours
  from `@beatbax/ui-tokens/channel-meta.ts` only (FR-014).
- **FR-002**: Drag-from-bank MUST show the insertion marker and ghost block
  per mockup 04; refused drops get the `refuse` outline.
- **FR-003**: Right-click context menu MUST use the `.menu` vocabulary with
  the existing actions (insert / replace / move / clone-unique / delete /
  group-into-sequence) — one undo each (119 US3).
- **FR-004**: Step editor stays docked below the grid (119 decision 1); no
  split/trim/modifier popovers (119 decision 2).
- **FR-005**: Long-sequence window capping (118 FR-011, max 64 steps displayed)
  MUST keep its notice; the grid shows the whole song.
- **FR-006**: No behaviour change to selection, drag-drop, context-menu actions,
  undo, or write paths — rendering and presentation only.
- **FR-007**: The Sequence page MUST make clear that its channel lanes edit
  patterns within sequences. Its bank drawer MUST show patterns only. The
  Song page MUST present one sequence per role, label its Pattern source as
  creating a sequence on drop, and provide an **Edit sequence** path to this
  page with Song/section/role context and a return path. These presentation
  requirements MUST NOT alter `.bax` language semantics.

### Non-goals

- Pattern Grid cell internals (covered by 127).
- Step editor canvas conformance (covered by 121).
- New editing actions beyond 113/117.

## Success criteria

- **SC-001**: Side-by-side review vs mockups 01/04 passes at 1024/1920, both
  themes; recorded in the QA checklist.
- **SC-002**: Spec 119 requirements filled in from this work and 119 marked
  `specified`.
- **SC-003**: Existing grid/context-menu tests pass; channel-colour
  conformance test extended to lanes/blocks.

## Assumptions

- The Pattern Grid component (`features/pattern-grid/`) is the rendering home for
  lanes; 127 handles its internals, 126 handles page chrome + interactions.

## Open questions

1. Auto-focus step editor to the selected block on selection (119 OQ1)?

## References

- Mockups: `specs/global/mockups/01-sequence-page.html`, `04-context-menu-drag.html`
- `specs/features/119-sequence-view-editing/spec.md`
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`, `features/pattern-grid/DesktopPatternGrid.tsx`, `lib/arrangement-drag.ts`
