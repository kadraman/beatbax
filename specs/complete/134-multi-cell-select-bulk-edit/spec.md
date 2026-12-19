---
title: "Multi-cell select + bulk edit in the step editor (Desktop)"
id: 134
slug: "multi-cell-select-bulk-edit"
status: complete
authors:
  - "kadraman"
created: 2026-12-16
updated: 2026-12-19
issue: "https://github.com/kadraman/beatbax/issues/308"
area: desktop
related:
  - "specs/complete/121-step-editor-mockup-conformance/spec.md"
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "packages/app-core/src/editor/visual-selection.ts"
  - "packages/app-core/src/editor/pattern-editor-model.ts"
---

# Feature Specification: Multi-cell select + bulk edit in the step editor (Desktop)

> **Status: complete** (shipped in #310) (branch `feat/134-multi-cell-select-bulk-edit`). Opened 2026-12-16 from manual QA of 121: "we don't seem to
> be able to select multiple cells — if we were able to highlight multiple cells
> we could either delete them or set them all to a note or more likely a rest."
> Unlike 121 (rendering-only, FR-007), this feature extends the step editor's
> **write path**: it needs a batch edit in app-core, so it is its own feature.

## Summary

Add multi-cell selection and bulk editing to the Pattern page step editor.
Selection reuses the existing `VisualSelection` model (anchor + Shift range +
Ctrl/Cmd toggle, shipped for 117 in
`packages/app-core/src/editor/visual-selection.ts`) driven by the visible
page's cell list, and renders through the existing `bb-stepcell--selected`
vocabulary class from 121. Bulk actions — set all selected cells to a rest, to
a note, or clear them — apply through a new batch write in
`packages/app-core/src/editor/pattern-editor-model.ts` that folds `setStep`
over the selected indices into **one source edit with one undo entry**, routed
through the existing shared-pattern gating (`gateSharedEdit`) and
`commitEdit` path. No new language syntax, no AST/ISM/scheduler changes.

## Problem

- The step editor keeps a single `selectedStep` (`DesktopTrackerPanel.tsx`);
  every edit hits one cell via `setStep`. Clearing a run of 8 steps to rests
  takes 8 clicks and produces 8 undo entries.
- There is no visual affordance for a range: cells only carry the single
  `bb-stepcell--selected` state.
- `VisualSelection` already implements the interaction model (anchor,
  shift-extend, ctrl-toggle, focus move) for other 117 surfaces, but nothing
  drives it from the step grid.

## User scenarios

### User Story 1 — Select multiple cells on a page (Priority: P1)

**Why this priority**: selection is the prerequisite for every bulk action and
is purely a renderer-side state change over the existing cell vocabulary.

**Independent test**: open the Pattern page step editor, click cell 3, then
Shift+click cell 9 — cells 3–9 all carry `bb-stepcell--selected`.

**Acceptance scenarios**:

1. **Given** a step-editor page of 16 cells, **When** the user clicks a cell,
   **Then** that cell becomes the anchor and the sole selected cell (current
   single-cell behaviour preserved).
2. **Given** an anchor cell, **When** the user Shift+clicks another cell,
   **Then** the contiguous range anchor→target is selected and rendered with
   `bb-stepcell--selected` on every cell in the range.
3. **Given** a selection, **When** the user Ctrl/Cmd+clicks a cell, **Then**
   that cell toggles in/out of the selection without moving the anchor.
4. **Given** a selection, **When** the user click-drags across cells, **Then**
   the dragged range is selected (anchor = drag start).
5. **Given** a multi-selection, **When** the user presses Escape or clicks
   empty chrome, **Then** the selection clears to nothing (or to the single
   clicked cell on plain click).
6. **Given** a selection, **When** the user turns the page (‹ ›), **Then**
   the selection is scoped to the page (cleared on page change) — see Open
   questions for the cross-page alternative.

### Edge cases

- Shift+click with no prior anchor behaves as a plain click (delegates to
  `VisualSelection.extend` fallback).
- Selection must not include the append `+` cell (17th column); it is not a
  step.
- Read-only patterns (tethered/clone-gated) still allow selection but bulk
  actions are gated exactly like single edits.

### User Story 2 — Bulk edit the selection (Priority: P1)

**Why this priority**: this is the payoff and the only app-core write-path
change; it must land as one undoable batch.

**Independent test**: select cells 5–8, choose "Set rest" — all four cells
become `·`, and one Ctrl+Z restores all four to their previous tokens.

**Acceptance scenarios**:

1. **Given** a multi-selection of cells, **When** the user triggers **Set
   rest** (context menu on the selection, or the Delete/Backspace key),
   **Then** every selected cell becomes a rest (`.`) via one batch source
   edit; one undo reverts the whole batch.
2. **Given** a multi-selection, **When** the user triggers **Set note**
   (keyboard pitch entry, or a chosen pitch), **Then** every selected cell
   becomes that note, one undo entry.
3. **Given** a multi-selection, **When** the user triggers **Clear** (sustain
   `_` or empty), **Then** every selected cell is cleared per the chosen
   semantics, one undo entry.
4. **Given** a pattern used by multiple sequences (usageCount > 1) or tethered
   to a Pattern Grid block, **When** a bulk action is triggered, **Then** the
   existing shared-edit confirmation gate applies to the batch as a whole
   (one prompt, not one per cell).
5. **Given** a selection containing sustain-continuation steps of a held
   note, **When** bulk rest is applied, **Then** held spans serialize cleanly
   (same rules as single-cell `setStep`, which already handles interior
   sustain edits).

### Edge cases

- Bulk note on cells that currently hold effects: effects are replaced, same
  as a single-cell note entry (`setStep` clears effects for note input unless
  provided).
- Bulk actions on an empty selection are no-ops (menu items disabled).
- Step indices are stable across note/rest/sustain edits (pattern length is
  unchanged), so the batch folds `setStep` over the original indices in
  ascending order without remapping.

## Requirements

### Functional requirements

- **FR-001**: The step editor MUST support a multi-cell selection within the
  visible page, driven by `VisualSelection` (anchor, shift-extend,
  ctrl-toggle, drag-range), with plain click preserving the existing
  single-cell `selectedStep` behaviour (anchor = that cell).
- **FR-002**: Every selected cell MUST render with `bb-stepcell--selected`
  in addition to its kind class (`--note`/`--rest`/`--sustain`/`--hit`),
  per the 121 cell vocabulary; the currently focused cell keeps
  `data-playhead`/focus affordances.
- **FR-003**: The step editor MUST offer bulk actions on a multi-selection:
  **Set rest**, **Set note** (current octave + entered pitch class, matching
  the existing keyboard entry), and **Clear**; exposed via a context menu on
  the selection and via keyboard (Delete/Backspace = set rest).
- **FR-004**: app-core MUST add a batch write (e.g.
  `setSteps(source, model, edits: Array<{ stepIndex, input }>)` in
  `pattern-editor-model.ts`) that applies each `setStep` in ascending
  step order, re-projecting the model between edits, and returns a single
  `PatternEditResult` — one source edit, one undo entry.
- **FR-005**: The batch result MUST flow through the existing
  `gateSharedEdit` confirmation and `commitEdit` path unchanged, so
  multi-use patterns prompt once for the whole batch.
- **FR-006**: Bulk actions MUST be no-ops (and menu items disabled) when the
  selection is empty or the pattern is read-only.
- **FR-007**: The knob bar MUST reflect a multi-selection sensibly: when the
  selection is homogeneous (all cells share the same token), its knobs edit
  that shared value; otherwise the knob bar shows an indeterminate/disabled
  state rather than a wrong single value. (Detail to be confirmed in plan.)

### Non-goals

- No cross-page or cross-channel (Together / All channels) bulk selection in
  this pass.
- No bulk instrument or FX assignment from the INST/FX lanes (possible stretch;
  see Open questions).
- No Pattern Grid (127) or Sequence page (126) changes.
- No language, AST, ISM, or scheduler changes; `.bax` format untouched.
- No drag-and-drop move/copy of selected cells.

## Success criteria

- **SC-001**: US1 acceptance scenarios pass in jsdom tests against
  `DesktopTrackerPanel` — selection classes asserted on the right cells for
  click / shift+click / ctrl+click / drag / Escape.
- **SC-002**: US2 acceptance scenarios pass in app-core unit tests for the
  new batch write: N cells changed, one `nextSource`, one undo entry
  (undo stack depth +1, not +N); shared-pattern gate triggers once.
- **SC-003**: All existing desktop + app-core tests pass; 121 conformance
  tests and e2e selectors (`[data-step-page]`, cell aria-labels,
  `bb-stepcell--selected`) unaffected for single-cell use.
- **SC-004**: Manual QA: select 5–8, Delete → all rests, one Ctrl+Z restores.

## Assumptions

- `setStep` is side-effect-free per call and returns the next source + model,
  so folding it over stable indices yields the same result as N sequential
  single edits (verified by test SC-002 against the sequential path).
- Pattern length never changes during a bulk note/rest/clear batch, so step
  indices need no remapping.
- Selection scoped to the visible 16-cell page is acceptable for v1.

## Open questions

- Should selection survive page turns (absolute step indices across pages) or
  reset per page? Per-page is simpler and matches the ruler; cross-page is
  more powerful for long patterns.
- Should the context menu also offer **Set instrument** / **Set effect** on the
  selection (bulk INST/FX)? Deferred; note/rest/clear is the asked-for core.
- FR-007 knob-bar behaviour on heterogeneous selections: disabled vs.
  "edits all selected" — decide during planning.

## References

- `specs/complete/121-step-editor-mockup-conformance/spec.md` (cell vocabulary, `bb-stepcell--selected`, rendering-only scope this feature extends)
- `packages/app-core/src/editor/visual-selection.ts` (VisualSelection: anchor/extend/toggle/moveFocus)
- `packages/app-core/src/editor/pattern-editor-model.ts` (`setStep`, `setStepSpanLength`, `PatternEditResult`)
- `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx` (`selectedStep`, `handleSetStep`, `gateSharedEdit`, `commitEdit`)
- `specs/global/ui-vocabulary.md` (cell classes)
- Issue: https://github.com/kadraman/beatbax/issues/308
