---
title: "Song page compact overview (Desktop): collapsible Metadata/Settings summary bar"
id: 140
slug: "song-page-compact-overview"
status: complete
authors:
  - "kadraman"
created: "2026-12-29"
updated: "2026-12-29"
issue: "https://github.com/kadraman/beatbax/issues/329"
area: desktop
related:
  - "specs/complete/133-song-page-mockup-conformance/spec.md"
  - "specs/complete/124-song-metadata-editor/spec.md"
  - "specs/complete/132-song-level-directive-settings/spec.md"
  - "specs/global/mockups/02-song-page.html"
---

# Feature Specification: Song page compact overview (Desktop)

> **Status: complete** (shipped in #330). Opened 2026-12-29 from maintainer UX
> review. The Metadata and Settings panels (shipped in 133, editable via
> 124/132) occupied significant vertical space at the top of the Song page,
> pushing the primary content — Sections, Form, Channels — below the fold.
> This spec introduced a compact summary bar with a collapsible detail area so
> arrangement content leads the page. Presentation only; no `.bax` syntax, AST,
> or write-back changes.

## Summary

Replace the always-expanded Metadata and Settings panels at the top of the
Song page with a **compact summary bar** that shows key song information
at a glance (song name, tempo, chip, scale) and a **chevron toggle** that
expands/collapses the full Metadata and Settings panels below it. The
primary arrangement content — Sections, Form, Channels — moves directly
below the summary bar, leading the page. Collapse state persists across
sessions via localStorage.

## Problem

- The Song page renders Metadata (3-column grid + full-width description)
  and Settings (flex-wrap summary) as always-expanded blocks above Sections,
  Form, and Channels (spec 133 decision 6, mockup 02).
- A multi-line song description alone can push Sections below the fold at
  1024×700 — the minimum supported window size.
- When either panel enters edit mode (124/132 in-place forms), the expanded
  form pushes arrangement content even further down.
- Spec 133's intent was "overview + navigation" with Sections/Form/Channels
  as primary; the current layout inverts that priority.

## User scenarios

### User Story 1 — Glanceable song identity without scrolling (Priority: P1)

**Why this priority**: The song name, tempo, chip, and scale are the most
frequently referenced properties when arranging. They must be visible
without scrolling at any supported window size.

**Independent test**: Open any song at 1024×700. The summary bar shows
song name, tempo, chip, and scale (or "not set"). Sections are visible
without scrolling.

**Acceptance scenarios**:

1. **Given** a song with metadata and settings, **When** the Song page
   opens, **Then** a single compact row shows: song name (or "Untitled"),
   tempo (e.g. "150 BPM"), chip (e.g. "gameboy"), and scale (e.g. "C major"
   or "none").
2. **Given** the summary bar, **When** the window is at minimum width
   (1024px), **Then** all summary items remain visible (truncation with
   ellipsis for long song names, never wrapping to a second row).
3. **Given** a classic song without sections, **When** the Song page opens,
   **Then** the summary bar still renders above the classic empty state.

### User Story 2 — Expand/collapse full Metadata and Settings (Priority: P1)

**Why this priority**: Full metadata (artist, tags, description) and
settings (steps per bar, region, scale enforcement) must remain accessible
without permanent screen real estate.

**Independent test**: Click the chevron on the summary bar; the full
Metadata and Settings panels expand below the bar. Click again; they
collapse. Reload the page; the last state persists.

**Acceptance scenarios**:

1. **Given** the collapsed summary bar, **When** the user clicks the
   chevron, **Then** the full Metadata panel (Name, Artist, Tags,
   Description) and Settings panel (Tempo, Steps per bar, Scale, Chip,
   Region) expand below the summary bar, above Sections.
2. **Given** the expanded panels, **When** the user clicks the chevron
   again, **Then** the panels collapse and only the summary bar remains.
3. **Given** a collapsed/expanded state, **When** the page is reloaded,
   **Then** the last state is restored from localStorage.
4. **Given** the expanded panels, **When** the user clicks **Edit** on
   either panel, **Then** the existing in-place edit form from 124/132
   opens within the expanded area (no change to edit behavior).

### User Story 3 — Arrangement content leads the page (Priority: P1)

**Why this priority**: Sections, Form, and Channels are the primary work
surface. They must appear immediately below the summary bar when collapsed.

**Independent test**: With panels collapsed, the vertical order is:
summary bar → Sections → Form → Channels. No metadata or settings fields
are visible between the summary bar and Sections.

**Acceptance scenarios**:

1. **Given** the collapsed state, **When** the Song page renders, **Then**
   Sections appears directly below the summary bar with no intervening
   metadata or settings content.
2. **Given** the expanded state, **When** the Song page renders, **Then**
   the order is: summary bar → Metadata → Settings → Sections → Form →
   Channels.

### Edge cases

- **Long song names**: Truncate with ellipsis in the summary bar; full name
  visible in the expanded Metadata panel and via tooltip on hover.
- **Missing metadata**: Show "Untitled" for missing name, omit missing
  fields from the summary bar rather than showing "not set" for each.
- **No scale declared**: Show "none" in the summary bar, styled like the
  other values (maintainer UX review 2026-12-29: the original muted
  "no scale" treatment looked inconsistent next to the other entries;
  "none" matches the "— none —" vocabulary of the page's instrument
  dropdowns).
- **Classic songs**: Summary bar renders above the classic empty state;
  chevron still expands Metadata/Settings below the bar.
- **Edit mode active when collapsing**: If a panel is in edit mode and the
  user collapses, the edit draft is discarded (same as clicking Cancel).

## Requirements

### Functional requirements

- **FR-001**: The Song page MUST render a compact summary bar at the top
  containing: song name (truncated with ellipsis if long), tempo (BPM),
  chip name, and scale (root + mode, or "none" when undeclared).
- **FR-002**: The summary bar MUST include a chevron toggle button that
  expands/collapses the full Metadata and Settings panels.
- **FR-003**: When collapsed (default), the vertical order MUST be:
  summary bar → Sections → Form → Channels. No metadata or settings
  detail fields are visible.
- **FR-004**: When expanded, the vertical order MUST be: summary bar →
  Metadata panel → Settings panel → Sections → Form → Channels.
- **FR-005**: The expanded Metadata and Settings panels MUST retain the
  existing read view and **Edit** buttons from specs 133/124/132. The
  in-place edit forms MUST open within the expanded area unchanged.
- **FR-006**: The collapse state MUST persist in localStorage
  (key: `beatbax:song-page:overview-expanded`) and be restored on page
  load. Default is collapsed.
- **FR-007**: The summary bar MUST NOT wrap to multiple rows at any
  supported width (1024px minimum). Long values truncate with ellipsis.
- **FR-008**: If a panel is in edit mode when the user collapses the
  overview, the edit draft MUST be discarded (equivalent to Cancel).
- **FR-009**: The summary bar and chevron MUST be keyboard accessible
  (chevron is a button, Enter/Space toggles, focus ring visible).
- **FR-010**: This feature MUST NOT change `.bax` syntax, AST, ISM,
  scheduler, write-back helpers, or edit form behavior. Presentation only.

### Non-goals

- Changing what fields are editable or how edit forms work (owned by
  124/132).
- Moving Metadata/Settings to a different page or modal.
- Changing the Sections, Form, or Channels layout (owned by 133/138/139).
- Web-lite changes (desktop-full only; web-lite alignment is spec 123).

## Success criteria

- **SC-001**: At 1024×700 with panels collapsed, Sections are visible
  without scrolling for a song with a multi-line description.
- **SC-002**: Expand/collapse toggle works via mouse and keyboard; state
  persists across page reloads.
- **SC-003**: All existing 124/132 edit tests pass unchanged (edit forms
  work identically within the expanded area).
- **SC-004**: Mockup 02 updated with collapsed and expanded variants;
  `mockups:check` green.
- **SC-005**: All existing Song page tests pass; new tests cover the
  summary bar content, toggle behavior, and localStorage persistence.

## Assumptions

- The existing Metadata and Settings panel components (read view + edit
  form) from 133/124/132 can be reused inside the collapsible area without
  modification.
- localStorage is available in the desktop renderer (already used for
  other UI state per spec 122).
- The summary bar fields (name, tempo, chip, scale) are already projected
  in `song-page-model.ts` or directly from the AST.

## Decisions (open questions resolved at ship time)

1. **Summary bar fields**: kept minimal — name, tempo, chip, scale. Tempo is
   omitted when no `bpm` directive exists rather than shown as "not set";
   an undeclared scale shows "none" with standard value styling (maintainer
   UX review amended the original muted "no scale").
2. **Chevron placement**: right edge of the summary bar (`margin-left: auto`),
   as proposed.
3. **Default state**: collapsed on first run, and the last state is remembered
   via localStorage (`beatbax:song-page:overview-expanded`) — both proposed
   behaviors combined.

## References

- Mockups: `specs/global/mockups/02-song-page.html` (updated with collapsed
  and expanded variants, T001)
- `specs/complete/133-song-page-mockup-conformance/spec.md` (decision 6:
  Metadata/Settings panels)
- `specs/complete/124-song-metadata-editor/spec.md` (metadata edit form)
- `specs/complete/132-song-level-directive-settings/spec.md` (settings
  edit form)
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
- `apps/desktop/src/renderer/src/styles.css` (`.bb-song-page__overview`)
