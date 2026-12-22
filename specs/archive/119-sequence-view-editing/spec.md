---
title: "Sequence view editing (Desktop): disassemble Sequence-vs-Pattern value, make long sequences usable"
id: 119
slug: "sequence-view-editing"
status: superseded
authors:
  - "kadraman"
created: "2026-12-11"
updated: "2026-12-21"
issue: "TBD — open a feature issue before implementation PRs"
area: desktop
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/complete/118-visual-groovebox-controls/spec.md"
  - "specs/features/120-pattern-view-relevance/spec.md"
  - "specs/complete/126-sequence-page-mockup-conformance/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/"
---

# Feature Specification: Sequence view editing (Desktop)

> **Superseded 2026-12-21 — absorbed into
> [126](../../complete/126-sequence-page-mockup-conformance/spec.md)
> (`sequence-page-mockup-conformance`).** 119's editing contract (one undo per
> block action, bounded step-editor window, auto-focus tether, no new editing
> actions) and its open questions were resolved there; this document is
> historical only. Original status note below.
>
> **Status: draft (at archival).** Opened after manual QA of 117/118 (2026-12-11): selecting a
> long sequence in Visual Mode floods the step editor, and the Sequence page's
> job versus the Pattern page is unclear. Desktop app only — FM-1 device layout
> is spec'd in the FM-1 repository.

## Summary

Disassemble the value of the **Sequence page** versus the **Pattern page**
(see [120](../120-pattern-view-relevance/spec.md)), then improve editing in the
Sequence view so arranging and editing patterns on channel lanes is direct and
long sequences stay usable.

## Problem

- The Sequence page shows the Pattern Grid (channel lanes with blocks) with the
  step editor docked below; the Pattern page shows the step editor for one
  pattern with the bank drawer and no grid. Users cannot tell which page to
  edit in.
- Selecting a long sequence (e.g. a 128-step block) floods the Together matrix;
  118 caps the *display* window at 64 steps (FR-011) with a notice, but the
  Sequence page has no overview of the whole song while editing a block.
- Block editing via the context menu (113/117) works, but there is no
  split/trim/modifier editing on blocks.

## User scenarios

### User Story 1 — The pages have distinct, discoverable jobs (Priority: P1)

**Independent test**: from labels, tooltips and empty states alone, a user can
state what the Sequence page is for (arrange patterns on channel lanes) and
what the Pattern page is for (edit one pattern's steps), and switch between
them without Code Mode.

### User Story 2 — Long sequences stay usable (Priority: P1)

**Independent test**: with a 128-step block selected, the user sees the whole
song (grid overview/zoom) and a bounded step-editor window (capped per
FR-011), and every gesture is one undoable source edit.

### User Story 3 — Block actions stay one undo each (Priority: P2)

**Independent test**: insert / replace / move / clone-unique / delete-with-
references from the block context menu and keyboard path each produce exactly
one undoable `.bax` edit.

## Requirements

- TBD — filled in when the 126 page conformance lands (mockup 01 presentation of
  lanes/blocks/drag/context-menu is the concrete requirement set; editing
  semantics stay as 113/117 shipped: one undo per block action, docked step
  editor, 64-step display cap).

## Decisions (recorded 2026-12-11, from manual QA review)

1. **Step editor stays docked** below the Pattern Grid on the Sequence page
   ("probably docked" — accepted; revisit only if 1024 px layouts force it).
2. **No split-at-playhead / trim-to-window / per-block modifier popover** for
   now — "doesn't make sense" as a first pass; the context menu covers the
   actions users actually need. Revisit after 119/120 ship if QA asks for them.
3. FM-1 screen layout is out of scope here (spec'd in the FM-1 repo); the
   FM-1 mockups were removed from `specs/global/mockups/`.

## Open questions

1. Should selecting a block auto-focus the step editor window to it (current),
   or leave the window user-controlled?
2. Does the grid need a "focus selected block" affordance beyond the current
   tether chip (Ch · seq · steps x–y) in the editor header?

## References

- [Desktop mockups (shared)](../../global/mockups/) — 01-sequence-page, 04-context-menu-drag
- [126 sequence page mockup conformance](../../complete/126-sequence-page-mockup-conformance/spec.md)
- [ui-vocabulary.md](../../global/ui-vocabulary.md)
