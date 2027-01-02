# Tasks: Visual parse-error surfacing (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[FR-nnn]**: maps to a requirement in spec.md (this spec has no user
  stories; FR tags are used instead of US tags)

**Ordering note**: independent of 128/129/130/131 — can land at any time.
All plan decisions resolved by the maintainer 2026-12-31 (see plan.md);
implementation may proceed.

## Phase 0: Foundation

- [x] T000 [P] `apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx`:
  add an error-chip host slot to the transport row (`:65`, next to
  `pageSlot`) — an empty `<span>` the chip mounts into; visible in both
  modes (the app bar is mode-independent).
- [x] T001 [P] `apps/desktop/src/renderer/src/lib/parse-error-banner.ts`
  (new): shared banner module modeled on
  `apps/desktop/src/renderer/src/lib/file-reload-banner.ts:12-56` —
  `showParseErrorBanner(issue: ValidationIssue)`,
  `dismissParseErrorBanner()`, module-level current-banner tracking;
  `role="status"`, label + message + dismiss button; content is
  `line:col — message` from `issue.loc.start` plus an "edits are paused
  until the text parses" line (FR-003). Token-only styles in
  `apps/desktop/src/renderer/src/styles.css` following the `.notice` pattern
  (`specs/global/mockups/vocab.css:760`) with
  `--bb-color-status-danger(-subtle)`
  (`packages/ui-tokens/src/tokens.css:51,55`); hidden unless the host
  carries `bb-mode-visual` (pure CSS —
  `apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1158-1177`).

**Checkpoint**: chip slot exists; banner module shows/dismisses on demand in
jsdom.

## Phase 1: App-bar error chip (FR-001, FR-004)

- [x] T010 [FR-001] `apps/desktop/src/renderer/src/features/app-bar/parse-error-chip.ts`
  (new): chip component subscribing to `parseStatus` and `validationErrors`
  (`packages/app-core/src/stores/editor.store.ts:24,33`); renders a danger
  chip with the error count when `parseStatus === 'error'`, hidden
  otherwise. Covers **both** failure paths — hard `parse:error` and
  `parse:success` with `valid:false`
  (`packages/app-core/src/app/create-app-context.ts:110,174`) — by reading
  the stores, not the event payload (the `parse:error` payload has no loc,
  `create-app-context.ts:110`; read `validationErrors[0].loc`).
- [x] T011 [FR-001] Chip click → Code mode at the first error: reuse the
  `onJumpToLine` pattern
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:384-390`) —
  `applyEditingMode('code')`, `monacoEditor.setPosition` at
  `validationErrors[0].loc.start`, `revealLineInCenter`, `focus()`. Wire in
  `desktop-workspace.ts` where the chip is mounted (T000 slot).
- [x] T012 [FR-004] Verify auto-clear: next successful parse
  (`parseStatus === 'success'`) hides the chip and banner with no stale
  error state; include the validation-invalid → valid transition.

**Checkpoint**: FR-001/FR-004 independently testable — chip appears on
failure in both modes, click jumps to the first error, success clears.

## Phase 2: Shared banner + string retirement (FR-002, FR-003)

- [x] T020 [FR-002] Mount the banner (T001) as first child of `layoutHost`
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:179-183`);
  subscribe to `parseStatus`/`validationErrors` in `desktop-workspace.ts`:
  on failure show with `validationErrors[0]`, on success dismiss. Banner
  reappears on each new failure after a dismiss (store re-trigger).
- [x] T021 [FR-002] Retire the pattern-grid parse-failure strings
  (`apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx:906`
  set, `:1612` and `:2267-2269` render): remove the "Song has errors…"
  arrange-status text now carried by the shared banner; **preserve** the
  snapshot/rows invalidation behavior (`invalidateSource` `:895-906`) and
  the empty-state layout. Move the "lanes return after a successful parse"
  explanation into the banner body (T001).
- [x] T022 [FR-002] Retire the Song-page parse-failure notice
  (`apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx:285,315`,
  rendered `:1047,1277`): the parse-failure case is covered by the banner;
  **keep** the `.bb-song-page__notice` mechanism for non-parse edit
  refusals ("text changed", "not supported", "positive integer") and the
  stale-model-keep behavior in `update()` (`:189-208`).
- [x] T023 [FR-003] Regression pass on write-back blocking: `applyVisualEdit`
  previous-match gate (`desktop-workspace.ts:324-356`), tracker AST clearing
  (`DesktopTrackerPanel.tsx:606-617`), mixer gate
  (`desktop-workspace.ts:847-857`) unchanged; banner states edits are paused.

**Checkpoint**: FR-002/FR-003 independently testable — every Visual page
shows the same banner with the first error; edits stay blocked; old
inconsistent strings gone.

## Phase 3: Tests + conformance (SC-001, SC-002)

- [x] T030 [P] `apps/desktop/tests/desktop-parse-error-surfacing.test.ts`
  (new, jsdom): chip presence/clearing in both modes; banner content
  `line:col — message`; dismiss + reappear on next failure; write-back block
  while AST stale (existing `setParseState(source, null)` harness, cf.
  `apps/desktop/tests/desktop-tracker-panel.test.ts:409-417`); chip click →
  Code mode at first error (mock Monaco `setPosition`/`revealLineInCenter`);
  validation-invalid (`valid:false`) path shows the same state.
- [x] T031 [P] Per-page presence: banner visible with each of the five page
  hosts active (song/sequence/pattern/instrument/mix) via the existing
  page-switching harness; Code mode shows no banner (Monaco markers
  unchanged).
- [x] T032 [P] Update existing suites for the retired strings
  (`desktop-song-page.test.ts`, pattern-grid suites, tracker suites); full
  `npm test` including `mockups:check`; token audit
  (`apps/desktop/scripts/audit-tokens.mjs`) if styles were added; no
  coverage reduced (constitution VII).
- [x] T033 Manual QA SC-001 (run by maintainer 2027-01-01; findings became the Phase 4 amendment T040-T044): introduce a syntax error in Code mode →
  Song/Sequence/Pattern/Instrument/Mix each show banner + chip; fix the
  text → both clear. Record in `docs/qa/` (desktop Visual QA checklist).

**Checkpoint**: SC-001/SC-002 green.

## Phase 4: Review amendment (maintainer feedback 2027-01-01)

- [x] T040 `apps/desktop/src/renderer/src/lib/parse-error-banner.ts`:
  banner message becomes a link-style button that jumps to Code mode at
  the error location (`onNavigate`); multi-error failures show
  `Error N of M` with wrap-around prev/next arrows instead of first-only;
  hint shortened to "Edits are paused until the text parses."
- [x] T041 `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`:
  share one `jumpToIssue` between the chip and the banner; toggle
  `bb-status-bar--visual` on the status bar host in `applyEditingMode`.
- [x] T042 Mode division (one error indicator per mode): chip hides in
  Code mode (`app-bar.css` off `bb-app-bar--visual`); status-bar error
  button hides in Visual mode (`styles.css` off `bb-status-bar--visual`),
  warning button stays. Warnings remain errors-only in Visual mode.
- [x] T043 Tests: 24 jsdom tests in
  `apps/desktop/tests/desktop-parse-error-surfacing.test.ts` (cycling,
  message link, reset-on-new-failure, mode-division CSS contracts);
  full desktop suite green (887 tests).
- [x] T044 Spec decision log + FR-001/FR-002 amended; QA checklist rows
  updated in `docs/qa/visual-composition-workspace.md`.

## Phase 5: Second review amendment (maintainer feedback 2027-01-01)

- [x] T050 `desktop-workspace.ts` `jumpToIssue`: defer the cursor move
  past the mode switch's layout pass (double rAF) and clamp to the
  model's line count — the editor pane is display:none in Visual mode,
  so the immediate reveal/focus scrolled to the bottom of the file
  instead of the error line.
- [x] T055 (follow-up to T050, maintainer confirmed): extracted the
  deferred jump into a shared `jumpToLineColumn(line, column)` helper;
  the pattern grid's `onJumpToLine` (spec 127 "Go to code") now routes
  through it, fixing the same hidden-layout bug there.
- [x] T051 Banner layout: arrows before the message, disabled at the
  first/last error (no wrap-around); position label `N of M`; hint
  right-aligned next to Dismiss; line:col kept (data verified accurate).
- [x] T052 Status bar: new pure `lib/parse-status-text-policy.ts`;
  parse-status text suppressed in Visual mode and stale parse text
  cleared on mode switch (`status-bar.ts`). Extracted as a pure module
  because the StatusBar import chain needs a newer TS target than the
  jest transform allows.
- [x] T053 Tests: 28 jsdom tests; full desktop suite green (891 tests).
- [x] T054 Spec decision log + QA checklist updated.

## Implementation notes (2026-12-31)

- The store subscription lives in the modules — `attachParseErrorBanner(host)`
  (`lib/parse-error-banner.ts`) and `mountParseErrorChip(host, { onActivate })`
  (`features/app-bar/parse-error-chip.ts`) — rather than inline in
  `desktop-workspace.ts` (T020's letter). Same wiring; the workspace just
  mounts both and pushes the cleanups. Reason: no existing jsdom harness
  mounts `createDesktopWorkspace` (Monaco/Electron), so module-owned
  subscriptions are what make SC-002 directly testable.
- The banner also surfaces resolve/throw failures (`parseStatus='error'`
  with no published `validationErrors`, `create-app-context.ts`) with a
  generic message instead of staying silent.
- Full desktop suite: 880 passed, 1 failed —
  `user-chip-plugin-install › times out when plugin top-level code never
  finishes` fails identically on the base commit (pre-existing, unrelated).
- `mockups:check` and `scripts/audit-tokens.mjs` clean; `typecheck:web`
  clean; eslint error count on touched files unchanged from base (83
  pre-existing).

## Polish

- [x] T900 (resolved 2026-12-31): shared banner in `layoutHost`; chip in
  the app-bar transport row; parse-failure strings retired; `valid:false`
  covered; errors-only chip. Outcomes recorded in `spec.md` decision log
  and `plan.md`.
- [x] T901 When shipped: move folder to
  `specs/complete/135-visual-parse-error-surfacing/`, update
  `specs/STATUS.md`, and link spec.md/plan.md/tasks.md from the
  implementation PR (issue #334).
  (Done: shipped in #343; folder moved and STATUS.md updated 2027-01-01.)
