---
title: "Undo/Redo availability (Desktop): disable when the stack is empty"
id: 136
slug: "undo-redo-availability"
status: complete
authors:
  - "kadraman"
created: "2026-12-17"
updated: "2026-12-22"
issue: "https://github.com/kadraman/beatbax/issues/267"
area: desktop
related:
  - "specs/complete/116-visual-text-studio-modes/spec.md"
  - "specs/complete/134-multi-cell-select-bulk-edit/spec.md"
---

# Feature Specification: Undo/Redo availability (Desktop)

> **Status: complete.** Shipped in #312 (2026-12-20). Opened 2026-12-17 from
> manual QA of 134: "Undo twice makes it all-right again" highlighted that
> Undo/Redo could be invoked with an empty stack — the toolbar buttons
> (`tb-undo` / `tb-redo`) and the menu-bar Edit items were always enabled and
> simply no-oped. Availability now derives from the one shared Monaco undo
> stack via `trackUndoAvailability` (app-core, public API only), published as
> the `undoAvailability` atom and mirrored into the toolbar and in-app menu
> bar from the workspace.

## Summary

Undo and Redo MUST be disabled (button `disabled` + greyed menu item) when
the corresponding stack is empty. Visual and Code mode share the document's
one undo stack, so the availability state is derived from the same source in
both modes and updates after every commit/undo/redo and on document load.

## Problem

- `features/toolbar/DesktopToolbar.tsx` renders Undo/Redo without a
  `disabled` prop; the menu-bar Edit → Undo/Redo items likewise.
- With an empty stack the click is a silent no-op, which reads as a bug.

## Requirements

- **FR-001**: `tb-undo` is disabled when the undo stack is empty; `tb-redo`
  disabled when the redo stack is empty; tooltips state the next action or
  "Nothing to undo/redo".
- **FR-002**: Menu-bar Edit → Undo/Redo items mirror the same disabled
  state.
- **FR-003**: Availability updates on every undo/redo/commit and on
  document open/parse (a freshly opened song has an empty redo stack).
- **FR-004**: Keyboard shortcuts (Ctrl+Z / Ctrl+Shift+Z) remain available but
  no-op on an empty stack, exactly as Monaco does.

## Non-goals

- No change to undo granularity (one entry per batch edit is 134's job).
- No new undo categories.

## Success criteria

- SC-001: Fresh song → Undo/Redo disabled in toolbar and menu.
- SC-002: One edit → Undo enabled, Redo disabled; after Ctrl+Z → Redo
  enabled, Undo disabled when back at the base state.
- SC-003: jsdom tests for the toolbar/menu disabled states.
