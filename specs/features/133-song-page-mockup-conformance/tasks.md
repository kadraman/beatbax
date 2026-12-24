# Tasks: Song page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: 126 has shipped — `openSequenceWithContext`
(`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1219`), the
Sequence-page context bar and return path, and the shared drawer class
names (126 decision 11) are the contracts this builds on. 124/132 land
**after** 133 (124 plan decision 2) and rebase onto T001's panel CSS and
T012's display markup — coordinate class names with them and with 131
(drawer, plan decision 10). The one-click classic-song convert is **not**
here — follow-up spec 137 (spec decision 1). One behavior carve-out is in
scope: assign-on-drop per spec decision 4 — bank drops replace the role's
item list with the dropped reference (wrapper `<pattern>_seq` for
patterns), one undoable edit (T003/T014).

## Phase 0: Foundation (blocks stories)

- [ ] T001 [P] `apps/desktop/src/renderer/src/styles.css`: restyle the
  `bb-song-page` vocabulary section to mockup 02 values as reference
  (`specs/global/mockups/vocab.css`, `02-song-page.html`; 121/126
  precedent — never link the generated mockup stylesheet), dark + light:
  page/overview layout, `secbtn` section buttons (`.on` outline, `.add`
  dashed), `.form .f` form chips, role-card grid + card anatomy, `chnum`
  channel chip via a `--bb-channel` custom property (no inline colours),
  sequence-ref lines, metadata/settings panel cards + heading + summary
  grids + description pre-wrap, empty-state notice, drawer Song-focus
  additions. Define the shared panel classes 124/132 will reuse,
  including the edit-form class names (`bb-song-page__metadata-form`,
  `bb-song-page__settings-form`) so they do not restyle (plan decisions
  6/7/10). Responsive per FR-007: 1024×700 min, layout breakpoints
  1100/1440 only; drawer push/overlay at 1280 px unchanged.
- [ ] T002 [P] `packages/app-core/src/editor/song-page-model.ts`
  (additive): `SongPageRoleItem.patternCount` for `kind: 'seq'` items
  (pattern occurrences incl. repeat multipliers, nested sequences
  recursive, cycle-safe like `measure()`); `SongPageModel.roleInstruments`
  (role → bound instrument name) extending the `roleChannels()` walk —
  AST `channels` entries plus the `channel N => inst X role Y`
  source-regex fallback. Extend
  `packages/app-core/tests/song-page-model.test.ts`: counts (repeats,
  nested, cycles), instrument projection (AST + fallback, unbound
  omitted). Read-only projection; no write path (spec decision 3).
- [ ] T003 [P] `packages/app-core/src/editor/section-form-writeback.ts`
  (additive): new exported `assignBankDropToRole(source, ast, model,
  payload: { item: 'pat' | 'seq'; name: string })` — validates the dropped
  name is defined + role writable; for `pat` computes the collision-free
  `<pattern>_seq` name (smallest numeric suffix; taken set = authored pats
  + authored seqs + generated `<section>_<role>` names, extending
  `suggestFreeSeqName`'s set from `editor/arrangement-transaction.ts`)
  and composes `insertSeqDefinition`; then rewrites the role's item list
  to exactly the dropped reference (`rewriteSectionRoleItems`, single
  item) — all composed into ONE `nextSource`; returns
  `SectionRoleEditResult & { newSeqName? }`. Replaced items' definitions
  are never deleted. Extend
  `packages/app-core/tests/section-form-writeback.test.ts`: one
  contiguous edit; assign replaces prior items incl. rest placeholders
  (117 decision 14) while definitions stay; collision suffixes (authored
  pat/seq, generated names); refuses undefined name / read-only role;
  CRLF preserved. Spec decision 4 / FR-002.

**Checkpoint**: vocabulary renders in both themes; model + assign unit
tests green; `npm run mockups:check` untouched and green.

## Phase 1: User Story 1 — Song page reads like mockup 02 (P1)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`:
  replace the timeline block (ruler, lanes, positioned clips, contour
  strips) with the role-cards grid per selected section (spec decision
  5). Single-sequence roles (one item, `kind: 'seq'`): mockup-02 card —
  channel chip (number from `roleChannels`, colour via `--bb-channel`
  from `getChannelColor`), role name, sequence ref (name + "N patterns ·
  M steps" from T002), read-only instrument label (`roleInstruments`,
  omitted when unbound), **Edit sequence** button (wired in T015); card
  is a bank-drop target (assigns per spec decision 4). Legacy roles
  (direct patterns / multiple items / single `pat`): needs-conversion
  card per 117 US2.4 — visible marking + item chips (name + steps)
  keeping `data-song-clip-role` / `data-song-clip-index`; today's editing
  preserved on the card: click selection (Shift/Ctrl-Cmd), right-click /
  Shift+F10 context menu (Group into sequence, Insert before/after…,
  Move left/right, Remove), keyboard (arrows, Up/Down transfer, Delete),
  drag reorder within/between roles at chip-gap midpoints (same
  `gapIndex` technique, plan decision 8); bank drops assign per spec
  decision 4 (replacing the legacy items — definitions untouched, one
  undo restores). Do NOT add Wrap in sequence (spec decision 4 — gap
  note). Remove the "Song text" preview block (not in mockup 02; QA
  note). Styles from T001.
- [ ] T011 [US1] Same file: restyle the Sections row and Form row to the
  T001 `secbtn` / `.form .f` vocabulary — interactions unchanged (select,
  arrow keys, right-click rename/delete on sections, + New section, form
  drag-reorder, right-click duplicate/remove); both rows stay (spec
  decision 2). Restyle the classic empty state to mockup 02's
  `classic-empty` notice panel with the existing **Create first
  section** button (117 US2.7 scaffold unchanged; no convert action —
  spec 137). Update jsdom selectors in `apps/desktop/tests/desktop-song-page.test.ts`
  in the same PR for any renamed classes.
- [ ] T012 [US1] Same file: new `song-overview` column at the top with
  two display-state cards per mockup 02 (spec decision 6) — **Song
  metadata**: heading + Name / Artist / Tags row + full-length wrapping
  Description from `ast.metadata` (empty values when absent, layout
  still matches captures); **Song Settings** directly below: compact
  summary with Tempo (saved `bpm`), Steps per bar, Scale, Chip, and
  Region only for NES/SMS (`nes-region`/`sms-region` examples; Game Boy
  none), from the parsed directives. Display only — no Edit buttons yet
  (124/132 land after and add button + in-place form + write-back onto
  T001's panel CSS). Tempo is display-only (editing routes to the
  transport popover per 132/125).
- [ ] T013 [US1] `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`:
  Song focus presented per mockup 02 on 126's shipped drawer classes —
  segmented source control (**Sequences** · N | **Patterns → sequence**),
  wrapper-only hint ("Dropping a pattern onto a role creates a sequence;
  roles never contain bare patterns."), search placeholder per source,
  Authored group with used ×N / Unused tags, Generated-from-sections
  group read-only tagged `generated`. Drag sources stay `setArrangeDrag`
  (`apps/desktop/src/renderer/src/lib/arrangement-drag.ts`); focus per
  page stays `bankFocusForPage` (`@beatbax/app-core/utils/visual-page`).
  Drawer-head "+ New" / "Group into sequence" buttons: QA gap notes
  only, do not implement (plan decision 9, FR-006). Coordinate new class
  names with 131 (plan decision 10).
- [ ] T014 [US1] `DesktopSongPage.tsx` drop handler: bank payloads (both
  `pat` and `seq`) → T003's `assignBankDropToRole` — the role's item list
  becomes exactly the dropped reference (one `onApplySource` call = one
  undo; notice names the assigned sequence and the created wrapper for
  pattern drops, like `groupIntoSequence`). Replaces the existing
  `insertSectionRoleItem` bank-drop path. Local drags (reorder/transfer)
  keep their existing paths and chip-gap positioning (plan decision 8).
  The Sequence page's section-role drop path (127 FR-005) is out of
  scope.
- [ ] T015 [US1] `DesktopSongPage.tsx` + `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`:
  **Edit sequence** button on single-sequence cards — new
  `createDesktopSongPage` option `onEditSequence?: (info: { section,
  role, sequence }) => void`, wired at the call site
  (`desktop-workspace.ts:482`) to the shipped `openSequenceWithContext`
  (`:1219`). Button calls with the selected section, role name,
  sequence name. Thin caller only — no new context/return logic (126
  owns it).
- [ ] T016 [US1] Tests: rewrite `apps/desktop/tests/desktop-song-page.test.ts`
  lane assertions onto cards (selectors preserved via
  `data-song-clip-*`); sections/form rows render; single-seq card shows
  chip + ref counts + instrument label + Edit sequence; needs-conversion
  card keeps selection / context menu / keyboard / drag interactions and
  refusal behavior (last-item delete etc.); classic empty state renders
  with Create first section; existing one-edit-per-action tests keep
  passing. New `apps/desktop/tests/desktop-song-page-chrome.test.ts`:
  metadata panel values incl. full-length description; settings summary
  incl. region only for NES/SMS; Edit sequence calls `onEditSequence`
  with section/role/sequence; drawer Song focus (segmented sources,
  wrapper-only hint, generated group); pattern drop on a role card
  creates the wrapper and assigns it (role items become exactly the
  wrapper) in one `onApplySource` call; sequence drop assigns the same
  way; undo restores the prior items.

**Checkpoint**: US1 independently testable — page matches mockup 02 at
1024/1280/1920, both themes; T016 green; existing song-page suite green.

## Phase 2: User Story 2 — Edit sequence path round-trips (P1)

- [ ] T020 [US2] e2e (`apps/desktop/tests/e2e/editing-mode.spec.ts` or
  `desktop-integration.spec.ts`): from a role card choose **Edit
  sequence** → Sequence page opens with the "Opened from Song" context
  bar (section › role › sequence, 126 US1 scenario 5) → **← Song**
  returns to the Song page with the same section selected (the page
  stayed mounted). Also cover: pattern drop from the drawer on a role
  card creates `<pat>_seq` and assigns it (prior items replaced,
  definitions untouched), and one undo reverts it. Run full `npm test`
  incl. `mockups:check`.
- [ ] T021 [US2] `packages/app-core/tests/visual-song-page.test.ts`:
  extend with the assign drop end-to-end — group/assign flow still one
  contiguous edit per gesture, undo walks back to the original source
  (117 T025 contract preserved, SC-002).

**Checkpoint**: US2 independently testable — round-trip + undo green;
full suite green.

## Phase 3: Conformance and regression (SC-002)

- [ ] T030 `apps/desktop/tests/channel-color-conformance.test.ts`:
  extend so role cards and Song-focus bank items assert channel colour
  via class + `--bb-channel` custom property from `getChannelColor`
  (`@beatbax/ui-tokens/channel-meta`), not computed style (jsdom) — the
  Song-page lane assertion moves onto the cards.
- [ ] T031 Full regression: `npm test` green including
  `mockups:check`, `desktop-song-page.test.ts`,
  `desktop-sequence-page-chrome.test.ts` (drawer shared with 126),
  `arrangement-drag.test.ts`, and the app-core song/section suites.

**Checkpoint**: SC-002 green; no coverage reduced (constitution VII).

## Polish

- [ ] T900 `docs/qa/visual-composition-workspace.md`: SC-001
  side-by-side checklist vs `specs/global/mockups/png/02-song-page-*.png`
  at 1024/1280/1920, both themes; record the gap notes — Wrap in
  sequence (117 US2.4) unimplemented → follow-up functional spec;
  Sequence-page section-role drops (127 FR-005) still insert at gap →
  coordination follow-up; drawer-head "+ New" / "Group into sequence"
  without existing actions (plan decision 9); "Song text" preview block
  removed (not in mockup 02); `metadata-edit` / `settings-edit` capture
  states pending 124/132 (spec decision 6, SC-003); convert action
  pending spec 137 (spec decision 1); instrument picker pending its own
  functional spec (spec decision 3).
- [ ] T901 `docs/features/visual-composition-workspace.md`: update
  composer-facing descriptions if the role-card presentation, assign
  drop, or Edit sequence path change documented behavior.
- [ ] T902 When shipped: move this folder to
  `specs/complete/133-song-page-mockup-conformance/`, update
  `specs/STATUS.md` (133 → complete; 137 stays draft in features/), and
  link spec.md/plan.md/tasks.md from the implementation PR (issue #304).
