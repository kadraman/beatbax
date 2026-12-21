# Implementation Plan: Sequence page mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-21 | **Branch**: `feat/126-sequence-page-mockup-conformance`

## Summary

Restyle the Sequence page to shared mockups 01/04: a grid-tools row with
interactive Follow/Zoom chips, an "Opened from Song" context bar, the
Pattern-only bank drawer presentation, and the right-click context menu per
mockup 04 — all ported onto the `vocab.css` reference values as app classes in
`styles.css` (the same approach shipped in 121: vocab values are the
reference, not copied pixels-for-pixel). Lane/block internals, ruler,
insertion marker and drag ghost rendering inside the grid are owned by 127;
the Song-page side of the Edit-sequence path is owned by 133. Editing
semantics are untouched and verified (the contract absorbed from 119): one
undoable `.bax` edit per block action, the 64-step display cap with its
notice, and auto-focus of the step-editor window on block selection.

## Resolved decisions (2026-12-21, recorded in spec.md)

1. Auto-focus tether kept (119 OQ1); step editor stays docked; no
   split/trim/modifier popovers; long-sequence usability is verify + polish
   only (existing zoom/auto-follow/64-step cap); no focus-selected affordance
   beyond the tether chip (119 OQ2); FM-1 out of scope.
2. Follow/Zoom grid-tools chips are **interactive**, wired to existing state:
   the Follow chip toggles `settingPatternGridAutoFollow`; the Zoom chip is
   the existing `bb-pgrid__zoom-actions` toolbar relocated and restyled as
   the mockup's "Zoom: \<mode\>" chip (spec decision 6).
3. Drag presentation split with 127: marker/ghost rendering in-grid → 127;
   bank-drawer drag source, drop targeting, refused-drop reason tooltip → 126
   (spec decision 7).
4. Song-page clauses of old 126 FR-007 (one sequence per role, wrapper-only
   Pattern source, Edit sequence button) are owned by 133 and removed from
   this spec; 126 keeps the Sequence-page side (context bar + return action)
   plus the open-with-context trigger API (spec decision 9).
5. Spec 119 is archived as superseded; its contract lives in this spec as
   US3 / FR-003..FR-009 / SC-002.
6. **Context-bar trigger is API-first** (spec decision 9): 126 lands
   `openSequenceWithContext(...)` + return wiring in `desktop-workspace.ts`,
   tested through the API; 133's Edit-sequence button is a thin caller;
   126 lands before 133. No temporary dev entry (constitution II).
7. **The Zoom chip is the existing toolbar, not a new control** (spec
   decision 6, revised after code review): `bb-pgrid__zoom-actions`
   (− / Auto / Fit / +, `DesktopPatternGrid.tsx:1930-1968`, plus
   Ctrl/Cmd+scroll wheel zoom at `:1374`) is relocated into the grid-tools
   row and restyled as the mockup chip. Supersedes the earlier keep-both
   assumption.
8. **FR-001 reads as the 121 precedent** (spec wording amended): the
   vocab.css vocabulary mirrored as app `bb-pgrid__*` classes, vocab.css
   values as reference — the app never links the generated mockup stylesheet.
9. **Mockup-04 menu entries without an existing action are QA gap notes**
   (spec decision 10); "Group into sequence" is not applicable on this page.
10. **126 lands the shared bank-drawer restyle first** (spec decision 11);
    its drawer class names are the contract for 131/133.

## Technical context

- **Packages / surfaces**: `apps/desktop` renderer only —
  `features/pattern-grid/DesktopPatternGrid.tsx` (page chrome, context menu,
  drag targeting), `features/bank-drawer/DesktopBankDrawer.tsx` (drawer
  presentation), `features/tracker/DesktopTrackerPanel.tsx` (verification
  only — 121 shipped its restyle), `lib/desktop-workspace.ts` (host wiring:
  Banks toggle, `openSequenceWithContext`, return path),
  `lib/arrangement-drag.ts` / `lib/desktop-arrangement-edits.ts` (unchanged
  write paths), `styles.css` (new `bb-pgrid` vocabulary section).
  `packages/app-core` untouched; channel colours already come from
  `@beatbax/ui-tokens/channel-meta` (`getChannelColor`, imported by the grid
  today).
- **Language**: TypeScript (strict), ESM; React function components as today.
- **Testing**: Jest (jsdom) via `npm test`; e2e under
  `apps/desktop/tests/e2e/`; `npm run mockups:check` drift guard stays green.
- **Client profile**: desktop-full. Web-lite and Code Mode untouched.
- **Performance / constraints**: the grid re-renders on playhead ticks; the
  class vocabulary must not add per-cell layout work (no measuring, no new
  observers) — same constraint as 121. Light + dark themes required.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — rendering and
      presentation only; every displayed value already parses from `.bax`
      today; no new editing actions (spec non-goals).
- [x] AST / ISM / scheduler / expansion impact identified — none; write paths
      (`editArrangement` → `onApplySource` → one undoable Monaco edit) are
      untouched (FR-006).
- [x] Plugins remain isolated; core does not gain plugin dependencies — the
      chip colour source is the existing `ui-tokens` package.
- [x] Determinism and compatibility preserved — no write path, store schema,
      or file format change; the Follow/Zoom chips wire to already-existing
      view state (FR-008), not editing behavior.
- [x] Tests planned for new behavior — jsdom class/structure assertions per
      FR, editing-contract verification (SC-002), channel-colour conformance
      extension with 127, full suite green per phase.

**Exceptions**: none.

## Project structure

```
apps/desktop/src/renderer/src/
  styles.css                                    new bb-pgrid page-chrome section (dark + light)
  features/pattern-grid/DesktopPatternGrid.tsx  grid-tools row, context bar, context menu restyle, drag refuse presentation
  features/bank-drawer/DesktopBankDrawer.tsx    drawer presentation per mockup 01 (shared with 120/131/133)
  features/tracker/DesktopTrackerPanel.tsx      verification only (tether chip, 64-step cap notice)
  lib/desktop-workspace.ts                     host wiring: Banks toggle, openSequenceWithContext, return path
apps/desktop/tests/
  desktop-sequence-page-chrome.test.ts         new: tools row, context bar, menu presentation, openSequenceWithContext
  desktop-pattern-grid-autofollow.test.ts       extend: Follow chip toggles the setting
  desktop-pattern-grid-tracker.test.ts         extend: one-undo-per-action, tether
  desktop-tracker-panel.test.ts                extend: 64-step cap notice intact
  arrangement-drag.test.ts                     extend: refuse tooltip, copy-drag presentation
  channel-color-conformance.test.ts            extend with 127: lanes/blocks/chrome
  e2e/editing-mode.spec.ts or desktop-integration.spec.ts  extend: round-trip + undo
docs/qa/visual-composition-workspace.md        SC-001 side-by-side checklist + gap notes
docs/features/visual-composition-workspace.md  update if composer-facing descriptions change
```

## Implementation

### Shared CSS vocabulary (with 127)

One new `bb-pgrid` section in `apps/desktop/src/renderer/src/styles.css`,
mirroring `specs/global/mockups/vocab.css` / `src/vocab-layout.css` values as
the reference (121 precedent — the app never links the generated mockup
stylesheet). 126 owns the page-chrome classes (tools row, context bar, menu,
drawer additions); 127 owns the lane/block cell classes. Channel colour
arrives as a `--bb-channel` custom property set once per lane from
`getChannelColor(chip, channelId)` — no inline colour styles. Both specs touch
`styles.css`: the shared section lands once, in whichever PR goes first; the
other reuses it (coordinate per spec Assumptions). Existing `bb-pgrid__*`
rules shrink to layout-only as classes migrate; selector renames are listed
per task so jsdom tests update in the same PR. Per spec decision 11, the
drawer class names defined here are the contract that 131/133 rebase onto.

### Grid-tools row (FR-008, US1 scenario 6)

New row above the ruler in `DesktopPatternGrid.tsx`, per mockup 01:

- **Banks toggle** — calls the same drawer toggle as the toolbar Banks button
  (`view.toggleBankDrawer` → `bankDrawer?.toggle()` in
  `lib/desktop-workspace.ts:548-550`); exposed to the grid via a new option
  callback (e.g. `onToggleBankDrawer`) wired in `desktop-workspace.ts`.
- **"Patterns within the selected sequence"** label (static text).
- **Follow chip** — reflects and toggles `settingPatternGridAutoFollow`
  (existing store setting, currently exposed only in
  `features/settings/general.tsx`); lit state per mockup. New wiring, no new
  behavior.
- **Zoom chip** — the existing `bb-pgrid__zoom-actions` toolbar
  (`DesktopPatternGrid.tsx:1930-1968`: − / Auto / Fit / + with `aria-pressed`
  mode display, plus Ctrl/Cmd+scroll wheel zoom at `:1374`) is relocated into
  this row and restyled as the mockup's "Zoom: \<mode\>" chip. No parallel
  new control; steppers, modes and wheel zoom are preserved (spec decision 6).

### Context bar (FR-007, US1 scenario 5)

New "Opened from Song" bar above the grid-tools row: tag + trail
(`section › role ›`) + sequence name + **← Song** return button, per mockup
01. The grid gains an optional `setSequenceContext(info | null)` handle
method; `desktop-workspace.ts` stores the context and passes the return
action. The bar renders only when context is set. Per spec decision 9, 126
also lands the workspace-level `openSequenceWithContext({section, role,
sequence})` API (sets the context, switches to the Sequence page) plus the
return-path wiring, tested through that API in jsdom/e2e; 133's Edit-sequence
button later becomes a thin caller. No temporary dev entry (constitution II).
Land order: 126 before 133.

### Bank drawer presentation (FR-007, US1 scenario 4)

`DesktopBankDrawer.tsx` restyled per mockup 01: search field, chip groups,
used ×N / Unused / silence tags, note mini-strips, pinned/closes-after-drop
hint, and the 1024 px overlay mode (scrim, Escape, focus return to the Banks
toggle, closes after a drop). Behavior is unchanged: focus per page already
comes from `bankFocusForPage` (`@beatbax/app-core/utils/visual-page`), the
drag source already calls `setArrangeDrag` (`lib/arrangement-drag.ts`), and
`closeOnDrop` already exists. The drawer is shared with 120/131/133: per spec
decision 11, 126 lands the shared restyle first and its class names are the
contract that 131 (new bank content) and 133 (Song focus) rebase onto; 126's
drawer diff stays presentation-only (classes + overlay mode, no model
changes).

### Context menu (FR-003, US2)

`bb-pgrid__context-menu` restyled to the mockup 04 `.menu` vocabulary:
panel with separators grouping edit / move / duplicate / insert-replace /
clipboard / delete, shortcut column, danger styling on Delete, and the
provisional-shortcuts footer note. Menu content stays the existing
`blockCommandsFor` set (edit / left / right / dup / del / clone / swap /
insert / goto); **Copy** and **Paste after** are surfaced as menu entries
calling the existing clipboard path (`runBlockKey` Ctrl+C / Ctrl+V) — same
actions, new presentation. Mockup 04 entries with no existing action for a
Sequence-page block are recorded in the QA checklist, not implemented
(FR-006; non-goal: new editing actions; spec decision 10): "Group into
sequence" as *not applicable on this page* (blocks here already live inside a
sequence; the action lives on Song, `DesktopSongPage.tsx:799`, for grouping
patterns into a wrapper), and "Swap with next" as a gap (move left/right
already cover reordering) with a follow-up only if QA asks. Open/close paths
(right-click, Shift+F10, Escape, outside click) unchanged.

### Drag presentation — 126 side (FR-002, US2)

- Refused drops on read-only (`cat()`) lanes: `refuse` outline plus the reason
  tooltip with a **Go to code** action per mockup 04 panel 4 (restyle of the
  existing refusal path; `inspectArrangementTarget` already supplies the
  reason and line).
- Copy-drag (Ctrl/Option modifier, `isCopyModifier`): "linked copy" ghost
  label and tooltip per mockup 04 panel 3 — ghost rendering classes owned by
  127; 126 owns the tooltip text/presentation.
- Drops insert between blocks, never replace (existing
  `insertArrangementAtGap` behavior) — verified, not changed.

### Step editor verification (FR-004/FR-005/FR-009, US3)

No restyle — 121 shipped the step editor. Verify after the grid changes: the
tether chip (Ch · seq · steps x–y) in `DesktopTrackerPanel.tsx`, the 64-step
cap notice (FR-011, `MAX_WINDOW_STEPS` at
`DesktopTrackerPanel.tsx:162` + notice at `:1186`), and auto-focus of the
editor window on block selection (`setBlockAnchor` path in
`lib/desktop-workspace.ts:364-374`).

### Editing-contract verification (US3, SC-002)

Assert, for every block action on both the menu and keyboard paths
(insert / swap-replace / move left-right / duplicate / clone-unique / delete):
exactly one `onApplySource` call per action = one undoable `.bax` edit.
Assert a 128-step block selection shows the whole-song grid, the capped
editor window with notice, and the auto-focused tether.

## Testing strategy

### Unit / jsdom

- New `apps/desktop/tests/desktop-sequence-page-chrome.test.ts`: tools row
  renders; Follow chip reflects + toggles the existing setting; Zoom chip
  presents the relocated zoom toolbar and reflects `zoomMode`; context bar
  renders when context is set and its return action fires;
  `openSequenceWithContext` sets context and switches page (API-level test);
  menu presentation (separators, shortcut column, danger delete, Copy/Paste
  entries).
- Extend `desktop-pattern-grid-autofollow.test.ts` (Follow chip ↔
  `settingPatternGridAutoFollow`), `desktop-pattern-grid-tracker.test.ts`
  (one-undo-per-action, tether), `desktop-tracker-panel.test.ts` (cap notice
  intact), `arrangement-drag.test.ts` (refuse tooltip, copy-drag
  presentation), `channel-color-conformance.test.ts` with 127.

### Integration / e2e

- Extend `apps/desktop/tests/e2e/editing-mode.spec.ts` (or
  `desktop-integration.spec.ts`): block action round-trip + exactly one undo
  reverts it; Follow/Zoom chip interaction; `openSequenceWithContext` →
  context bar → return path round-trip (the Song-side button arrives with
  133).

### Manual / QA

- `docs/qa/visual-composition-workspace.md`: side-by-side vs
  `specs/global/mockups/png/01-sequence-page-*.png` and `04-*.png` at 1024 and
  1920, both themes (SC-001); record the mockup-04 menu gap notes (spec
  decision 10).
- `npm test` including `mockups:check` stays green; if any vocab value
  changes, regenerate mockups in the same PR (mockups README rule).

## Migration and compatibility

None — rendering and presentation only. No write path, store schema, or file
format change. Existing jsdom tests that select on renamed `bb-pgrid__*`
classes are updated in the same PR as each rename (listed per task).

## Open implementation questions

None — all five were resolved 2026-12-21 (Resolved decisions 6-10; spec
decisions 9-11): API-first context trigger, zoom toolbar relocation, FR-001
wording amended, menu gap notes, drawer restyle lands with 126 first.
