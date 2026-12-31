---
title: "Visual parse-error surfacing (Desktop): consistent error state on every Visual page"
id: 135
slug: "visual-parse-error-surfacing"
status: draft
authors:
  - "kadraman"
created: "2026-12-17"
updated: "2026-12-31"
issue: "https://github.com/kadraman/beatbax/issues/334"
area: desktop
related:
  - "specs/complete/091-desktop-devtools-and-diagnostics/spec.md"
  - "specs/complete/085-desktop-external-file-reload/spec.md"
  - "specs/complete/134-multi-cell-select-bulk-edit/spec.md"
---

# Feature Specification: Visual parse-error surfacing (Desktop)

> **Status: draft.** Opened 2026-12-17 from manual QA of 134: after the `.bax`
> source became invalid, only the Sequence page showed a "Song has errors"
> lane note, in an inconsistent spot; the Song page showed a generic
> "Could not read the song." notice on some paths only, and other Visual
> pages showed nothing.

## Summary

When the current `.bax` document fails to parse, every Visual page (Song,
Sequence, Pattern, Instrument, Mix) MUST show the same, predictable error
state: a status chip/indicator in the app bar (always visible, both modes)
plus a per-page banner naming the first parse error (line:column + message),
dismissible but reappearing on the next parse failure. Code mode keeps Monaco
markers as today. All Visual write-back stays blocked while the AST is stale
(current behavior — keep it).

## Problem

- Parse errors surface only in the Sequence view, as a lane-level note
  ("Song has errors. Fix it in the editor before arranging."), positioned
  next to a lane rather than as page state.
- Song page shows "Could not read the song." only on some paths.
- Pattern / Instrument / Mix pages show no indication; the user discovers
  the error only when an edit is refused or the transport misbehaves.

## Requirements (draft)

- **FR-001**: The app bar shows a persistent error indicator (e.g. a
  `status-error` chip with the error count) whenever the last parse failed,
  in both Visual and Code mode; clicking it opens/focuses Code mode at the
  first error.
- **FR-002**: Each Visual page renders a banner (mockup 15 dialog/notice
  convention, token-styled) with the first parse error `line:col — message`.
- **FR-003**: Visual write-back remains blocked while `ast` is null/stale
  (existing guard); the banner states that edits are paused.
- **FR-004**: The indicator clears on the next successful parse; no stale
  error state after fixing the text.

## Non-goals

- No new language diagnostics; parser error catalog unchanged.
- No changes to Monaco/Code mode error display.

## Success criteria

- SC-001: Introduce a syntax error in Code mode; Song/Sequence/Pattern/
  Instrument/Mix each show the banner and the app-bar chip; fixing the text
  clears both.
- SC-002: jsdom tests per page asserting the banner/chip presence and the
  write-back block.

## Decision log

- **2026-12-31 (maintainer, via planning review)** — T900 plan decisions
  resolved:
  1. **Banner shape**: one shared banner injected into `layoutHost`, visible
     in Visual mode only (CSS off `bb-mode-visual`). FR-002 is satisfied
     because only one page host is visible at a time — every Visual page
     shows the same banner. Per-page banners rejected (five copies of
     show/dismiss/reappear logic).
  2. **Chip placement**: new slot in the app-bar transport row (row 2), next
     to the page switcher; visible in both modes. The bottom status bar
     keeps its existing error/warning buttons unchanged.
  3. **Old strings**: parse-failure-specific strings retired once the banner
     lands ("Song has errors" lane note, "Could not read the song."
     notice). Non-parse notices and the grid's invalidation behavior are
     unchanged.
  4. **Failure coverage**: both hard parse errors and `valid:false`
     validation failures surface the chip + banner (first validation
     error).
  5. **Chip scope**: errors only; warnings stay on the bottom status bar.
