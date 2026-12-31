# Implementation Plan: Visual parse-error surfacing (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-31 | **Branch**: `feat/135-visual-parse-error-surfacing`

## Summary

When the current `.bax` document fails to parse (or parses but fails
validation), surface one consistent error state everywhere: a persistent
error chip in the app bar (both modes, click → Code mode at the first error)
plus a single dismissible banner in the Visual workspace naming the first
error `line:col — message` and stating that edits are paused. Write-back
stays blocked while the AST is stale (existing gates — keep them). The
inconsistent per-page strings ("Song has errors" lane note, "Could not read
the song." notice) are retired in favour of the shared banner.

The parse-failure state is already centralized — this spec is mostly
presentation wiring over existing stores, not new state machinery.

Codebase facts established during planning (2026-12-31):

- **Stores**: `parseStatus` atom (`'idle'|'parsing'|'success'|'error'`)
  (`packages/app-core/src/stores/editor.store.ts:24`) and `validationErrors`
  (`:33`); error shape `ValidationIssue` with `loc.start/{line,column}`
  (`packages/app-core/src/types/validation.ts:11-21`). Parser errors are
  pushed with `loc` in `emitParse`
  (`packages/app-core/src/app/create-app-context.ts:71-78`).
- **Dual failure path**: hard `parse:error`
  (`create-app-context.ts:110,134,185`) **and** `parse:success` with
  `valid:false` (`:174`) both set `parseStatus` to `'error'`. Subscribing to
  the stores covers both — do not wire only to the `parse:error` event.
- **The `parse:error` event payload carries only `{error, message}` — no
  loc** (`create-app-context.ts:110`). Read `validationErrors[0].loc` from
  the atom for line/col; do not extend the event payload.
- **Page wiring** (imperative handles, not stores): `parse:success` handler
  `apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1580`,
  `parse:error` handler `:1658`; validation-invalid also invalidates pages
  (`:1613-1616`).
- **App bar**: `mountAppBarChrome`
  (`apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx:26-69`);
  transport row appends `modeSlot, pageSlot, transportSlot` (`:65`). The
  bottom StatusBar already subscribes to `parseStatus`
  (`apps/desktop/src/renderer/src/components/shell/status-bar.ts:377-387`)
  and has clickable error/warning count buttons (`:177-197`) — the new chip
  is app-bar chrome per FR-001; the status bar stays as-is.
- **No shared Visual page shell**: five independent page hosts under
  `layoutHost` (`desktop-workspace.ts:179-183`), visibility toggled by
  `applyVisualPage` (`:1221-1257`). `layoutHost` carries the
  `bb-mode-visual` class in Visual mode (`:1158-1177`) — banner visibility
  can be pure CSS (`.bb-mode-visual …`), no JS toggling.
- **Click-to-code precedent**: the pattern grid's `onJumpToLine`
  (`desktop-workspace.ts:384-390`) — `applyEditingMode('code')`,
  `monacoEditor.setPosition({lineNumber, column:1})`,
  `revealLineInCenter(line)`, `focus()`.
- **Banner precedent**: `showFileReloadBanner` /
  `dismissFileReloadBanner`
  (`apps/desktop/src/renderer/src/lib/file-reload-banner.ts:12-56`) —
  module-level current banner, dismissible, `role="status"`.
- **Tokens**: `--bb-color-status-danger` and
  `--bb-color-status-danger-subtle` exist in `@beatbax/ui-tokens`
  (`packages/ui-tokens/src/tokens.css:51,55`; dark-theme override `:182`).
  The inline-notice token pattern is `.notice`
  (`specs/global/mockups/vocab.css:760`), mirrored in-app by
  `.bb-song-page__empty-notice`
  (`apps/desktop/src/renderer/src/styles.css:832-846`).
- **Strings to retire**: "Song has errors…" set at
  `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx:906`
  and rendered at `:1612` and `:2267-2269`; "Could not read the song." set at
  `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx:285,315`
  (rendered `:1047,1277`). The Song-page notice mechanism itself
  (`.bb-song-page__notice`) is shared with non-parse edit refusals
  ("text changed", "not supported") — those stay.
- **Write-back gates (FR-003, existing — keep)**: `applyVisualEdit`
  previous-match gate (`desktop-workspace.ts:324-356`); tracker clears its
  editable AST on failure
  (`apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx:606-617`);
  mixer previous-match gate (`desktop-workspace.ts:847-857`).
- **Tests today**: no test asserts either error string. Harness pattern for
  driving parse state into pages: `setParseState(source, ast)`
  (e.g. `apps/desktop/tests/desktop-tracker-panel.test.ts:55`);
  store-driven tests can set the nanostore atoms directly.

## Plan decisions (maintainer review requested — T900)

1. **One shared banner vs per-page banners** (FR-002). Proposed: a single
   banner injected as the first child of `layoutHost`, visible only in Visual
   mode via the `bb-mode-visual` class. Only one page host is visible at a
   time, so every Visual page shows the same banner — SC-001 reads "each
   show the banner", which this satisfies with one implementation instead of
   five duplicated ones. Per-page banners rejected: five components, five
   copies of dismiss/reappear logic.
2. **Chip placement** (FR-001). Proposed: a new slot in the app-bar
   transport row (`AppBar.tsx:65`), next to the page switcher — visible in
   both modes because the app bar is mode-independent. The bottom StatusBar
   error count buttons remain untouched.
3. **Retirement scope for old strings**. Proposed: remove the
   parse-failure-specific strings (pattern-grid arrange-status note,
   Song-page parse notice) once the banner lands; keep the grid's
   empty-state/snapshot invalidation behavior and all non-parse notices.
   The grid's "lanes will return after a successful parse" messaging moves
   into the banner body.
4. **Validation-invalid parses** (`valid:false`): the banner and chip show
   the first *validation* error the same way as a hard parse error — the
   stores already merge both paths. No special-casing.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer), `packages/app-core`
  (stores — read-only consumption, no changes expected)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest via `npm test` (desktop: `jest --config ./jest.config.cjs`)
- **Client profile**: desktop-full; web-lite out of scope
- **Performance / constraints**: store subscriptions only; no polling; banner
  and chip render from `parseStatus`/`validationErrors` atoms

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — presentation
      only; parser error catalog unchanged (spec non-goal)
- [x] AST / ISM / scheduler / expansion impact identified — none; no parser,
      AST, or write-path changes; write-back gates untouched
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
- [x] Determinism and compatibility preserved — no behavior change to parse,
      expand, schedule, or export; error *surfacing* only
- [x] Tests planned — jsdom suite for chip/banner/write-back block (SC-002);
      existing suites kept green

**Exceptions**: none.

## Project structure

```
apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx              error-chip slot in transport row
apps/desktop/src/renderer/src/features/app-bar/parse-error-chip.ts     (new) chip component + store subscription
apps/desktop/src/renderer/src/lib/parse-error-banner.ts                (new) shared banner show/dismiss/update
apps/desktop/src/renderer/src/lib/desktop-workspace.ts                 mount banner into layoutHost; wire chip click → code mode
apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx  retire parse-failure arrange-status strings
apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx    retire parse-failure notice strings
apps/desktop/src/renderer/src/styles.css                               banner/chip vocabulary, token-only (122)
apps/desktop/tests/desktop-parse-error-surfacing.test.ts               (new) jsdom SC-002
```

## Implementation

### AST changes

None.

### Parser / grammar changes

None (spec non-goal: parser error catalog unchanged).

### CLI changes

None.

### Desktop / web UI changes

- **Chip (FR-001/FR-004)**: new `parse-error-chip.ts` subscribes to
  `parseStatus` + `validationErrors`; renders a danger-token chip with the
  error count when `parseStatus === 'error'`, hidden otherwise (auto-clear
  on next successful parse — FR-004). Click handler reuses the
  `onJumpToLine` pattern (`desktop-workspace.ts:384-390`): switch to Code
  mode, `setPosition`/`revealLineInCenter` at
  `validationErrors[0].loc.start`, focus the editor. Mounted into the new
  `AppBar.tsx` transport-row slot.
- **Banner (FR-002/FR-003)**: new `parse-error-banner.ts` modeled on
  `file-reload-banner.ts` — `showParseErrorBanner(issue)`,
  `dismissParseErrorBanner()`; mounted as first child of `layoutHost`
  (`desktop-workspace.ts:179-183`); visibility pure CSS off
  `bb-mode-visual` (`:1158-1177`). Content: first error
  `line:col — message` from `validationErrors[0]` plus an "edits are paused
  until the text parses" line (FR-003). Dismissible; re-shown on each new
  failure (store subscription re-triggers show); auto-hidden on success.
  Styles follow the `.notice` token pattern with
  `--bb-color-status-danger(-subtle)`; token-only per 122.
- **String retirement**: pattern-grid arrange-status parse strings
  (`DesktopPatternGrid.tsx:906,1612,2267-2269`) and Song-page parse notice
  (`DesktopSongPage.tsx:285,315`) removed; invalidation behavior
  (snapshot/rows clearing) preserved; non-parse notices untouched.

### Export changes

None.

### Documentation updates

- `docs/qa/` — record the SC-001 manual scenario result (Visual QA checklist
  for the desktop workspace; cf. `docs/qa/visual-composition-workspace.md`).
- No grammar/chip docs affected.

## Testing strategy

### Unit tests

- `apps/desktop/tests/desktop-parse-error-surfacing.test.ts` (new, jsdom):
  chip appears on `parseStatus='error'` in both modes and clears on success;
  banner shows `line:col — message` from `validationErrors[0]`; banner
  dismiss + reappear on next failure; write-back block while AST stale
  (existing `setParseState(source, null)` harness); chip click routes to Code
  mode at the first error (mock Monaco `setPosition`/`revealLineInCenter`);
  validation-invalid path (`valid:false`) shows the same state.

### Integration tests

- Per-page presence: with the banner in `layoutHost`, assert banner visible
  with each of the five page hosts active (song/sequence/pattern/instrument/
  mix) — drive via the existing page-switching harness.
- Existing suites (`desktop-tracker-panel.test.ts`,
  `desktop-song-page.test.ts`, pattern-grid suites) updated for the retired
  strings and kept green.

### Manual / QA

- SC-001 scenario: introduce a syntax error in Code mode → all five Visual
  pages show banner + app-bar chip; fix the text → both clear. Record in
  `docs/qa/`.

## Migration and compatibility

No migration. Users see a consistent error state where previously some pages
showed nothing; write-back blocking behavior is unchanged.

## Open implementation questions

1. Plan decisions 1–4 above (shared banner, chip placement, retirement
   scope, validation-invalid coverage) — maintainer sign-off at T900 before
   Phase 2 string retirement.
2. Whether the chip should also show a warning count for
   `validationWarnings` (spec scopes FR-001 to errors only — proposed: errors
   only, warnings stay on the status bar).
