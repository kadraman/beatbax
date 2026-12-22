---
title: "Sequence page mockup conformance (Desktop): mockup 01 lanes/blocks, drag-drop, context menu, editing contract"
id: 126
slug: "sequence-page-mockup-conformance"
status: complete
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-22"
issue: "https://github.com/kadraman/beatbax/issues/297"
area: desktop
related:
  - "specs/archive/119-sequence-view-editing/spec.md (absorbed into this spec 2026-12-21)"
  - "specs/features/127-pattern-grid-mockup-conformance/spec.md"
  - "specs/features/133-song-page-mockup-conformance/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/"
  - "specs/complete/117-visual-composition-workspace/"
  - "specs/complete/118-visual-groovebox-controls/ (FR-011 window cap, FR-014 channel colours)"
  - "specs/global/mockups/01-sequence-page.html, 04-context-menu-drag.html"
---

# Feature Specification: Sequence page mockup conformance (Desktop)

> **Status: complete.** Shipped in #315 (2026-12-22). Opened 2026-12-14.
> **Absorbed spec 119 on 2026-12-21**: 119's editing contract (one undo per
> block action, bounded step-editor window, auto-focus tether, no new editing
> actions) was folded into this spec and 119 is archived as superseded. The
> Sequence page's job versus the Pattern page (119 US1) is presented here and
> on Pattern (120) / Song (133).

## Summary

Restyle the Sequence page to shared mockup 01 — channel lanes with pattern
blocks (linked / selected / silence states), the docked step editor below
with its tether chip, a Pattern-only bank drawer, a grid-tools row with
interactive Follow/Zoom chips, and the right-click context menu per mockup 04.
When opened from a Song role, show the section/role/sequence context and a
return path; Song itself assigns sequences to roles (the Song side is owned
by 133), while this page edits the patterns inside them. Editing semantics
stay exactly as 113/117/118 shipped: one undoable `.bax` edit per block
action, the 64-step display cap with its notice, and auto-focus of the
step-editor window on block selection.

## Problem

- The Sequence page shows the Pattern Grid and step editor with ad-hoc styles
  (`bb-pgrid__*` classes and inline styles), not the `vocab.css` lane/block
  vocabulary; drag-and-drop and context-menu actions (shipped in 113/117) are
  not presented per the mockups.
- Spec 119's requirements were TBD pending this conformance work; this spec
  now carries them (absorption recorded 2026-12-21).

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
   lists patterns only (the drawer already switches focus per page via
   `bankFocusForPage`); the Sequence Bank is available on Song, whose role
   blocks represent sequences rather than their constituent patterns.
5. **Given** the Sequence page opened from a Song role, **When** rendered,
   **Then** its context bar identifies the Song section, role and sequence
   ("Opened from Song" trail) and provides a return action to Song.
6. **Given** the grid-tools row, **When** rendered, **Then** it shows the
   Banks toggle, the "Patterns within the selected sequence" label, a Follow
   chip that reflects and toggles the existing auto-follow setting, and the
   Zoom chip presenting the existing zoom control (modes + steppers) per
   mockup 01 (FR-008).

### User Story 2 — Drag and context menu per mockups (Priority: P1)

**Independent test**: drag a pattern from the bank drawer onto a lane →
insertion marker shows at the drop position (rendered by 127; drag source,
drop targeting and refuse presentation owned here); right-click a block →
context menu with the 113/117 actions styled per mockup 04; a drop on a
read-only (`cat()`) lane is refused with the reason and a Go to code action.

### User Story 3 — Editing contract holds after the restyle (Priority: P1)

(absorbed from 119 US2/US3)

**Independent test**: with a 128-step block selected, the grid shows the whole
song (existing zoom/auto-follow), the docked step editor shows a bounded
window (≤ 64 steps) with the FR-011 notice, and every block action —
insert / replace / move / clone-unique / delete / group-into-sequence, from
the context menu and the keyboard path — produces exactly one undoable `.bax`
edit. Selecting a block auto-focuses the step-editor window to it.

## Requirements

### Functional requirements

- **FR-001**: Sequence page lanes/blocks MUST use the `vocab.css` vocabulary
  (`.lane`, `.lane-head`, `.block`, `.chnum`, markers) mirrored as app
  `bb-pgrid__*` classes in `apps/desktop/src/renderer/src/styles.css`, with
  `vocab.css` values as the reference (121 precedent — the app never links
  the generated mockup stylesheet), and channel colours from
  `@beatbax/ui-tokens/channel-meta.ts` only (118 FR-014). Lane/block
  rendering inside the grid is owned by 127; this spec owns the page chrome
  around it.
- **FR-002**: Drag-from-bank: this spec owns the bank-drawer drag source, drop
  targeting between blocks (drops insert, never replace), and the refused-drop
  presentation (`refuse` outline + reason tooltip with a Go to code action,
  mockup 04 panel 4). The insertion marker and drag ghost rendering inside
  the grid is owned by 127 (its FR-003) — ownership split recorded
  2026-12-21 (decision 7).
- **FR-003**: Right-click context menu MUST use the `.menu` vocabulary with
  the existing actions (insert / replace / move / clone-unique / delete /
  group-into-sequence) — one undo each (US3).
- **FR-004**: Step editor stays docked below the grid (decision 2); no
  split/trim/modifier popovers (decision 3).
- **FR-005**: Long-sequence window capping (118 FR-011, max 64 steps displayed)
  MUST keep its notice; the grid shows the whole song.
- **FR-006**: No behaviour change to selection, drag-drop actions,
  context-menu actions, undo, or write paths — rendering and presentation
  only. The FR-008 view-state chips wire to already-existing behavior and are
  not editing behavior.
- **FR-007**: The Sequence page MUST make clear that its channel lanes edit
  patterns within sequences. Its bank drawer MUST show patterns only, presented
  per mockup 01 (search, chip groups, used ×N / Unused / silence tags, pitch
  -contour mini strips — decision 12). When opened from a Song role, the page
  MUST show the Song/section/role/sequence context bar with a return action to
  Song (mockup 01 "Opened from Song"); the open-with-context trigger API is
  landed here (decision 9). The Song-page side — one sequence per role,
  wrapper-only Pattern source label, the **Edit sequence** button that calls
  that API — is owned by 133 (its FR-002/FR-003) and MUST NOT be re-specified
  here. These presentation requirements MUST NOT alter `.bax` language
  semantics.
- **FR-008**: The grid-tools row MUST present the Banks toggle, the
  "Patterns within the selected sequence" label, and Follow/Zoom chips per
  mockup 01. The Follow chip toggles the existing `settingPatternGridAutoFollow`
  setting (new wiring — today it is exposed only in Settings). The Zoom chip
  is the existing `bb-pgrid__zoom-actions` toolbar (− / Auto / Fit / +, with
  Ctrl/Cmd+scroll wheel zoom) relocated into the grid-tools row and presented
  as the mockup's "Zoom: \<mode\>" chip — a restyle, not a new control
  (decision 6). No new zoom or follow behavior is introduced.
- **FR-009**: Selecting a block MUST auto-focus the docked step-editor window
  to that block (current behavior preserved; decision 1). No additional
  "focus selected block" affordance beyond the tether chip (decision 5).

### Non-goals

- Pattern Grid cell internals (covered by 127).
- Step editor canvas conformance (covered by 121, shipped).
- Song-page presentation (covered by 133).
- New editing actions beyond 113/117 (decision 3).
- New overview/mini-map UI for long sequences (decision 4).
- FM-1 device layout (spec'd in the FM-1 repository; decision 8).

## Decisions

Recorded 2026-12-21, absorbing 119's 2026-12-11 decisions and the
2026-12-21 review:

1. **Auto-focus tether kept**: selecting a block auto-focuses the step-editor
   window to it (current behavior; resolves 119 OQ1).
2. **Step editor stays docked** below the Pattern Grid (119 decision 1).
3. **No split-at-playhead / trim-to-window / per-block modifier popover** —
   the context menu covers the actions users need (119 decision 2).
4. **Long-sequence usability = verify + polish only**: existing grid zoom
   (auto/fit/manual), auto-follow, and the 64-step editor cap satisfy 119 US2;
   no new overview/mini-map UI (120 decision 2 likewise keeps the Pattern
   page free of one).
5. **No "focus selected block" affordance** beyond the tether chip in the
   editor header (resolves 119 OQ2).
6. **Follow/Zoom chips are interactive**, wired to existing state: the Follow
   chip toggles `settingPatternGridAutoFollow`; the Zoom chip is the existing
   `bb-pgrid__zoom-actions` toolbar (− / Auto / Fit / +) relocated and
   restyled as the mockup's "Zoom: \<mode\>" chip — not a parallel new
   control (decided 2026-12-21; revised same day after code review found the
   existing toolbar at `DesktopPatternGrid.tsx` ~1930-1968).
7. **Drag presentation split with 127**: insertion marker / drag ghost
   rendering inside the grid → 127; bank-drawer drag source, drop targeting,
   refused-drop reason tooltip → 126 (decided 2026-12-21).
8. **FM-1 screen layout out of scope** (119 decision 3).
9. **Context-bar trigger is API-first**: 126 lands
   `openSequenceWithContext(...)` plus the return-path wiring in
   `lib/desktop-workspace.ts`, tested through that API; 133's Edit-sequence
   button becomes a thin caller. No temporary dev entry (constitution II).
   Resolves open question 1; 126 lands before 133 (decided 2026-12-21).
10. **Mockup-04 menu entries without an existing action are QA gap notes**,
    not new actions: "Group into sequence" is recorded as not applicable on
    this page (blocks here already live inside a sequence; the action lives
    on Song for grouping patterns into a wrapper); "Swap with next" as a gap
    (move left/right already cover reordering), follow-up only if QA asks
    (decision 3's revisit clause). Copy / Paste after are surfaced from the
    existing clipboard path (decided 2026-12-21).
11. **126 lands the shared bank-drawer restyle first**: the drawer class names
    defined with this spec are the contract that 131 (new bank content) and
    133 (Song focus) rebase onto; 126's drawer diff stays presentation-only
    (decided 2026-12-21).
12. **Pitch contour everywhere** (user decision 2026-12-28, amending the
    mockup vocabulary): the mini-strips on bank items and the `.notes` strips
    on grid blocks render a **pitch contour** — bar height encodes the note's
    pitch normalized within the strip's own range; unpitched hits (drum
    instrument tokens) sit at a flat mid height; rests and sustains are gaps —
    the same contour contract the Song-page clips already ship
    (`song-page-model.ts` `rawContour`/`downsample`, now exported as the
    shared source). The mockup source (`src/helpers.js` `mini()`/`block()`,
    `src/vocab-layout.css` `.mini`) was amended and regenerated in the same
    change, so mockup 01/04 side-by-side reviews stay authoritative; 127's
    grid-block `.notes` strips implement the same contract when it lands.

## Success criteria

- **SC-001**: Side-by-side review vs mockups 01/04 passes at 1024/1920, both
  themes; recorded in the QA checklist (`docs/qa/visual-composition-workspace.md`).
- **SC-002**: Editing contract holds (US3): one undoable `.bax` edit per block
  action via menu and keyboard paths; the 64-step cap notice intact on long
  selections; auto-focus tether intact.
- **SC-003**: Existing grid/context-menu/tracker tests pass; channel-colour
  conformance test extended to lanes/blocks (with 127).
- **SC-004**: Follow/Zoom chips reflect and toggle the existing setting and
  zoom mode (FR-008).

## Assumptions

- The Pattern Grid component (`features/pattern-grid/DesktopPatternGrid.tsx`)
  is the rendering home for lanes; 127 handles its internals, 126 handles page
  chrome + interactions. Both touch `apps/desktop/src/renderer/src/styles.css`;
  the shared `bb-pgrid` vocabulary section lands once (coordinate, decision 7
  companion).
- The bank drawer already switches focus per page (`bankFocusForPage` in
  `@beatbax/app-core/utils/visual-page`): Song lists sequences, Sequence and
  Pattern list patterns. 126 restyles the presentation; no model change.
- The step editor on the Sequence page is the docked tracker panel
  (`features/tracker/DesktopTrackerPanel.tsx`, host `#bb-tracker-panel-host`),
  restyled by 121; 126 keeps its behavior and verifies the tether chip.

## Open questions

None — open question 1 (context-bar trigger) was resolved 2026-12-21 as
decision 9 (API-first; 126 lands before 133).

## References

- Mockups: `specs/global/mockups/01-sequence-page.html`, `04-context-menu-drag.html`
- `specs/archive/119-sequence-view-editing/spec.md` (absorbed)
- `specs/features/127-pattern-grid-mockup-conformance/spec.md`
- `specs/features/133-song-page-mockup-conformance/spec.md`
- `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
- `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx`
- `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`
- `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`,
  `lib/arrangement-drag.ts`, `lib/desktop-arrangement-edits.ts`
- `apps/desktop/src/renderer/src/styles.css`
