# Tasks: Song metadata editor (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: land after 133 (Song page restyle) — the panel slot and
shared card styles come from mockup 02's layout. Coordinate with 132 so both
panels use the same in-place summary/form pattern and never edit simultaneously.

**Rebase note (2026-12-26)**: 133 shipped in PR #322. The read-only Metadata
panel is already live (`DesktopSongPage.tsx:414-429` —
`bb-song-page__metadata-panel`, `bb-song-page__metadata-fields`,
`data-metadata-value` spans, `bb-song-page__metadata-description`), and the
shared edit-form CSS is already in `styles.css:368-410`
(`.bb-song-page__metadata-form` line 409, `.bb-song-page__settings-form`
line 410; flat style per 133 amendment 3). Tasks below are amended to build
on the shipped markup/classes; stale pre-133 class names (`.song-metadata`,
`.song-settings`, `.song-form-actions`) are superseded by the shipped
`bb-song-page__*` vocabulary.

## Phase 0: Write-back helper in app-core

- [ ] T001 [US1] New `packages/app-core/src/editor/song-metadata-writeback.ts`: `upsertSongMeta(source, key, value)` / `removeSongMeta(source, key)` for keys `name|artist|description|tags`; quoting via `JSON.stringify` (wizard `quoteMetadataValue`), tags normalized via the wizard's comma-split/trim/`', '`-join; insert missing lines inside the existing metadata block or right after the leading header block (wizard position); export from `packages/app-core/src/editor/index.ts`.
- [ ] T002 [US1][US2] `packages/app-core/tests/song-metadata-writeback.test.ts`: upsert existing line in place; insert new key (header-block position); remove line; empty-value removal; quoting/escaping of quotes+newlines; tag normalization; no-op when value unchanged.

**Checkpoint**: helper round-trips all four keys against the real parser (`ast.metadata`).

## Phase 1: Song page metadata editing (builds on the shipped 133 panel)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`: add the **Edit metadata** button to the shipped `bb-song-page__metadata-panel` heading (`bb-song-page__panel-heading`, next to the `bb-song-page__label` "Metadata") and the in-place form using the shipped `.bb-song-page__metadata-form` grid (styles.css:409) — all four fields always present, empty when absent. The read view (Name / Artist / Tags + wrapping full Description from `ast.metadata`) is already shipped by 133 T012 — do not rebuild it; empty state: muted "not set" per field where not already handled.
- [ ] T011 [US1] Same file: form fields per mockup 02 — Name/Artist/Tags single-line inputs, Tags labelled comma-separated; Description multiline textarea (`resize: vertical`, min height ~96px); **Save changes** commits each *changed* field via `onApplySource` (one undoable edit per field, FR-006/SC-002); **Cancel** discards and returns to the summary; focus returns to **Edit metadata** after both. Opening this panel closes 132's settings form and vice versa.
- [ ] T012 [US1] Same file + song-page CSS: extend the shipped `bb-song-page__*` vocabulary only where missing (form actions row, Edit-button focus/hover states, hidden-form toggle) — token-only, flat style per 133 amendment 3 (no borders, 11px bold bright headers, 9px semibold muted labels above 13px values, full width); identical pattern to the shipped `bb-song-page__settings-panel` so the Song view stays uncluttered. Do not re-style the shipped read view.
- [ ] T013 [US1] FR-003/US1.5: saving an emptied field removes its `song <key>` line via `removeSongMeta`; saving a previously-absent key inserts it at the wizard position.

**Checkpoint**: panel matches mockup 02 view + `metadata-edit` states; all four keys can be added/amended/removed.

## Phase 2: Document label (FR-004) + tests

- [ ] T020 [P] Title bar + app-bar `.file` chip: prefer `ast.metadata.name` over the file basename, updated on `parse:success` / `song:loaded`, basename fallback; status bar document name/path untouched. Label wiring lives in `apps/desktop/src/renderer/src/lib/desktop-menu-bar.ts` (exists) / toolbar / main-process title.
- [ ] T021 `apps/desktop/tests/desktop-song-page.test.ts`: extend — panel renders `ast.metadata` values; Edit opens all four fields; Save calls `onApplySource` once per changed field with correctly quoted lines; empty commit removes the line; Cancel discards; one undo per field; focus return.
- [ ] T022 e2e (extend the Song-page spec): round-trip each field → reparse → `ast.metadata` matches (SC-001); edit + one undo reverts exactly one field (SC-002); title/app-bar label shows `song name`, falls back to basename.
- [ ] T023 Run `npm test` (incl. `mockups:check` — SC-003; mockup 02 `metadata-edit` capture already exists) and the Song-page e2e.

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [ ] T900 When shipped: move folder to `specs/complete/124-song-metadata-editor/` and update `specs/STATUS.md` (decision 1 already resolved in `spec.md` 2026-12-20; rebase note 2026-12-26 applied).
