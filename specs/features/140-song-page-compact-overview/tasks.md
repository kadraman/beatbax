# Tasks: Song page compact overview

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Foundation (blocks stories)

- [x] T001 Update mockup source `specs/global/mockups/src/pages/02-song-page.mjs`
  with compact summary bar, chevron toggle, and expanded variant; regenerate
  HTML + PNGs; `npm run mockups:check` green.
- [x] T002 File GitHub issue for this spec; update `issue:` in `spec.md`
  frontmatter from "TBD" to the issue URL. (Done: issue #329)

**Checkpoint**: mockup reviewed and approved; issue filed.

## Phase 1: User Story 1 — Glanceable song identity (P1)

- [ ] T010 [US1] Add `overviewExpanded` state + localStorage persistence in
  `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`.
  Key: `beatbax:song-page:overview-expanded`. Default: collapsed.
- [ ] T011 [US1] Render compact summary bar above `overviewPanels` in
  `DesktopSongPage.tsx`: song name (ellipsis truncate), tempo, chip, scale
  (or "no scale" muted). Single row, no wrap at 1024px.
- [ ] T012 [US1] Add summary bar styles in
  `apps/desktop/src/renderer/src/styles.css`: `.bb-song-page__summary-bar`,
  `__summary-item`, `__summary-sep`, `__summary-chevron`. Use design tokens.
- [ ] T013 [US1] Unit tests in `apps/desktop/tests/desktop-song-page.test.ts`:
  summary bar content, "Untitled" fallback, "no scale" muted, truncation.

**Checkpoint**: summary bar renders correctly at all widths and themes.

## Phase 2: User Story 2 — Expand/collapse full panels (P1)

- [ ] T020 [US2] Add chevron toggle button to summary bar in
  `DesktopSongPage.tsx`. Toggle `overviewExpanded`, persist to localStorage.
  Keyboard accessible (Enter/Space, focus ring).
- [ ] T021 [US2] Conditionally render `overviewPanels` only when
  `overviewExpanded` is true. When collapsing during edit mode, call
  `cancelMetadataEdit`/`cancelSettingsEdit` to discard drafts.
- [ ] T022 [US2] Add chevron rotate animation CSS in `styles.css`
  (180° rotation when expanded).
- [ ] T023 [US2] Unit tests in `desktop-song-page.test.ts`: toggle behavior,
  localStorage round-trip, draft discard on collapse during edit.
- [ ] T024 [US2] E2E test in
  `apps/desktop/tests/e2e/desktop-integration.spec.ts`: expand/collapse via
  mouse and keyboard, persistence across reload, edit buttons work when
  expanded.

**Checkpoint**: expand/collapse works via mouse + keyboard, state persists.

## Phase 3: User Story 3 — Arrangement content leads (P1)

- [ ] T030 [US3] Verify vertical order: collapsed = summary → Sections →
  Form → Channels; expanded = summary → Metadata → Settings → Sections →
  Form → Channels. Adjust JSX ordering in `DesktopSongPage.tsx` if needed.
- [ ] T031 [US3] Verify classic empty state renders summary bar above the
  empty state notice.
- [ ] T032 [US3] E2E test: at 1024×700 with a long description, Sections
  are visible without scrolling when collapsed.

**Checkpoint**: arrangement content leads the page in collapsed state.

## Polish

- [ ] T900 Update `docs/grammar/metadata-directives.md` "Editing these
  directives" section to mention the collapsible overview.
- [ ] T901 Run full test suite (`npm test`), `npm run mockups:check`, and
  `npm run codefence`.
- [ ] T902 Move this folder to `specs/complete/140-song-page-compact-overview/`
  and update `specs/STATUS.md` when shipped.
