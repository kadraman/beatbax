# Tasks: Sequence page mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: coordinate with **127** (shared `styles.css` `bb-pgrid`
vocabulary section; insertion marker / drag ghost classes render in-grid under
127 — spec decision 7). Land **before 133**: 126 owns the
`openSequenceWithContext` API that 133's Edit-sequence button calls (spec
decision 9). The bank drawer is shared with 120/131/133 — per spec decision
11, 126 lands the shared restyle first and T001's drawer class names are the
contract they rebase onto. Land after 127's cell-class migration where tasks
touch the same selectors.

## Phase 0: Shared CSS vocabulary foundation (blocks stories)

- [x] T001 [P] `apps/desktop/src/renderer/src/styles.css`: new `bb-pgrid`
  page-chrome section (grid-tools row, context bar, context menu, drawer
  additions) mirroring `specs/global/mockups/vocab.css` /
  `src/vocab-layout.css` values as reference (121 precedent — never link the
  generated mockup stylesheet); dark + light themes; channel colour via a
  `--bb-channel` custom property set from `getChannelColor`
  (`@beatbax/ui-tokens/channel-meta`), no inline colour styles. Land once,
  shared with 127's cell classes — whichever PR goes first carries the shared
  section. The drawer class names defined here are the contract for 131/133
  (spec decision 11).
- [ ] T002 [P] `apps/desktop/tests/channel-color-conformance.test.ts`:
  extend (with 127) so lanes/blocks/page chrome assert channel colour via
  class + custom property, not computed style (jsdom). **Deferred**: coordinate
  with 127 (not yet started).

**Checkpoint**: vocabulary section renders in both themes; conformance test
green; `npm run mockups:check` untouched and green.

## Phase 1: User Story 1 — Sequence page reads like mockup 01 (P1)

- [x] T010 [US1] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
  grid-tools row above the ruler per mockup 01 — Banks toggle (new
  `onToggleBankDrawer` option, wired in
  `apps/desktop/src/renderer/src/lib/desktop-workspace.ts` to the same
  `bankDrawer?.toggle()` path as the toolbar Banks button,
  `desktop-workspace.ts:548-550`), "Patterns within the selected sequence"
  label, Follow chip reflecting/toggling `settingPatternGridAutoFollow`
  (`@beatbax/app-core/stores/settings.store`), and the Zoom chip: relocate
  the existing `bb-pgrid__zoom-actions` toolbar (`DesktopPatternGrid.tsx`
  ~1930-1968, − / Auto / Fit / + plus Ctrl/Cmd+scroll wheel zoom at ~1374)
  into this row, restyled as the mockup's "Zoom: \<mode\>" chip — no parallel
  new control (spec decision 6). Styles in `styles.css` (T001).
- [x] T011 [US1] Same file + `lib/desktop-workspace.ts`: "Opened from Song"
  context bar above the grid-tools row (tag + `section › role ›` trail +
  sequence name + **← Song** return button, mockup 01); new optional
  `setSequenceContext(info | null)` grid handle method; workspace stores the
  context and supplies the return action (`requestVisualPage('song')`).
  Bar renders only when context is set. Also land the workspace-level
  `openSequenceWithContext({section, role, sequence})` API (sets context,
  switches to the Sequence page) per spec decision 9 — 133's Edit-sequence
  button later calls it (land 126 first); no temporary dev entry.
- [x] T012 [US1] `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`:
  drawer presentation per mockup 01 — search field, chip groups, used ×N /
  Unused / silence tags, note mini-strips, pinned/closes-after-drop hint,
  1024 px overlay mode (scrim, Escape close, focus return to the Banks
  toggle, closes after a drop via existing `closeOnDrop`). Behavior
  unchanged: focus per page stays `bankFocusForPage`
  (`@beatbax/app-core/utils/visual-page`), drag source stays `setArrangeDrag`
  (`lib/arrangement-drag.ts`). Presentation-only diff (classes + overlay
  mode); 131/133 rebase onto these class names (spec decision 11).
- [x] T013 [US1] `apps/desktop/tests/desktop-sequence-page-chrome.test.ts`
  (new): tools row renders; Follow chip toggles
  `settingPatternGridAutoFollow` and reflects it; Zoom chip presents the
  relocated zoom toolbar (modes + steppers) and reflects `zoomMode`; context
  bar renders when context is set, return action fires, hidden when null;
  `openSequenceWithContext` sets the context and switches to the Sequence
  page (API-level test, spec decision 9); drawer overlay mode at 1024
  (scrim, Escape, focus return). Extend
  `apps/desktop/tests/desktop-pattern-grid-autofollow.test.ts` for the Follow
  chip ↔ setting round-trip.

**Checkpoint**: US1 independently testable — page chrome matches mockup 01 at
1024/1920, both themes; T013 green.

## Phase 2: User Story 2 — Drag and context menu per mockups (P1)

- [x] T020 [US2] `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`:
  restyle `bb-pgrid__context-menu` to the mockup 04 `.menu` vocabulary —
  separators grouping edit / move / duplicate / insert-replace / clipboard /
  delete, shortcut column, danger styling on Delete, provisional-shortcuts
  footer note. Content stays the existing `blockCommandsFor` set; surface
  **Copy** / **Paste after** as menu entries calling the existing clipboard
  path (`runBlockKey` Ctrl+C / Ctrl+V). Record mockup entries with no
  existing action in `docs/qa/visual-composition-workspace.md` — do not
  implement new actions (FR-006): "Group into sequence" as not applicable on
  this page (it lives on Song, `DesktopSongPage.tsx:799`), "Swap with next"
  as a gap (move left/right cover reordering), follow-up only if QA asks
  (spec decision 10). Open/close paths (right-click, Shift+F10, Escape,
  outside click) unchanged; update jsdom selectors in the same PR for any
  renamed classes.
- [x] T021 [US2] Same file + `lib/arrangement-drag.ts` (read-only): refused
  drops on read-only (`cat()`) lanes show the `refuse` outline plus reason
  tooltip with **Go to code** per mockup 04 panel 4 (reason/line from the
  existing `inspectArrangementTarget`, `lib/desktop-arrangement-edits.ts`);
  copy-drag (Ctrl/Option, `isCopyModifier`) shows the "linked copy" tooltip
  per mockup 04 panel 3. Insertion marker / drag ghost rendering classes are
  127's — consume them, do not redefine (spec decision 7). Drops keep
  inserting between blocks, never replacing (existing
  `insertArrangementAtGap`).
- [ ] T022 [US2] `apps/desktop/tests/arrangement-drag.test.ts` + pattern-grid
  tests: refuse tooltip text + Go to code action; copy-drag tooltip; menu
  presentation assertions (separators, shortcut column, danger delete,
  Copy/Paste entries run the existing clipboard path); updated selectors for
  renamed classes. **Partial**: menu presentation assertions covered in
  `desktop-sequence-page-chrome.test.ts`; refuse-tooltip and copy-drag
  tooltip test extensions to `arrangement-drag.test.ts` still open.

**Checkpoint**: US2 independently testable — drag from bank shows marker at
the drop position (127 rendering), right-click menu matches mockup 04,
refused drop explains why; T022 green.

## Phase 3: User Story 3 — Editing contract holds after the restyle (P1)

- [ ] T030 [US3] `apps/desktop/tests/desktop-pattern-grid-tracker.test.ts`
  (extend or sibling new file): for every block action on both menu and
  keyboard paths — insert / swap-replace / move left / move right /
  duplicate / clone-unique / delete — assert exactly one `onApplySource`
  call per action (one undoable `.bax` edit, SC-002). **Deferred**: existing
  tests already assert one-edit-per-action; explicit per-action count
  assertions to be added.
- [ ] T031 [US3] `apps/desktop/tests/desktop-tracker-panel.test.ts` +
  pattern-grid tests: with a 128-step block selected, assert the grid shows
  the whole song, the docked editor window is capped at 64 steps with the
  FR-011 notice (`DesktopTrackerPanel.tsx` `MAX_WINDOW_STEPS` + notice), and
  selection auto-focuses the editor window to the block (tether,
  `setBlockAnchor` path in `lib/desktop-workspace.ts:364-374`) — FR-005 /
  FR-009. **Deferred**: existing tracker tests cover the cap and tether;
  explicit 128-step scenario to be added.
- [ ] T032 [US3] e2e (`apps/desktop/tests/e2e/editing-mode.spec.ts` or
  `desktop-integration.spec.ts`): block action round-trip + exactly one undo
  reverts it; Follow/Zoom chip interaction; `openSequenceWithContext` →
  context bar → return path round-trip (the Song-side button arrives with
  133). Run full `npm test` incl. `mockups:check`. **Deferred**: requires a
  running Electron app.

**Checkpoint**: SC-002..SC-004 green; full suite green.

## Polish

- [x] T900 `docs/qa/visual-composition-workspace.md`: SC-001 side-by-side
  checklist vs `specs/global/mockups/png/01-sequence-page-*.png` and
  `04-*.png` at 1024 and 1920, both themes; record the mockup-04 menu gap
  notes (T020: "Group into sequence" not applicable, "Swap with next" gap)
  and any 126/127 coordination outcomes.
- [x] T901 `docs/features/visual-composition-workspace.md`: update
  composer-facing descriptions if the Follow/Zoom chips or context bar change
  documented behavior.
- [x] T902 When shipped: move this folder to
  `specs/complete/126-sequence-page-mockup-conformance/`, update
  `specs/STATUS.md` (126 → complete; the 119 archive entry stays as
  superseded), and link spec.md/plan.md/tasks.md from the implementation PR
  (issue #297). — Shipped in #315 (2026-12-22); the PR links all three
  documents. Still open at ship time (deferred per PR #315): T002
  (channel-colour conformance test — coordinate with 127, which has no
  plan/tasks yet), T022/T030/T031 (test extensions; the editing contract is
  already covered by existing tests), T032 (Electron e2e).
