---
title: "Visual parse-error surfacing (Desktop): consistent error state on every Visual page"
id: 135
slug: "visual-parse-error-surfacing"
status: complete
authors:
  - "kadraman"
created: "2026-12-17"
updated: "2027-01-01"
issue: "https://github.com/kadraman/beatbax/issues/334"
area: desktop
related:
  - "specs/complete/091-desktop-devtools-and-diagnostics/spec.md"
  - "specs/complete/085-desktop-external-file-reload/spec.md"
  - "specs/complete/134-multi-cell-select-bulk-edit/spec.md"
---

# Feature Specification: Visual parse-error surfacing (Desktop)

> **Status: complete (shipped in #343).** Opened 2026-12-17 from manual QA of 134: after the `.bax`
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
  in Visual mode; clicking it opens/focuses Code mode at the first error.
  (Amended 2027-01-01: Visual mode only — Code mode keeps Monaco markers,
  the Problems panel and the status-bar counts; see decision log.)
- **FR-002**: Each Visual page renders a banner (mockup 15 dialog/notice
  convention, token-styled) with the current parse error `line:col —
  message` as a link that jumps to Code mode at that error's location.
  When a failure carries several errors the banner shows `Error N of M`
  with prev/next arrows to cycle through them (amended 2027-01-01; was:
  first error only).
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
- **2027-01-01 (maintainer, via implementation review)** — review
  amendment resolved after manual QA of the first implementation:
  1. **Message link**: the banner message is a link-style button that
     jumps to Code mode at that error's location (same jump as the chip).
  2. **Multi-error**: instead of showing only the first error or dumping
     the whole list, the banner shows `Error N of M` with prev/next
     arrows (wrap-around) to cycle; each error's message links to its own
     location. Cycling resets to the first error on each new failure.
  3. **Hint text**: shortened to "Edits are paused until the text
     parses." — the previous "arrangement lanes" clause was grid jargon
     meaningless on the Song/Instrument/Mix pages.
  4. **Warnings**: stay errors-only in Visual mode. Warnings block
     nothing (no write-back gate), so a blocking-style banner would
     overstate them; they remain on the status bar / Problems panel.
     Hard parse errors and validation errors both block write-back, so
     both stay in the banner.
  5. **One error indicator per mode**: the chip + banner own Visual mode;
     the status bar + Problems panel own Code mode. The chip hides in
     Code mode (CSS off `bb-app-bar--visual`); the status-bar error
     button hides in Visual mode (CSS off a new `bb-status-bar--visual`
     class toggled on the status bar host) because it opens the
     Code-only Problems panel. The status-bar warning button stays in
     both modes — warnings have no Visual-mode surface.
- **2027-01-01 (maintainer, second review round)** — further amendment
  after manual QA:
  1. **Navigation fix**: the message link / chip jump deferred the cursor
     move until after the mode switch's layout pass (double rAF) and
     clamps to the model's line count. Root cause: the editor pane is
     `display:none` in Visual mode, so `revealLineInCenter`/`focus` ran
     against Monaco's zero-size hidden layout and scrolled to the bottom
     of the file instead of the error line. The `line:col` data itself
     was verified accurate (sample.bax declares `chip` on line 30).
     Follow-up (maintainer confirmed): the deferred jump was extracted
     into a shared `jumpToLineColumn` helper and the pattern grid's
     `onJumpToLine` (spec 127 "Go to code") now routes through it,
     fixing the same hidden-layout bug there.
  2. **line:col kept** in the banner (maintainer decision) — accurate
     data that sets the expectation of where the link jumps.
  3. **Banner layout**: both prev/next arrows sit before the message (a
     long message no longer shifts them) and disable at the first/last
     error instead of wrapping; the position label is `N of M` (the
     previous `Error N of M` duplicated the "Song has errors" label); the
     edits-paused hint is right-aligned next to Dismiss.
  4. **Status bar parse text**: suppressed in Visual mode via a pure
     `parse-status-text-policy` module (the chip + banner own the Visual
     error state); a stale parse text is cleared when entering Visual
     mode. The `0:00` next to it is the playback time label (spec 125),
     unchanged — it only read like an error timestamp because of the
     adjacent "Parse error" text.
