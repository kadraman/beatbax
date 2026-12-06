---
title: "Visual composition workspace"
id: 117
slug: "visual-composition-workspace"
status: draft
authors:
  - "kadraman"
created: "2026-12-06"
updated: "2026-12-06"
issue: "https://github.com/kadraman/beatbax/issues/287"
area: "desktop"
related:
  - "specs/complete/116-visual-text-studio-modes/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/spec.md"
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/complete/087-pattern-combination-preview/spec.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
  - "specs/complete/100-pattern-grid-zoom/spec.md"
  - "specs/complete/103-instrument-editor-workspace/spec.md"
  - "specs/complete/004-daw-channel-mixer/spec.md"
---

# Feature Specification: Visual composition workspace

> **Status: draft.** Research and mockups ([research.md](research.md)) come before `plan.md` / `tasks.md` are written. Requirements below state intent; items marked *(open)* depend on answers in [Open questions](#open-questions).

## Summary

Turn Desktop's Visual Mode ([116](../../complete/116-visual-text-studio-modes/spec.md)) from "existing panels without the code editor" into a composition-first workspace, the core of [#287](https://github.com/kadraman/beatbax/issues/287). This combines three strands of that issue:

1. **Usable visual arranging and pattern editing** — two arrange modes (patterns on channels, or sequences into sections), Pattern and Sequence banks in a drawer, drag-and-drop, right-click and keyboard actions instead of rows of text buttons, a resizable step editor, and editing patterns alone or together with everything that plays at the same time.
2. **A groovebox design language** — chunky step cells, fixed channel colours, a contextual four-knob bar, section buttons, and overlays rather than permanent panels.
3. **A shared UI vocabulary with the planned M-VAVE FM-1 firmware** — the same step cell, colours, selection style, knob bar and page names, legible at 240 × 240.

`.bax` text stays the only durable song model, and no language syntax is added.

## Problem

Spec 116 made Visual Mode exclusive and gave it the screen, but composing there is still hard:

- **One arrangement model for two kinds of song.** Classic songs put patterns into `seq` lists per channel; structured songs group per-role sequences into `section`s ordered by a `form` ([008](../../complete/008-song-composition-abstractions/spec.md)). The Pattern Grid shows both on one surface, and there is no way to build a `section` from sequences without code.
- **Banks are hard to reach.** The Pattern Bank ([113](../../complete/113-hybrid-arranger-step-workspace/spec.md)) is a collapsible strip on the grid. There is no bank for sequences, no drag from a bank to the grid, and editing a pattern from the bank is indirect.
- **Arranging is button-heavy.** Selecting a grid block shows many text actions (`◀ ▶ Dup Del Swap Clone Unique +`…), which is confusing. Blocks cannot be dragged to reorder.
- **The grid does not follow edits.** Adding or duplicating a block at the end of a lane can land off-screen.
- **Silence looks like music.** Rest-only patterns render like any other block.
- **The step editor has fixed height and limited context.** With the editor gone there is room to show more, but the Tracker cannot be resized, and editing one pattern against the others playing at the same time is awkward when their lengths differ.
- **Playback does not match editing.** Composers need to play one pattern, or everything in the current window, looping while they edit.
- **Desktop and FM-1 risk drifting apart** without a written shared vocabulary.

## Concepts

Working names; final names are an open question.

- **Sequence mode** — arrange patterns: place, reorder and edit `pat` references on channel lanes (`channel … seq …`, classic `seq` lists, or one `section` role at a time).
- **Section mode** — arrange the song: create sequences, put sequences into `section` roles, and order sections in a `form`.
- **Pattern Bank** — every `pat` in the file, with usage count and Unused badge (exists since 113; becomes a drawer here).
- **Sequence Bank** — every `seq` in the file, including generated `<section>_<role>` sequences shown read-only by name *(open)*.
- **Bank drawer** — a collapsible side drawer holding both banks.
- **Edit scope** — the step editor shows either **one pattern** (alone, optionally with other channels as ghosts) or **the combination**: every pattern playing in a chosen time window across all channels.
- **Knob bar** — four labelled encoders whose meaning follows the selection (for example length, volume, arpeggio, vibrato for a pulse note).

## User scenarios

### User Story 1 — Arrange patterns on channels (Sequence mode) (Priority: P1)

**Why this priority**: Placing and reordering patterns is the most frequent arranging task and currently needs text buttons or code.

**Independent test**: On a classic `seq` song, drag `bass_b` from the Pattern Bank to the end of channel 3, drag it before `bass_a`, then press Delete on it. Each step is one undo, the grid keeps the new block in view, and the `.bax` text shows the matching `seq` edits.

**Acceptance scenarios**:

1. **Given** Sequence mode, **When** the user drags a pattern from the Pattern Bank onto a channel lane, **Then** it is inserted at the drop position (between blocks, with an insertion marker) as one undoable edit, preserving neighbouring item modifiers.
2. **Given** a block on an editable lane, **When** the user drags it along the lane, **Then** it moves to the drop position; dragging with a copy modifier inserts a linked duplicate (113 Dup semantics).
3. **Given** a selected block, **When** the user right-clicks it or presses the matching key, **Then** the same actions as today (move, duplicate, delete, swap, insert, clone unique, edit, go to code) are available from a context menu and keyboard, and the block itself shows no row of text buttons.
4. **Given** auto-follow is on (default *(open)*), **When** a block is added, duplicated or moved past the visible area, **Then** the grid scrolls or rescales so that block is visible; the option can be turned off.
5. **Given** a read-only lane (`cat(...)`, `alias`), **When** the user drags onto it, **Then** the drop is refused with a clear reason and **Go to code**.

### User Story 2 — Build sections from sequences (Section mode) (Priority: P1)

**Why this priority**: Structured songs are BeatBax's taught model (Beginner Mode, New Song wizard), yet sections cannot be assembled visually.

**Independent test**: On a `section`/`form` song, create a new sequence `chorus_lead` from two patterns, create a section `chorus`, drop `chorus_lead` into its lead role, add `chorus` to the form twice, and play it. Undo walks back each step.

**Acceptance scenarios**:

1. **Given** Section mode, **When** the user creates a sequence (from the Sequence Bank or by grouping selected blocks *(open)*), **Then** a `seq` definition is added and listed in the Sequence Bank.
2. **Given** a section, **When** the user drops a sequence from the Sequence Bank onto one of its role lanes, **Then** that `section` role's item list is rewritten to include it (block or Beginner `use` form preserved where possible, as in 113).
3. **Given** Section mode, **When** the user creates, renames, duplicates, reorders or deletes sections, **Then** the `section` definitions and `form` list are rewritten; the song structure is shown as a row of section buttons (Intro, Verse, Chorus, … , add new) as well as on the timeline.
4. **Given** a classic `seq` song with no sections, **When** the user opens Section mode, **Then** BeatBax explains that the song has no sections and offers to create the first one; it never converts the song silently *(conversion: open)*.

### User Story 3 — Banks in a drawer (Priority: P1)

**Why this priority**: Banks are the source for drag-and-drop and the quickest way to find and edit material.

**Independent test**: Open the bank drawer with one key, search for `drum`, double-click `drum_fill` to edit it in the step editor, then drag it onto the grid.

**Acceptance scenarios**:

1. **Given** Visual Mode, **When** the user opens the bank drawer (toolbar, View menu or shortcut), **Then** a side drawer shows the Pattern Bank and Sequence Bank with search, usage counts and Unused badges, without covering the step editor's selected cell.
2. **Given** a bank entry, **When** the user double-clicks it or chooses **Edit**, **Then** it opens in the step editor (alone when unused; tethered to its first use otherwise, as for CodeLens Edit in 116).
3. **Given** a bank, **When** the user chooses **New**, **Duplicate**, **Rename** or **Delete** on an entry, **Then** the definition is created or changed; rename updates every reference, and delete of a used entry asks first and lists its uses.
4. **Given** a pattern or sequence entry, **When** the user previews it, **Then** it plays on its own (087 combination preview rules) without changing playback position.

### User Story 4 — Edit alone or in combination, with live looping (Priority: P1)

**Why this priority**: Writing chiptune means hearing and seeing melody, bass and drums together; this is the heart of the Visual workflow.

**Independent test**: Select a 16-step lead pattern that plays against a 32-step bass and a 4-step drum loop. Switch between **Alone**, **Alone with ghosts** and **Together**, loop the window, and change a lead note while it loops; the change is heard on the next pass.

**Acceptance scenarios**:

1. **Given** the step editor, **When** the user drags its top edge, **Then** its height changes (with sensible minimum and maximum) and is remembered per editing mode.
2. **Given** a selected pattern, **When** the edit scope is **Alone**, **Then** only that pattern's steps are editable; **Alone with ghosts** also shows faintly, behind it, the notes of other channels that play at the same time.
3. **Given** the edit scope **Together**, **When** patterns in the window have different lengths, **Then** each row shows its pattern across the window using one documented rule *(open: repeat shorter patterns as ghost passes, as 113 does today; show a common length; or align to the window)*, and it is always clear which cells are the editable original.
4. **Given** either scope, **When** the user plays **This pattern** or **Everything in the window**, with or without loop, **Then** edits apply while looping (heard from the next pass at the latest *(open)*) and stopping returns to the previous position.
5. **Given** a playing loop, **When** the user selects a different pattern or window, **Then** the loop follows the selection only if the user asks (no surprise jumps).

### User Story 5 — See silence at a glance (Priority: P2)

**Why this priority**: Rest-only blocks currently look like music, which makes arrangements hard to read.

**Independent test**: A song with `pat rest16 = . . . … .` used on channel 4 shows those blocks dimmed (or hidden), and they are still selectable and replaceable.

**Acceptance scenarios**:

1. **Given** a pattern whose steps are all rests *(open: whether sustain-only also counts)*, **When** rendered on the grid, in banks or in the step editor, **Then** it is shown as silence (dimmed, *(open: or hidden on the grid)*) and stays reachable for selection, replacement and editing.

### User Story 6 — Groovebox look and contextual controls (Priority: P2)

**Why this priority**: #287 asks for a tactile, retro instrument rather than an editor with panels.

**Independent test**: Selecting a pulse note shows four labelled knobs (for example length, volume, arpeggio, vibrato); dragging the volume knob changes that note and is one undo; selecting a noise note relabels the knobs.

**Acceptance scenarios**:

1. **Given** a selection (note, step, pattern, instrument), **When** shown, **Then** the knob bar labels and values follow it, knobs can be dragged or keyboard-adjusted, and each completed drag is one undoable edit.
2. **Given** any surface, **When** a channel appears (lane, step row, mixer strip, ghost, visualizer), **Then** it uses that channel's fixed colour and number for the current chip.
3. **Given** Visual Mode, **When** Visualizer, Help or Copilot are needed, **Then** they open as overlays or on demand (116), not as permanent panels.

### User Story 7 — Shared vocabulary with FM-1 (Priority: P2)

**Why this priority**: The desktop and hardware versions must be recognisably the same product.

**Independent test**: A reviewer compares the documented vocabulary with the desktop UI and a 240 × 240 FM-1 mockup and finds the same step cell, colours, selection outline, knob bar labels and page names in the same order.

**Acceptance scenarios**:

1. **Given** the shared vocabulary document, **When** read, **Then** it defines the step cell, channel colours and numbering per chip, selection style (white outline), knob bar layout and labels, page and mode names and order, and pixel type and icon rules legible at 240 × 240.
2. **Given** the desktop Visual Mode, **When** compared with the document, **Then** every listed element matches; the desktop may show more at once but reuses the same pieces.

### Edge cases

- Dropping onto a compact `seq` (`bass*4`) uses the 105 flatten confirmation first.
- Dragging a shared (`Used ×N`) pattern's block versus editing its content: moving never forks; editing follows 113 Make unique / Edit all.
- Very long songs: drag auto-scrolls the grid at its edges; auto-follow never fights a user's manual scroll in progress.
- Patterns with time transforms (`:rev`, `:rot`) stay read-only in Together scope (113).
- Chips with 3, 4, 5 or more channels adapt lane count, colours, knob labels and ghosts.
- Deleting the last section in a `form` or last item in a role is refused (113).
- Live editing while looping must never leave the audio in an inconsistent state or drop the loop.

## Requirements

### Functional requirements

- **FR-001**: `.bax` text MUST remain the only durable song model; every gesture (drop, move, knob drag, bank action) MUST apply as one undoable edit followed by an immediate parse (113 FR-001).
- **FR-002**: The feature MUST NOT add `.bax` syntax or change AST, ISM or scheduler semantics. If a requested action cannot be expressed in existing syntax, it is out of scope until a language spec covers it.
- **FR-003**: Visual Mode MUST offer Sequence mode and Section mode for arranging (US1, US2), with names, switching and per-song memory per [Open questions](#open-questions).
- **FR-004**: A bank drawer MUST hold the Pattern Bank and a new Sequence Bank with search, usage counts, Unused badges, edit, new, duplicate, rename and delete (US3). This amends 113 FR-005 (strip → drawer).
- **FR-005**: Patterns and sequences MUST be draggable from the banks onto valid grid targets, and blocks MUST be draggable along and between valid lanes, with visible insertion markers and refusal on invalid targets.
- **FR-006**: Every drag action MUST have a pointer-only and a keyboard equivalent (context menu, shortcuts); 113's no-drag-only rule stays.
- **FR-007**: Selecting a grid block MUST NOT show a row of text action buttons; actions move to a context menu, keyboard and drag (US1). This amends 113 / 105 block grips.
- **FR-008**: The grid MUST keep newly added, duplicated or moved blocks in view when auto-follow is on; the option MUST be user-selectable.
- **FR-009**: Rest-only patterns MUST be visually marked as silence on the grid, banks and step editor (US5).
- **FR-010**: The step editor MUST be height-resizable, remembered per editing mode.
- **FR-011**: The step editor MUST offer Alone, Alone with ghosts, and Together edit scopes with a single documented rule for patterns of different lengths (US4).
- **FR-012**: Playback MUST offer This pattern and Everything in the window, each with loop, and edits MUST apply during loop playback without stopping it (087 / 014 baseline).
- **FR-013**: A contextual knob bar MUST follow the selection, with chip-specific labels, drag and keyboard input, and one undo per completed adjustment (US6).
- **FR-014**: Channel colours and numbering MUST be fixed per chip and used consistently on every surface.
- **FR-015**: A shared UI vocabulary document MUST define the elements in US7 and be the reference for both desktop Visual Mode and FM-1 work.
- **FR-016**: Code Mode, web-lite and exports MUST behave as today.

### Non-goals

- New `.bax` syntax, language semantics or audio engine changes.
- A DAW-style free timeline, overlapping clips on one channel, or a piano roll as the primary view.
- Building the FM-1 firmware (this feature only defines the shared vocabulary and checks legibility).
- Copying the look or branding of a specific commercial product.
- Web-lite editing UI.
- AI-generated music as part of the workflow.

## Success criteria

- **SC-001**: A new user can arrange a 4-channel song from the banks in Sequence mode, and assemble a 3-section song in Section mode, without opening Code Mode.
- **SC-002**: Every arranging action is reachable by drag, by context menu and by keyboard, and no text action row appears on block selection.
- **SC-003**: Editing a pattern Together with patterns of different lengths never edits a ghost cell by mistake, and live edits are heard while looping.
- **SC-004**: Rest-only patterns are distinguishable from music at a glance on every surface.
- **SC-005**: The shared vocabulary document exists, and desktop Visual Mode matches it in a side-by-side review with the FM-1 mockups.
- **SC-006**: All existing Code Mode, web-lite and export tests pass unchanged.

## Assumptions

- Spec 116 (Visual/Code modes) ships first; this feature replaces the Visual Mode layout it introduced.
- Spec 113 writeback helpers (Clone Unique, Swap, Insert, section/form operations) are the base for new gestures.
- `seq` items may reference other `seq` names today (the sequence resolver expands nested sequences), and `section` role values are sequence item lists (008), so putting sequences into sections needs no new syntax. To be confirmed during planning.
- Mockups and research ([research.md](research.md)) are reviewed before `plan.md` is written.

## Open questions

1. **Names**: "Sequence mode" / "Section mode" sit inside Visual *Mode*. Use different words (for example Arrange: Patterns / Sections, or pages named to match FM-1)?
2. **Section mode for classic songs**: offer a one-time conversion of `seq`/`channel` songs to `section`/`form`, or only work on songs that already have sections?
3. **Sequence Bank contents**: include generated `<section>_<role>` sequences? Can sequences be created by grouping selected blocks?
4. **Different lengths in Together scope**: ghost repeats (113 today), a common length (least common multiple), or align to the selected window and truncate?
5. **Live edit timing while looping**: immediately at the next step, or at the next loop pass?
6. **Silence**: dim or hide rest-only blocks on the grid? Do sustain-only patterns count as silence?
7. **Auto-follow default**: on or off; scroll only, or also rescale (Fit)?
8. **Drawer placement**: left or right; overlay or push the grid?
9. **Effects attachment** (#287): to a note (moves with it) or to a step (per-step FX lane)? Today effects are written on note tokens.
10. **Fixed 16-step cells** (#287): always 16 per page with paging, or variable length shown at once?
11. **Knob bar**: which four parameters per selection type and per chip; what happens with more than four?
12. **FM-1 button map**: which Felucca/FM-1 buttons map to pages and modes, to fix the page order?
13. **Keyboard map**: shortcuts for drawer, mode switch, move left/right, duplicate, delete, edit scope, play pattern/window.

## References

- Issue: https://github.com/kadraman/beatbax/issues/287
- Visual/Code modes: [116](../../complete/116-visual-text-studio-modes/spec.md)
- Arranger, banks, All Channels: [113](../../complete/113-hybrid-arranger-step-workspace/spec.md), [105](../../complete/105-tracker-pattern-editor/spec.md)
- Sections and forms: [008](../../complete/008-song-composition-abstractions/spec.md)
- Combination preview and loop: [087](../../complete/087-pattern-combination-preview/spec.md), [014](../../complete/014-pattern-grid-seek-and-loop/spec.md)
- FM-1 firmware: [hugelton/Felucca](https://github.com/hugelton/Felucca)
- Research and mockups: [research.md](research.md)
