---
title: "Visual groovebox controls (step editor looping, knob bar, silence)"
id: 118
slug: "visual-groovebox-controls"
status: specified
authors:
  - "kadraman"
created: "2026-12-10"
updated: "2026-12-10"
issue: "https://github.com/kadraman/beatbax/issues/287"
area: "desktop"
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/complete/116-visual-text-studio-modes/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/spec.md"
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/103-instrument-editor-workspace/spec.md"
  - "specs/complete/099-instrument-editor-live-edit/spec.md"
  - "specs/complete/087-pattern-combination-preview/spec.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
---

# Feature Specification: Visual groovebox controls

> **Status: specified.** This is the **third slice of [#287](https://github.com/kadraman/beatbax/issues/287)**, continuing [117](../../complete/117-visual-composition-workspace/spec.md) (second slice: pages, bank drawer, drag-and-drop, Song page, step-editor height and scope switcher). All of 117's invariants still apply: `.bax` text is the only durable song model, every gesture is one undoable edit followed by an immediate parse (FR-001), no new language syntax / AST / ISM / scheduler semantics (FR-002), Visual-Mode-scoped shortcuts avoiding the FR-006 key list, Code Mode / web-lite / exports unchanged (FR-016), and `specs/global/ui-vocabulary.md` is the shared reference (FR-015).

## Summary

Finish the Visual Mode groovebox that 117 started:

1. **Step editor in 16-cell pages with next-pass looping** — pages of 16 cells, "This pattern" / "Everything in the window" playback with loop that picks up edits on the next pass regardless of transport Live (FR-012).
2. **Contextual four-knob bar and fixed channel colours** — knob pages from the chip editor schema with one undo per adjustment (FR-013), one per-chip colour/number source on every surface (FR-014), overlays for Visualizer / Help / Copilot.
3. **Silence styling and auto-follow** — all-rest patterns shown as silence everywhere (FR-009), grid auto-follow that never fights a manual scroll (FR-008).
4. **Docs, QA checklist and ship** for the Visual workspace as a whole.

## Problem

117 shipped the arranging surfaces; what remains hard in Visual Mode:

- Pattern loops already re-parse per pass, but Pattern Grid window loops replay a snapshot unless transport Live is on — edits are not reliably heard while looping.
- Step cells are not paged, so long patterns are hard to scan on small screens.
- There is no contextual control surface: effect and instrument parameters still need code or modals, and channel colours are not verified against a single per-chip source.
- Rest-only patterns look like music, and the grid can drop newly added blocks off-screen.

## User scenarios

Continued from 117 (US4–US6); the independent tests below are the remaining ones.

### User Story 4 (remainder) — Edit while looping (Priority: P1)

**Independent test**: Select a 16-step lead pattern against a 32-step bass; loop "Everything in the window" with Live off, change a lead note, and hear the change on the next pass at the latest without the loop stopping.

### User Story 6 — Groovebox controls (Priority: P2)

**Independent test**: Select a note with `vib`, drag the VIB knob, and see exactly one undoable `setEffect` edit; switch pages and confirm labels match the chip editor schema; confirm every surface uses the per-chip channel colour from `@beatbax/ui-tokens/channel-meta`.

### User Story 5 — See silence at a glance (Priority: P2)

**Independent test**: A song with an all-rest pattern used on a channel shows those blocks dimmed with hatch and length on grid, banks and step editor, still selectable; a sustain-only pattern is not marked.

### User Story 1 (remainder) — Auto-follow (Priority: P2)

**Independent test**: With auto-follow on (default), adding a block past the visible area scrolls (no zoom change) so it is visible; a manual scroll in progress is never overridden; the setting turns it off.

## Requirements

The applicable functional requirements are quoted from 117 (unchanged) and MUST hold in this slice:

- **FR-008**: The grid MUST keep newly added, duplicated or moved blocks in view when auto-follow is on (default on, scroll only, never changing zoom); the option MUST be user-selectable.
- **FR-009**: Patterns whose steps are all rests MUST be shown as silence (dimmed with a non-colour cue and their length) on the grid, banks and step editor, and MUST stay selectable; sustain-only patterns MUST NOT be marked as silence.
- **FR-011** (remainder): Only the first pass of the selected pattern is editable in Together; `:rev` / `:rot` rows read-only, `:oct` editable with a pitch-offset notice; Cycle window capped at 64 steps with fallback warning.
- **FR-012**: Playback MUST offer This pattern and Everything in the window, each with loop. Edits MUST be heard while looping on the next pass at the latest, without stopping the loop, whether or not transport Live is on.
- **FR-013**: A contextual knob bar MUST follow the selection with four knobs per page and the pages in the 117 US6 table; labels MUST come from the chip editor schema (103). Each completed adjustment MUST be one undo. Effect knobs MUST write through the 105 `setEffect` path and prompt for shared named effects; instrument knobs MUST use the instrument writeback and follow the Instrument Editor Live / Apply setting (099).
- **FR-014**: Channel colours and numbering MUST be fixed per chip and used consistently on every surface.
- **FR-015**: `specs/global/ui-vocabulary.md` remains the reference for desktop and FM-1.
- 117's US4 scenario 6: step cells MUST be laid out in pages of 16 (desktop wraps in rows of 16; FM-1 pages through them); pattern length stays variable.

## Non-goals

- No new `.bax` syntax; no AST/ISM/scheduler changes (117 FR-002).
- FM-1 firmware screens stay with FM-1 feature 012 (`beatbax-fm1` issue #26).
- Anything not listed in [tasks.md](tasks.md) is out of scope.

## Success criteria

- `npm test` green after each phase; desktop typecheck clean.
- Manual QA per `docs/qa/visual-composition-workspace.md` (written in the ship phase).
- 117's SC-005/SC-006 (vocabulary conformance, regression suites) verified in the ship phase.

## References

- [117 spec](../../complete/117-visual-composition-workspace/spec.md) — parent slice; its spec/plan/research/tasks hold the shared contracts, US tables, mockups and resolved decisions.
- [ui-vocabulary.md](../../global/ui-vocabulary.md) — shared element vocabulary.
- [116 spec](../../complete/116-visual-text-studio-modes/spec.md) — studio modes this builds on.
