# Tasks: Song page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Amendment note (2026-12-24)**: This spec was amended after first
implementation review (issue #304). The Song page is simplified to
**overview + navigation** — no bank drawer, no item-level editing. Tasks
T013 (bank drawer Song focus) and T014 (assign-on-drop wiring) are
**cancelled**. T010 is **simplified** to read-only cards. New task T017
covers the Sections/Form collapse (FR-008). Tasks already implemented on
the branch are marked; code reverts for cancelled tasks happen after spec
approval.

**Amendment note 2 (decision 14)**: T010 was further amended from a
role-cards grid to a **vertical channel list** — all hardware channels
shown as rows with channel type label, capability description, instrument
dropdown (the one approved write path: `channel N => inst X`), role tag,
sequence/pattern counts, and Edit sequence button for single-sequence
channels. Unbound channels are greyed out (opacity 0.45). New app-core
projections: `channelInstruments`, `channelRoles`, `instrumentNames`;
new write-back: `assignInstrumentToChannel`.

**Amendment note 3 (UX review iterations)**: Further refinements after
decision 14 implementation review:
- **Pattern chips** replace the Edit sequence button and counts text.
  Each item in a channel's role renders as a clickable tag box styled
  with the channel color. `pat` chips navigate to the Pattern page
  (`onEditPattern`); `seq` chips navigate to the Sequence page
  (`onEditSequence`). New workspace wiring mirrors the bank drawer's
  `onOpenPattern`.
- **Default Instrument column** — instrument dropdown moved before the
  section info, labelled "Default Instrument".
- **Positional role fallback** — when no explicit `channel N => role X`
  binding exists, roles are resolved via: explicit binding → inverse of
  `roleChannels` → positional (Nth role in section → channel N).
- **Flat metadata/settings** — panel borders removed; blocks match the
  Sections/Form/Channels flat style. "Song" prefix dropped from titles.
  Block headers are 11px bold bright; field labels 9px semibold muted
  stacked above 13px primary values. Settings title on its own line,
  fields below (same layout as Metadata).
- **Full width** — `max-width: 960px` removed from overview and
  channel-list; all blocks span the full page width.

**Ordering note**: 126 has shipped — `openSequenceWithContext`
(`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1219`), the
Sequence-page context bar and return path are the contracts this builds on.
124/132 land **after** 133 and rebase onto T001's panel CSS and T012's
display markup. The one-click classic-song convert is **not** here —
follow-up spec 137.

## Phase 0: Foundation (blocks stories)

- [x] T001 [P] `apps/desktop/src/renderer/src/styles.css`: restyle the
  `bb-song-page` vocabulary section to mockup 02 values as reference, dark +
  light: page/overview layout, `secbtn` section buttons (`.on` outline,
  `.add` dashed, `.repeat-tag` corner badge), `.form .f` form chips with
  `.insert-marker` drag feedback, channel-card grid + card anatomy (read-only
  summary + legacy read-only list variants), `chnum` channel chip via
  `--bb-channel` custom property, sequence-ref lines, metadata/settings
  panel cards + heading + summary grids + description pre-wrap, empty-state
  notice. Define the shared panel classes 124/132 will reuse, including the
  edit-form class names (`bb-song-page__metadata-form`,
  `bb-song-page__settings-form`). Responsive per FR-007: 1024×700 min,
  layout breakpoints 1100/1440 only.
- [x] T002 [P] `packages/app-core/src/editor/song-page-model.ts`
  (additive): `SongPageRoleItem.patternCount` for `kind: 'seq'` items
  (pattern occurrences incl. repeat multipliers, nested sequences recursive,
  cycle-safe like `measure()`); `SongPageModel.roleInstruments` (role →
  bound instrument name) extending the `roleChannels()` walk — AST
  `channels` entries plus the `channel N => inst X role Y` source-regex
  fallback. Extend `packages/app-core/tests/song-page-model.test.ts`.
  Read-only projection; no write path.
- [x] T003 [P] `packages/app-core/src/editor/section-form-writeback.ts`
  (additive): `assignBankDropToRole` helper + tests. **Status**: implemented
  and tested on the branch. The helper stays in app-core (additive) but is
  **not wired to the Song page** per amendment decision 4 — it remains
  available for potential future use on the Sequence page.

**Checkpoint**: vocabulary renders in both themes; model + assign unit
tests green; `npm run mockups:check` untouched and green.

## Phase 1: User Story 1 — Song page reads like mockup 02 (P1)

- [x] T010 [US1] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`:
  **vertical channel list** (decision 14 + UX review amendments) — all
  hardware channels for the chip shown as rows per selected section.
  Each row (4-column grid): channel chip (number + colour via
  `--bb-channel` from `getChannelColor`), hardware channel type label +
  capability description (from `getAllChannelMeta`, wraps at 10px),
  **Default Instrument** column (label + select, writes
  `channel N => inst X` via `assignInstrumentToChannel`), and pattern
  chips. Role resolution fallback chain: explicit `channel N => role X`
  binding → inverse of `roleChannels` → positional (Nth role in section →
  channel N). Each item in the role renders as a clickable pattern chip
  styled with the channel color — `pat` chips call `onEditPattern`
  (Pattern page), `seq` chips call `onEditSequence` (Sequence page).
  Unbound channels (no role, no instrument) are greyed out (opacity 0.45)
  with "Not bound to this section". **No item chips, no context menu on
  rows, no keyboard item editing, no drag reorder, no bank-drop targets,
  no group-into-sequence. The "needs conversion" concept is removed.**
  Styles from T001 + UX review amendments.
- [x] T011 [US1] Same file: restyle the Sections row and Form row to the
  T001 `secbtn` / `.form .f` vocabulary — interactions unchanged (select,
  arrow keys, right-click rename/delete on sections, + New section, form
  drag-reorder with insertion marker, right-click duplicate/remove). Form row
  uses inline name prefix pattern (decision 9): `MAIN [intro] [verse] ...`
  with the form name as a muted uppercase label before the chips. Section
  ×N repeat count as a corner tag (`.repeat-tag`). Restyle the classic empty
  state to mockup 02's `classic-empty` notice panel with the existing
  **Create first section** button (117 US2.7 scaffold unchanged; no convert
  action — spec 137).
- [x] T012 [US1] Same file: new `song-overview` column at the top with
  two display-state cards per mockup 02 — **Song metadata**: heading +
  Name / Artist / Tags row + full-length wrapping Description from
  `ast.metadata`; **Song Settings** directly below: compact summary with
  Tempo (saved `bpm`), Steps per bar, Scale, Chip, and Region only for
  NES/SMS (Game Boy none), from the parsed directives. Display only — no
  Edit buttons yet (124/132 land after).
- [x] ~~T013~~ **CANCELLED** (amendment decision 7): Bank drawer Song focus.
  The Song page has no bank drawer. `bankFocusForPage('song')` changed from
  `'sequences'` to `'none'`; `DesktopBankDrawer.tsx` Song-focus changes
  reverted (patterns-only rendering).
- [x] ~~T014~~ **CANCELLED** (amendment decision 4): Assign-on-drop wiring.
  No drop targets on the Song page. `onCardDrop` → `assignBankDropToRole`
  wiring reverted. Local drags within the form row (reorder) keep their
  existing path with the insertion marker.
- [x] T015 [US1] `DesktopSongPage.tsx` + `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`:
  **Pattern chip navigation** (amended from Edit sequence button) —
  `createDesktopSongPage` options `onEditPattern?: (patternName: string) => void`
  (pat chips → Pattern page, wired to `applyVisualPage('pattern')` +
  `trackerPanel.selectPattern` + `patternNavFlash.setPat`, mirroring the
  bank drawer's `onOpenPattern`) and `onEditSequence?: (info: { section,
  role, sequence }) => void` (seq chips → Sequence page via the shipped
  `openSequenceWithContext`). Thin callers only — no new context/return
  logic (126 owns it).
- [x] T016 [US1] Tests: `apps/desktop/tests/desktop-song-page.test.ts`
  updated for the vertical channel list (all hardware channels as rows,
  unbound greyed out, no item chip interactions); sections/form rows
  render; classic empty state renders with Create first section. Updated
  `apps/desktop/tests/desktop-song-page-chrome.test.ts`: metadata panel
  values; settings summary incl. region only for NES/SMS; channel rows
  show hardware label + description + role tag + Default Instrument
  label + instrument select; pattern chips render for each role item;
  unbound rows greyed out with "Not bound"; instrument select change
  calls `onApplySource` with `channel N => inst X`; clicking a seq chip
  calls `onEditSequence`; clicking a pat chip calls `onEditPattern`.
- [x] T017 [US1] `DesktopSongPage.tsx`: Sections/Form collapse (FR-008,
  decision 8) — when `formSections` equals the declaration order exactly
  (every section appears exactly once, same order), the Form row is not
  rendered. The Sections row's ×N corner tags still show repeat counts
  when repeats exist. Presentational conditional only — no data change.
  **UX review addition**: a "+ Show form" / "− Hide form" toggle button
  (`.bb-song-page__section--toggle-form`) appears at the end of the
  Sections row when the form is collapsed, letting the user reveal the
  Form row to add repeated sections. 6 tests added to
  `desktop-song-page-chrome.test.ts` covering: hidden when redundant,
  shown when repeats exist, shown when order differs, shown when a
  section is omitted, toggle reveals/hides the Form row, toggle absent
  when form is not redundant.

**Checkpoint**: US1 independently testable — page matches mockup 02 at
1024/1280/1920, both themes; T016 green; existing song-page suite green.

## Phase 2: User Story 2 — Edit sequence path round-trips (P1)

- [ ] T020 [US2] e2e (`apps/desktop/tests/e2e/song-page-navigation.spec.ts`):
  from a channel row click a **pattern chip** → Pattern page opens with the
  pattern selected → navigate back to the Song page with the same section
  selected (the page stayed mounted). Also: click a **sequence chip** →
  Sequence page opens with the "Opened from Song" context bar (section › role
  › sequence, 126 US1 scenario 5) → **← Song** returns to the Song page. Run
  full `npm test` incl. `mockups:check`.
  **Status 2026-12-26**: spec file written (two tests: seq chip → context bar
  → ← Song round-trip; pat chip → Pattern page with `Tracker pattern` select
  showing the pattern → Song tab return). **Execution pending** — Electron
  cannot launch inside the agent sandbox (`bad option: --remote-debugging-port=0`;
  the pre-existing spec 140 e2e specs fail identically there), so the tests
  still need one run on a machine with a window server:
  `cd apps/desktop && npm run test:e2e -- tests/e2e/song-page-navigation.spec.ts`.
- [x] T021 [US2] `packages/app-core/tests/visual-song-page.test.ts`:
  assign drop end-to-end tests remain (the helper stays in app-core).
  **Note**: these test the helper in isolation, not the Song page wiring
  (which is reverted per amendment).

**Checkpoint**: US2 independently testable — round-trip + undo green;
full suite green.

## Phase 3: Conformance and regression (SC-002)

- [x] T030 `apps/desktop/tests/channel-color-conformance.test.ts`:
  channel rows assert channel colour via class + `--bb-channel` custom
  property from `getChannelColor` (`@beatbax/ui-tokens/channel-meta`), not
  computed style (jsdom).
- [x] T031 Full regression: `npm test` green including `mockups:check`,
  `desktop-song-page.test.ts`, `desktop-sequence-page-chrome.test.ts`,
  `arrangement-drag.test.ts`, and the app-core song/section suites.
  **Status**: all green — 805 desktop tests, 1000 app-core tests.

**Checkpoint**: SC-002 green; no coverage reduced (constitution VII).

## Polish

- [ ] T900 `docs/qa/visual-composition-workspace.md`: SC-001 side-by-side
  checklist vs `specs/global/mockups/png/02-song-page-*.png` at
  1024/1280/1920, both themes; record the gap notes — item-level editing
  lives exclusively on the Sequence page (amendment); no bank drawer on the
  Song page (amendment decision 7); metadata/settings edit UI pending 124/132
  (decision 6, SC-003 — mockup variants to be added by those specs); convert
  action pending spec 137 (decision 1); instrument picker pending its own
  functional spec (decision 3). **Status**: checklist section written;
  manual side-by-side sign-off vs mockup PNGs still pending — deferred
  post-ship follow-up (shipped in #322, 2026-12-26).
- [x] T901 `docs/features/visual-composition-workspace.md`: update
  composer-facing descriptions for the simplified Song page.
  **Done 2026-12-26**: new "Song page (specs 133 + 140)" section (summary bar,
  metadata/settings Edit, Sections row, Form row + Show/Hide toggle, channel
  list with Default Instrument dropdown + pattern-chip navigation, classic
  empty state, no bank drawer / no item-level editing); Pages table Song row
  updated; "Opened from Song" paragraph corrected (sequence chips, not an
  Edit-sequence button).
- [x] T902 When shipped: move this folder to
  `specs/complete/133-song-page-mockup-conformance/`, update
  `specs/STATUS.md` (133 → complete; 137 stays draft in features/), and
  link spec.md/plan.md/tasks.md from the implementation PR (issue #304).
  **Done 2026-12-26**: folder moved to `specs/complete/`, STATUS.md
  updated; PR #322 body already links spec.md/plan.md/tasks.md.
