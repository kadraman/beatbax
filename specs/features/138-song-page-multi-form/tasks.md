# Tasks: Song page multi-form display and form editing (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Review gate**: plan decisions 4–9 are **PROPOSED** (spec open questions
3–5 + edge cases). Maintainer sign-off on those decisions is required before
Phase 2 (form editing) implementation; Phase 0–1 (app-core helpers +
multi-form display) can proceed independently.

## Phase 0: Foundation — app-core write-back helpers (blocks US2)

All three tasks share `packages/app-core/src/editor/section-form-writeback.ts`
and `packages/app-core/tests/section-form-writeback.test.ts` — run sequentially.

- [ ] T001 `packages/app-core/src/editor/section-form-writeback.ts` (additive):
  internal **form-reference scanner** — walks `listStatementSpans(source)`
  (`kind: 'channel'` / `'channel-auto'`) and locates `form <name>` tokens in
  each statement's code text (token-bounded, comment-aware, mirroring
  `renameSection`'s form-RHS rewrite). Then **`renameForm(source, ast,
  oldName, newName)`**: identifier validation
  (`/^[A-Za-z_][A-Za-z0-9_-]*$/`), collision refusal (`Form 'x' already
  exists.`), rewrites the FormStmt name token (loc-anchored) plus every
  referencing channel token atomically via `applyColumnEdits`. Returns
  `{ ok, reason?, nextSource }`. Extend
  `packages/app-core/tests/section-form-writeback.test.ts`: rename updates
  form + `channel N => … form …` + `channel auto … form …` tokens in one
  edit; re-parse confirms; comments and hyphenated lookalikes untouched;
  invalid identifier and collision refused with source unchanged.
- [ ] T002 Same file (additive): **`createForm(source, ast, options?)`** —
  name via `freeName(options.name?.trim() || 'main', new Set(Object.keys(ast.forms ?? {})))`
  (FR-005); section list defaults to all sections in declaration order;
  inserts `form <name> = <list>` after the last form statement (anchor via
  `ast.forms` locs; fallback after the last section block when no forms
  exist); returns the new `formName`. **`duplicateForm(source, ast,
  formName)`** — copies `sectionNames`, name via `freeName(formName, taken)`,
  inserts directly after the source form statement. Tests: collision-free
  names (`main` → `main2`, `alt` → `alt2`), declaration-order list, insertion
  position, round-trip through `parse`.
- [ ] T003 Same file (additive): **`deleteForm(source, ast, formName)`** —
  refuses when the T001 scanner finds any channel binding referencing the form
  (reason names the channels, FR-006); refuses when it is the last remaining
  form (plan decision 7); otherwise removes the FormStmt whole-line span
  (loc start → end line, covering a multi-line `defaults` clause) in one edit.
  Tests: refusal reasons with source untouched; multi-line `defaults` removal;
  round-trip through `parse`.

**Checkpoint**: app-core suite green (`npm test` in `packages/app-core`);
helpers are pure — one call = one `onApplySource` = one undo (FR-003).

## Phase 1: User Story 1 — See all forms (P1)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`:
  replace the single-form derivation (`const formName = Object.keys(model.forms)[0]`)
  with a per-form list in declaration order. Render **one form row per form**
  reusing the 133 markup (`.bb-song-page__form-row` → `.bb-song-page__form-name`
  prefix + `.bb-song-page__form` chips). Per form: its own FR-008 redundancy
  check against declaration order, its own show-toggle state
  (`Record<formName, boolean>`), and the full 133 chip interaction set
  parameterized by that row's form name — click select, double-click
  `onNavigateToSection`, drag reorder with `formGapIndex` insertion marker
  (`moveFormSection`), right-click chip menu (`duplicateFormSection` /
  `deleteFormSection`), keyboard arrows/Delete/Ctrl+D. Per-row drag/menu state
  keyed by form name. Sections row: union of all forms' sections in
  declaration order then unreferenced declared sections; `×N` repeat tags and
  `+ New section` target the first (primary) form; `×N` hidden when more than
  one form exists (plan decision 9); per-collapsed-form Show/Hide toggles at
  the Sections-row end labelled `+ Show <name>` / `− Hide <name>`, keeping
  133's exact `+ Show form` / `− Hide form` label when only one form exists
  (plan decision 4). The form name label stays display-only in this task.
- [ ] T011 [US1] `apps/desktop/src/renderer/src/styles.css` (additive, only if
  T010 needs it): multi-form row spacing and per-form toggle label styling in
  the existing `bb-song-page__` vocabulary, dark + light.
- [ ] T012 [US1] Tests — `apps/desktop/tests/desktop-song-page-chrome.test.ts`
  (additive): two-form song renders two rows in declaration order with name
  prefixes and chips; redundant form collapsed with its own named toggle,
  non-redundant form expanded; toggle reveals/hides its own row only;
  single-form songs keep the exact 133 markup and labels (existing tests
  unchanged and green); Sections row union + `×N` hidden with two forms;
  per-row chip context-menu duplicate/remove targets the correct form
  (`onApplySource` called once with that form's edit). Classic song (no
  forms) unchanged.

**Checkpoint**: US1 independently testable — two-form song renders both rows
at 1024/1280/1920, both themes; T012 green; existing song-page suites green.

## Phase 2: User Story 2 — Edit forms (P2)

- [ ] T020 [US2] `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`:
  interactive form name label — click opens an inline rename input (same
  pattern as the section rename input, `bb-song-page__rename`; Enter commits
  via `renameForm`, Escape/blur cancels); right-click opens the form context
  menu on the existing `.bb-pgrid__context-menu` vocabulary with `Rename…` /
  `Duplicate` / `Delete…`. Delete uses the two-step armed confirm (plan
  decision 5): first click arms (`Confirm delete`, danger styling), second
  click calls `deleteForm`, outside click/Escape disarms. **`+ New form`**
  button after the last form row calls `createForm` and expands/selects the
  new row (plan decision 6). Every successful helper call routes through
  exactly one `onApplySource(next, prev)`; refusal reasons surface in the
  existing `bb-song-page__notice` line with the source untouched.
- [ ] T021 [US2] `apps/desktop/src/renderer/src/styles.css` (additive):
  interactive affordances for the form name label (hover/cursor), the rename
  input reuse, and the armed (confirm) state of the danger menu item —
  existing vocabulary, dark + light.
- [ ] T022 [US2] Tests — `apps/desktop/tests/desktop-song-page-chrome.test.ts`
  (additive): rename via the name label calls `onApplySource` once with the
  form statement + channel tokens updated (round-trip: re-parse shows the new
  name); rename collision refused with notice, source untouched; `+ New form`
  adds a collision-free named row, expanded, one edit; Duplicate copies the
  section list under a suffixed name, one edit; Delete arms then confirms in
  one edit, and is refused with a reason notice when the form is
  channel-referenced or is the last form (source untouched); one undo per edit
  restores the prior text (assert via the `onApplySource` previous-value
  argument).

**Checkpoint**: US2 independently testable — every edit scenario round-trips
(SC-002); T022 green; full desktop suite green.

## Phase 3: Conformance and regression (SC-001–SC-003)

- [ ] T030 Full regression: `npm test` green from the repo root including
  `mockups:check`, `desktop-song-page.test.ts`,
  `desktop-song-page-chrome.test.ts`, and the app-core
  `section-form-writeback` / `song-page-model` suites. No coverage reduced
  (constitution VII).
- [ ] T031 `docs/qa/visual-composition-workspace.md`: extend the spec 133
  Song-page checklist with a two-form side-by-side pass vs
  `specs/global/mockups/png/02-song-page-*.png` at 1024/1280/1920, both
  themes (manual sign-off).

**Checkpoint**: SC-001–SC-003 green.

## Polish

- [ ] T900 `docs/features/visual-composition-workspace.md`: update the Song
  page section for multi-form — one row per form, form name label gestures
  (click rename, right-click menu), `+ New form`, per-form collapse toggles,
  and the per-channel playback fact (each `channel … form <name>` binding
  names the form it plays — plan decision 1).
- [ ] T901 `specs/features/138-song-page-multi-form/spec.md`: record the
  maintainer's decisions on plan items 4–9 (amend the open questions and the
  PROPOSED acceptance scenarios), then update `specs/STATUS.md` (138 status
  per the lifecycle in `specs/README.md`).
- [ ] T902 When shipped: move this folder to
  `specs/complete/138-song-page-multi-form/`, update `specs/STATUS.md`
  (138 → complete), and link spec.md/plan.md/tasks.md from the implementation
  PR (issue #320).
