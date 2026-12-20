# Tasks: Song metadata editor (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: land after 133 (Song page restyle) — the panel slot and
shared card styles come from mockup 02's layout. Coordinate with 132 so both
panels use the same in-place summary/form pattern and never edit simultaneously.

## Phase 0: Write-back helper in app-core

- [ ] T001 [US1] New `packages/app-core/src/editor/song-metadata-writeback.ts`: `upsertSongMeta(source, key, value)` / `removeSongMeta(source, key)` for keys `name|artist|description|tags`; quoting via `JSON.stringify` (wizard `quoteMetadataValue`), tags normalized via the wizard's comma-split/trim/`', '`-join; insert missing lines inside the existing metadata block or right after the leading header block (wizard position); export from `packages/app-core/src/editor/index.ts`.
- [ ] T002 [US1][US2] `packages/app-core/tests/song-metadata-writeback.test.ts`: upsert existing line in place; insert new key (header-block position); remove line; empty-value removal; quoting/escaping of quotes+newlines; tag normalization; no-op when value unchanged.

**Checkpoint**: helper round-trips all four keys against the real parser (`ast.metadata`).

## Phase 1: Song page metadata panel (after 133)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`: metadata panel in the overview slot 133 renders — read view shows Name / Artist / Tags + wrapping full Description from `ast.metadata` (empty state: muted "not set" per field); **Edit metadata** button swaps to the in-place form (all four fields always present, empty when absent).
- [ ] T011 [US1] Same file: form fields per mockup 02 — Name/Artist/Tags single-line inputs, Tags labelled comma-separated; Description multiline textarea (`resize: vertical`, min height ~96px); **Save changes** commits each *changed* field via `onApplySource` (one undoable edit per field, FR-006/SC-002); **Cancel** discards and returns to the summary; focus returns to **Edit metadata** after both. Opening this panel closes 132's settings form and vice versa.
- [ ] T012 [US1] Same file + song-page CSS (shared with 133/132): `.song-metadata` card, heading + Edit button, summary grid, hidden form, `.song-form-actions` row, `pre-wrap` description read view — token-only, identical pattern to `.song-settings` so the Song view stays uncluttered.
- [ ] T013 [US1] FR-003/US1.5: saving an emptied field removes its `song <key>` line via `removeSongMeta`; saving a previously-absent key inserts it at the wizard position.

**Checkpoint**: panel matches mockup 02 view + `metadata-edit` states; all four keys can be added/amended/removed.

## Phase 2: Document label (FR-004) + tests

- [ ] T020 [P] Title bar + app-bar `.file` chip: prefer `ast.metadata.name` over the file basename, updated on `parse:success` / `song:loaded`, basename fallback; status bar document name/path untouched. (Locate current label wiring in `apps/desktop/src/renderer/src/lib/desktop-menu-bar.ts` / toolbar / main-process title.)
- [ ] T021 `apps/desktop/tests/desktop-song-page.test.ts`: extend — panel renders `ast.metadata` values; Edit opens all four fields; Save calls `onApplySource` once per changed field with correctly quoted lines; empty commit removes the line; Cancel discards; one undo per field; focus return.
- [ ] T022 e2e (extend the Song-page spec): round-trip each field → reparse → `ast.metadata` matches (SC-001); edit + one undo reverts exactly one field (SC-002); title/app-bar label shows `song name`, falls back to basename.
- [ ] T023 Run `npm test` (incl. `mockups:check` — SC-003; mockup 02 `metadata-edit` capture already exists) and the Song-page e2e.

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [ ] T900 Mark 124's pending decision 1 resolved in `spec.md` (in-place, decided with 132); move folder to `specs/complete/124-song-metadata-editor/` and update `specs/STATUS.md` when shipped.
