---
title: "Song metadata editor (Desktop): view and edit song name / artist / description / tags"
id: 124
slug: "song-metadata-editor"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-14"
issue: "https://github.com/kadraman/beatbax/issues/295"
area: desktop
related:
  - "specs/complete/066-new-song-wizard/spec.md"
  - "packages/engine/src/parser/peggy/grammar.peggy (SongMetaStmt)"
  - "specs/global/mockups/02-song-page.html"
---

# Feature Specification: Song metadata editor (Desktop)

> **Status: draft.** Opened 2026-12-14 during the Desktop UX redesign review.
> Desktop app only. The `.bax` grammar already supports metadata; this feature
> adds the missing UI.

## Summary

Give the Desktop app a way to view and edit song metadata — `song name`,
`song artist`, `song description`, `song tags` — writing back to the
`SongMetaStmt` lines in the `.bax` source, one undoable edit per change.

## Problem

- The grammar parses `song <key> "<value>"` (`grammar.peggy` SongMetaStmt) and the
  New Song Wizard emits `name` / `artist` / `description` / `tags`, but after
  creation there is no UI to read or change them. The menu bar displays the
  file name, not `song name`.
- Metadata is invisible in Visual Mode, so users cannot see or maintain the
  title/artist of the song they are editing.

## User scenarios

### User Story 1 — See and edit metadata without Code mode (Priority: P1)

**Independent test**: open a song with `song name "A Trainer's Journey"` and
`artist` lines, switch to Visual Mode, and the metadata is visible; editing
the name in the UI rewrites the source line.

**Acceptance scenarios**:

1. **Given** a song with `song name "X"`, **When** the Song page (or app
   header) renders, **Then** "X" is displayed in a metadata field.
2. **Given** the metadata field, **When** the user edits it and commits,
   **Then** the `.bax` source has exactly one changed `song name` line and one
   undo step reverts it.
3. **Given** a song with no metadata lines, **When** the user types a name,
   **Then** a new `song name "..."` line is inserted after the header block.

### User Story 2 — All four keys supported (Priority: P2)

**Independent test**: `name`, `artist`, `description`, `tags` each round-trip
through the UI to the source and back.

## Requirements

### Functional requirements

- **FR-001**: The Desktop UI MUST show the current values of `song name`,
  `song artist`, `song description`, `song tags` parsed from the AST
  (`ast.metadata`), in a metadata panel on the Song page (per mockup 02 header
  area) and/or the app toolbar's document area.
- **FR-002**: Editing a field MUST write the corresponding `song <key> "<value>"`
  line via the existing source write-back path (one undoable edit); quoting
 /escaping MUST match the wizard's `quoteMetadataValue`.
- **FR-003**: Removing a value (empty field committed) MUST remove the line.
- **FR-004**: The menu-bar/title document label MUST prefer `song name` over
  the file basename when present.
- **FR-005**: No new grammar syntax; only the existing `SongMetaStmt` keys that
  the wizard writes (`name`, `artist`, `description`, `tags`) are exposed.

### Non-goals

- Arbitrary custom `song <key>` keys (out of scope; the grammar allows any
  identifier but the UI exposes the four wizard keys).
- Metadata editing in web-lite (deferred with 123).

## Success criteria

- **SC-001**: Round-trip test: set each field in the UI, reload source, parse,
  assert `ast.metadata` values match.
- **SC-002**: One undo per edit; e2e covers edit + undo.
- **SC-003**: Mockup for the metadata panel added to `specs/global/mockups/`
  and `mockups:check` green.

## Assumptions

- `ast.metadata` already carries the parsed values (used by exporters and the
  performance-mode title card, spec 018).
- Write-back reuses the bank-definition write-back helpers' pattern
  (`apps/desktop` source editing), not a new mechanism.

## Open questions

1. Metadata panel on the Song page vs a popover from the toolbar document
   name — pick during planning against mockup 02.
2. Should tags be a comma-separated text field or chip editor?

## References

- `packages/engine/src/parser/peggy/grammar.peggy` — SongMetaStmt
- `apps/desktop/src/renderer/src/components/shell/new-song-wizard.ts:296-302` — metadata lines written by the wizard
- `specs/features/018-performance-mode-video-recording/spec.md:157` — title card reads `ast.metadata.name`
- Mockups: `specs/global/mockups/02-song-page.html`
