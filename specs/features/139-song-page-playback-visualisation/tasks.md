# Tasks: Song page playback visualisation

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: Foundation (blocks stories)

- [x] T001 Amend mockup source `specs/global/mockups/src/pages/02-song-page.mjs`
  with a `playing` variant (`?playing=1`): **pulsing** accent outline on the
  playing section button (keyframes + reduced-motion guard — static accent
  remains), solid accent on the current form chip, intensified channel
  colour on the sounding pattern chip. Regenerate HTML + PNGs
  (`node specs/global/mockups/generate.mjs`,
  `node specs/global/mockups/capture.mjs`); `npm run mockups:check` green.
  (Done 2026-12-29 — style approved by maintainer incl. pulsing.)
- [x] T001b Create the multi-form example song
  `songs/features/multi_form_demo.bax` (maintainer request): two forms over
  four sections — `form main = intro, verse, chorus, verse, bridge` (bound
  to all four channels; playback follows it; verse repeats for the ×2 tag)
  and `form alt = verse, chorus, bridge, intro` (unbound alternative
  arrangement). Verified: `node bin/beatbax verify` OK, WAV export OK.
  (Done 2026-12-29.)
- [x] T002 Resolve plan open question 1 before T020: inspect the generated
  seq structure for `form main = verse, verse` (consecutive repeats —
  multi_form_demo.bax only has a non-consecutive repeat, so a small
  fixture may be needed) and confirm the form-entry derivation approach
  (arrangement-block walk vs `channelItemIndex`). Record the decision in
  plan.md.
  (Done 2026-12-30 — **arrangement-block walk**, verified against the real
  engine: `channelItemIndex` is first-occurrence-stamped on the events
  fallback path (demo's second verse carries index 1, not 3) so it cannot
  drive the mapping; the walk maps all fixtures correctly incl.
  consecutive repeats. Decision + known limitation recorded in plan.md
  open question 1.)

**Checkpoint**: mockup reviewed and approved by maintainer; derivation
approach confirmed.

## Phase 1: User Story 1 — Playing section and form position (P1)

- [x] T010 [US1] New app-core projection
  `packages/app-core/src/editor/song-page-playback.ts`:
  `deriveSongPagePlayback(source, song, ast, songStep)` returning
  `{ sectionName, formEntryIndex, channelPatterns }` per plan.md. Section
  via `listArrangementSections`; form entry via the block↔`sectionNames`
  walk (T002 decision); channel patterns via `buildChannelTimelines`.
  Returns `null` for classic songs / steps outside all windows.
  (Done 2026-12-30 — plus `createSongPagePlaybackDeriver` for the cached
  hot path; chip naming matched against the rendered role items, see
  plan.md amendment.)
- [x] T011 [US1] [P] Unit tests `packages/app-core/src/editor/song-page-playback.test.ts`
  (or the app-core test colocation convention): section windows,
  classic → null, beyond-end → null section, simple form mapping,
  repeated section (`verse, chorus, verse`) → correct entry index,
  consecutive repeats (`verse, verse`) → pinned T002 behavior,
  multi-pattern role advances at pattern boundaries, unbound channel →
  no entry, chip naming matches what 133 renders (pat vs seq).
  (Done 2026-12-30 — `packages/app-core/tests/song-page-playback.test.ts`,
  11 tests green.)
- [x] T020 [US1] Verify the T002 form-entry derivation against real songs
  (structured demo songs under `songs/`); fix the projection if the
  consecutive-repeat mapping differs; keep T011 green.
  (Done 2026-12-30 — `apps/desktop/tests/song-page-playback-derivation.test.ts`
  runs the derivation against the real parser/resolver incl.
  `songs/features/multi_form_demo.bax` (every step), a consecutive-repeat
  song, seq-vs-pat chip naming, and a classic song; 4 tests green.)

**Checkpoint**: derivation unit tests green; form mapping pinned for repeats.

## Phase 2: User Story 1 — Desktop wiring and rendering (P1)

- [x] T030 [US1] Extend `DesktopSongPageHandle` in
  `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
  with `setPlayback(state: SongPagePlayback | null): void` → React state.
  Render `bb-song-page__section--playing` on the section button whose name
  matches `playback.sectionName`, `bb-song-page__form-clip--playing` on the
  form chip at `playback.formEntryIndex`,
  `bb-song-page__pattern-chip--playing` on the row chip matching
  `playback.channelPatterns[channelId]`. Unbound rows never render
  indicators. `setPlayback(null)` clears all.
  (Done 2026-12-30.)
- [x] T030b [US1] **Follow playback** (maintainer decision) in
  `DesktopSongPage.tsx`: effect on the `playback` state — when
  `playback.sectionName` changes and no manual override is active,
  `setSelectedSection(playback.sectionName)` (when the section exists).
  Manual section click sets a follow-override ref; the override clears when
  playback crosses into a different section (next boundary), then follow
  resumes. Stop ends follow and keeps the selection; paused keeps state.
  (Done 2026-12-30.)
- [x] T031 [US1] Wire `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`:
  cache timelines/sections keyed on source identity (pattern of
  `followSongPlayhead`'s cache); in the `playback:position` handler
  (≈:1683), when `currentVisualPage === 'song'` and not
  `isolatedPatternPreview`, derive + push via `songPage?.setPlayback(...)`
  **only when the serialized state key changed** (FR-006); on
  `playback:stopped` push `null` unconditionally; paused keeps state.
  (Done 2026-12-30 — deriver cached on song identity via
  `createSongPagePlaybackDeriver`; `JSON.stringify` state key gating.)
- [x] T032 [US1] [P] Styles in `apps/desktop/src/renderer/src/styles.css`:
  `.bb-song-page__section--playing` (accent outline + tint, distinct from
  `--active`) **with the `bb-playing-pulse` keyframe animation**
  (outline-color pulse, 1.2s ease-in-out infinite) **disabled under
  `[data-reduce-motion="true"]` and `@media (prefers-reduced-motion: reduce)`**
  (static accent remains, FR-004);
  `.bb-song-page__form-clip--playing` (solid accent + ink-on-accent);
  `.bb-song-page__pattern-chip--playing` (intensified `var(--bb-channel)`
  fill + ring). Tokens only (FR-005); light + dark.
  (Done 2026-12-30 — mirrors the approved mockup 02 `?playing=1` values.)
- [x] T033 [US1] [P] jsdom tests in `apps/desktop/tests/desktop-song-page.test.ts`:
  `setPlayback` renders/clears the three indicator classes; **follow**:
  playback sectionName change moves `selectedSection`; manual click
  overrides follow until the next boundary, then follow resumes; stop ends
  follow and keeps the selection; unbound rows never indicated; all 50
  pre-existing tests unchanged.
  (Done 2026-12-30 — 6 new tests, 56/56 green incl. all 50 pre-existing.)

**Checkpoint**: indicators render from pushed state; unit tests green.

## Phase 3: User Story 2 — Per-channel pattern indication (P2)

- [x] T040 [US2] Verify end-to-end that `channelPatterns` chip names match
  the labels 133 renders on each row for both `pat` and `seq` items
  (structured demo songs); adjust the projection or the row matching in
  `DesktopSongPage.tsx` if seq-backed rows need seq-name matching.
  (Done 2026-12-30 — chip name matched against the rendered role items:
  seqName for seq-backed roles, patName for direct-pat roles with a
  generated wrapper seq; verified in both unit suites + e2e.)
- [x] T041 [US2] [P] Extend T033 jsdom tests: sounding chip advances within
  a row as `channelPatterns[channelId]` changes; with follow active the
  displayed section tracks playback so the sounding pattern is always among
  the displayed chips (manual-override window excepted — during the
  override the row shows the manually selected section and highlights only
  matching chips).
  (Done 2026-12-30 — covered in the new spec-139 describe block.)

**Checkpoint**: per-row indication correct for pat and seq rows.

## Phase 4: E2E and polish

- [x] T050 New e2e `apps/desktop/tests/e2e/song-page-playback.spec.ts`
  (feature-spec-file pattern, like `song-page-overview.spec.ts`): load
  `songs/features/multi_form_demo.bax`, Visual mode, Song page; Play →
  playing section class appears and moves at a section boundary; the
  displayed section follows (Channels rows re-render for the sounding
  section); form chip follows; a channel row's sounding chip advances at a
  pattern boundary; manual section click mid-playback overrides follow
  until the next boundary, then follow resumes; Stop clears all indicators.
  Run with `ELECTRON_RUN_AS_NODE` unset.
  (Done 2026-12-30 — 3 e2e tests green under `xvfb-run` against the real
  Electron app; fixture is a temp copy of the demo at bpm 60 without
  `play auto` for observability/determinism.)
- [x] T051 [P] E2E pulse + reduced motion: normally the playing section has
  the pulse animation (`getComputedStyle(...).animationName !== 'none'`);
  under `page.emulateMedia({ reducedMotion: 'reduce' })` the animation is
  `none` and the static accent outline remains (FR-004).
  (Done 2026-12-30 — asserts `animationName === 'bb-playing-pulse'` →
  `'none'` after emulateMedia, outline-width 2px retained.)
- [ ] T060 Manual QA: both themes; 1024×700 / 1280×900 / 1920×1080; slice
  playback (section focus) follows the focused window; manual section
  selection during playback (override until next boundary, then follow
  resumes); classic song shows no indicators; parse-error-during-playback
  keeps last-good indicators and clears on stop; multi-form song — only
  the bound form's row shows position.
  (Partially covered 2026-12-30 by unit + e2e: follow/override/stop,
  reduced motion, classic → null, multi-form derivation. Still open for
  the maintainer: visual check of both themes at the three resolutions,
  slice playback, parse-error-during-playback.)
- [x] T900 Run full `npm test` (engine + workspaces + `mockups:check`) and
  `npm run codefence` (staged); all green.
  (Done 2026-12-30 — all workspaces green under `xvfb-run` (the desktop
  suite needs a display on Linux); `mockups:check` ok; codefence scan
  clean. Pre-existing, unrelated failure: engine
  `parity.tutorial_groove.test.ts` SC-001 fails identically on clean
  `main` in this sandbox (WebAudio/PCM parity, no audio device).)
- [ ] T901 Update `specs/STATUS.md` entry if the maintainer amends the spec
  during review; move folder to `specs/complete/139-song-page-playback-visualisation/`
  and mark shipped after the PR merges (ship process, like spec 140 T902).
  (STATUS.md marked in-progress 2026-12-30; move to complete/ after merge.)

**Checkpoint**: e2e green, QA signed off, full suite green.
