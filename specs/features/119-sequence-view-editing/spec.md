---
title: "Sequence view editing overhaul (what the Sequence page is for, and making long sequences usable)"
id: 119
slug: "sequence-view-editing"
status: draft
authors:
  - "kadraman"
created: "2026-12-11"
updated: "2026-12-11"
issue: "TBD — open a feature issue before implementation PRs"
area: desktop
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/features/118-visual-groovebox-controls/spec.md"
  - "specs/features/120-pattern-view-relevance/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/117-visual-composition-workspace/"
---

# Feature Specification: Sequence view editing overhaul

> **Status: draft.** Opened after manual QA of 117/118 (2026-12-11): selecting a
> long sequence in Visual Mode makes the Together matrix enormous and the
> Sequence page's editing affordances are unclear next to the Pattern page.

## Summary

Disassemble the value of the **Sequence page** versus the **Pattern page**
(see [120](../120-pattern-view-relevance/spec.md)), then improve editing in the
Sequence view so arranging and editing patterns on channel lanes is direct:
clear block boundaries, per-block actions, and bounded windows.

## Problem

- The Sequence page shows the Pattern Grid (channel lanes with blocks) plus the
  step editor below. The Pattern page shows the step editor for one pattern
  (with the bank drawer) and no grid. Users cannot tell which page to edit in.
- Selecting a long sequence (e.g. a 128-step block) floods the Together matrix
  (118 caps the *display* at 64 steps per FR-011, with a notice) — but the
  Sequence page itself has no overview: no way to see the whole song while
  editing a block, no split/merge/trim actions on blocks.
- Block context menu exists (113/117), but discoverability of editing actions
  (rename, duplicate, split, trim, modifiers) is low.

## User scenarios

### User Story 1 — Tell the pages apart and pick the right one (Priority: P1)

**Independent test**: a new user can state (from the UI alone: labels,
tooltips, empty states) what the Sequence page is for (arranging patterns on
channel lanes) and what the Pattern page is for (editing one pattern's steps),
and can navigate between them without Code Mode.

### User Story 2 — Edit long sequences without losing the overview (Priority: P1)

**Independent test**: with a 128-step block selected, the user can see the
whole song (overview/zoom) and the selected window (capped, per FR-011),
and can split/trim/duplicate the block from the context menu, each one undo.

### User Story 3 — Block editing actions are discoverable (Priority: P2)

**Independent test**: every block action (insert, replace, move, clone unique,
split, trim, modifiers, delete-with-references) is reachable from the context
menu and by keyboard, and produces exactly one undoable source edit.

## Requirements

- TBD — to be filled in when the Sequence-vs-Pattern disassembly (120) lands.

## Open questions

1. Should the Sequence page keep the step editor docked below the grid, or
   should the grid be full-height with the editor as an overlay/drawer?
2. Which block editing actions are must-have: split at playhead? trim to
   window? per-block `:inst`/`:oct` editor in a popover?
3. Should selecting a block auto-focus the step editor window to it (current
   behavior) or leave the window user-controlled?

## References

- [117 mockups (shared)](../../global/mockups/117-visual-composition-workspace/) — 01-sequence-page, 04-context-menu-drag
- [ui-vocabulary.md](../../global/ui-vocabulary.md)
