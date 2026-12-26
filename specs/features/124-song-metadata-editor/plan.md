# Implementation Plan: Song metadata editor (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-20 (rebase note 2026-12-26) | **Branch**: `feat/124-song-metadata-editor`

## Summary

Add a Song metadata panel to the Visual Song page showing `song name`,
`song artist`, `song description`, and `song tags` parsed from
`ast.metadata`, with an **Edit metadata** action that opens the four fields
**in place** and commits changes back to the `SongMetaStmt` source lines —
one undoable edit per changed field. The title bar and the app-bar file chip
prefer `song name` over the file basename (FR-004); the status bar stays
file-based. The panel stacks with 132's Song Settings panel in the Song page
overview: metadata on top, settings directly below, one shared in-place
pattern so the Song view stays uncluttered.

## Rebase note (2026-12-26) — 133 shipped (PR #322)

Spec 133 shipped 2026-12-26 with the Song page restyle, including the
UX-review amendments (flat blocks, full width). Already live and reused by
this spec — do not re-style:

- Read-only Metadata panel in `DesktopSongPage.tsx:414-429`:
  `bb-song-page__overview` → `bb-song-page__metadata-panel` →
  `bb-song-page__panel-heading` (`bb-song-page__label` "Metadata") →
  `bb-song-page__metadata-fields` (Name/Artist/Tags via `data-metadata-value`)
  + `bb-song-page__metadata-description` (full-width wrapping Description).
  Values from `ast.metadata` (lines 401-405). Display only (133 decision 6 /
  T012).
- Shared edit-form CSS already shipped in `styles.css:368-410`:
  `.bb-song-page__metadata-form` (3-column grid, line 409) and
  `.bb-song-page__settings-form` (line 410), plus the flat panel/label/value
  rules (133 amendment 3: no borders, 11px bold bright block headers, 9px
  semibold muted labels stacked above 13px primary values, full width).

Scope after rebase: the **Edit metadata** action + in-place form markup on
the shipped panel (using the shipped `bb-song-page__*` classes), the app-core
write-back helper, FR-004 labels, and tests. Class names mentioned below
(`.song-metadata` card, `.song-settings`, `.song-form-actions`) are
superseded by the shipped `bb-song-page__*` vocabulary — map to the shipped
classes during implementation; add only what is missing (e.g. form actions
row, focus states), token-only.

## Resolved decisions (2026-12-20)

1. **In-place editing, not a dialog** (resolves spec pending decision 1,
   together with 132): mockup 02 draws both the metadata panel and the Song
   Settings panel as read-only summary + in-place form toggle; 132 FR-001
   mandates in-place for settings; 133 FR-004 requires both panels to render
   per mockup 02. One consistent pattern for 124 and 132 — a modal would hide
   the arrangement context and duplicate the pattern. Each panel shows a
   compact summary with a single **Edit** button that swaps to the form in
   place, with **Save changes** / **Cancel**; focus returns to the Edit button
   after either.
2. **Ordering: 124 lands after 133** (Song page restyle, rendering-only). 133
   draws the panel slot per mockup 02; 124 fills it with behavior. No
   duplicate styling pass.
3. **FR-004 scope**: window title bar + app-bar toolbar `.file` chip prefer
   `song name` when present, falling back to the file basename. Status bar
   document name/path is unchanged.
4. Tags use the wizard's comma-separated input + `normalizeTags`
   normalization (spec resolved decision 1); quoting via `JSON.stringify`
   (wizard's `quoteMetadataValue`).

## Alignment with spec 132 (Song view must not get busy)

- Both specs share one layout: in `.song-overview`, the **Song metadata**
  card sits directly above the **Song settings** card (132 FR-001: "directly
  below Song Metadata"). Shared card/heading/summary/form CSS lives with the
  Song page styles so 124 and 132 render identically-styled panels; each owns
  only its own fields and write-back.
- Read mode is compact: metadata shows Name / Artist / Tags on one grid row
  plus a wrapping full-length Description; settings shows a one-line summary.
  Editing is the only state that expands a form, and only one panel should be
  in edit mode at a time (opening one closes the other).
- All four metadata keys are always present in the edit form (empty when the
  song has no such line), so any value can be added or amended; committing an
  empty field removes its line (FR-003).

## Technical context

- **Write-back**: new `packages/app-core/src/editor/song-metadata-writeback.ts`
  (mirrors `bank-definition-writeback.ts`): `upsertSongMeta(source, key, value)`
  and `removeSongMeta(source, key)` operating on the `song <key> "<value>"`
  line. Quoting = `JSON.stringify`; tags normalized like the wizard. Insert
  position for a missing key: inside the metadata block if one exists, else
  immediately after the leading header block (comment + `chip`/`bpm`/…
  directives) — exactly where the New Song Wizard emits metadata lines, so
  hand-written and wizard-generated songs converge.
- **Song page**: `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
  already parses the source (`parseQuiet` → AST with `ast.metadata`) and owns
  the write path (`onApplySource(next, prev)` → `applyUndoableReplace` in
  `desktop-workspace.ts`, one undoable Monaco edit). Add panel state
  (display/edit), the four labelled fields (description = multiline
  `resize: vertical` textarea, read view `pre-wrap`), and per-field commit on
  save: each changed field = one `onApplySource` call = one undo step
  (FR-006/SC-002). Cancel discards the draft and returns to the summary.
- **FR-004 labels**: title bar + app-bar `.file` chip read
  `ast.metadata.name ?? basename`; updated on `parse:success` /
  `song:loaded`. Status bar untouched.
- **Packages / surfaces**: `packages/app-core` (write-back helper + unit
  tests), `apps/desktop` (Song page panel, label wiring, jsdom tests, e2e).
- **Testing**: Jest unit tests for the write-back helper (upsert existing /
  insert new / remove / quoting / tag normalization / insertion point);
  `apps/desktop/tests/desktop-song-page.test.ts` extended (panel renders
  `ast.metadata`, edit/save/cancel, empty-commit removes line, one undo per
  field); e2e round-trip + undo (SC-001/SC-002); `npm test` incl.
  `mockups:check` (SC-003 — mockup 02 already carries the `metadata-edit`
  capture).
- **Client profile**: desktop-full. Web-lite is a non-goal (123).

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — only existing `SongMetaStmt`
      keys (`name`/`artist`/`description`/`tags`); grammar untouched
- [x] AST / ISM / scheduler / expansion impact identified — none; reads
      `ast.metadata`, writes source lines through the existing undoable path
- [x] Plugins remain isolated; core gains no plugin dependencies — N/A
- [x] Determinism and compatibility preserved — quoting/normalization match
      the wizard exactly (`JSON.stringify`, comma-split/trim/join);
      one undo step per changed field
- [x] Tests planned — SC-001 round-trip, SC-002 undo e2e, SC-003 mockups:check

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/song-metadata-writeback.ts   upsert/remove helpers + exports
packages/app-core/tests/song-metadata-writeback.test.ts   unit tests
apps/desktop/src/renderer/src/features/song-page/
  DesktopSongPage.tsx                                      metadata panel (display/edit, save/cancel)
  song-page CSS (with 133)                                 .song-metadata card shared with .song-settings
apps/desktop/src/renderer/src/lib/desktop-workspace.ts     label wiring (title/app-bar chip), if not already routed
apps/desktop/tests/desktop-song-page.test.ts               panel jsdom tests
apps/desktop/tests/e2e/…                                  round-trip + undo spec
```

## Verification mapping

- **SC-001**: e2e/unit round-trip — set each field in the UI, reparse, assert
  `ast.metadata` matches.
- **SC-002**: e2e edit + undo — one undo step per changed field.
- **SC-003**: `npm run mockups:check` stays green (mockup 02 `metadata-edit`
  capture already committed).
