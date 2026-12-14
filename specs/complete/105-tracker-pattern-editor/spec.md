---
title: "Tracker pattern and sequence editor"
id: 105
slug: "tracker-pattern-editor"
status: "complete"
authors:
  - "kadraman"
created: "2026-11-05"
updated: "2026-11-30"
issue: "https://github.com/kadraman/beatbax/issues/239"
area: "desktop"
related:
  - "specs/global/language.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
  - "specs/complete/100-pattern-grid-zoom/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/complete/065-web-midi-step-entry/spec.md"
  - "specs/features/015-song-timing-pattern-grid-inspector/spec.md"
  - "specs/complete/103-instrument-editor-workspace/spec.md"
  - "https://github.com/kadraman/beatbax/issues/240"
  - "https://github.com/kadraman/beatbax/issues/241"
  - "https://github.com/kadraman/beatbax/issues/242"
  - "https://github.com/kadraman/beatbax/issues/243"
---

# Feature Specification: Tracker pattern and sequence editor

## Summary

Desktop gains a **tracker** that edits one `pat` definition as steps (note, rest, sustain, hit, effect) and **arrangement grips** on the existing Pattern Grid that reorder classic `seq` / `channel` pattern references. Both surfaces keep the `.bax` text as the source of truth and write through Monaco’s undo stack. Compact repeats stay visible until the first mutating edit of that statement, which expands the RHS to a flat token list (tracker patterns apply immediately; compact classic `seq` arrangement edits still confirm). No new language syntax. Web-lite UI is out of scope; shared edit logic is specified for `app-core` so a later client can reuse it.

## Problem

1. Authors can only enter and change pattern notes by typing BeatBax text in Monaco.
2. The Pattern Grid ([014](../../complete/014-pattern-grid-seek-and-loop/spec.md), [100](../../complete/100-pattern-grid-zoom/spec.md)) visualizes arrangement blocks and supports seek/loop and click-to-navigate, but does not edit structure or notes.
3. A tracker-style grid must round-trip with the existing channel-agnostic pattern language ([language.md](../../global/language.md)). Repeats, groups, and sequence transforms do not map 1:1 onto cells; the product needs an explicit flatten-on-edit policy instead of silent lossy rewrites or a parallel song model.

## User scenarios

### User Story 1 — Tracker edits one pattern (Priority: P1)

**Why this priority**: Note entry is the core ask; arrangement editing builds on the same writeback model.

**Independent test**: Open a song with a flat `pat melody = C4 D4 E4 .`, select that pattern, change one step in the tracker, confirm Monaco shows the new token and Undo restores the previous text.

**Acceptance scenarios**:

1. **Given** a parseable song and a selected `pat` without declaration modifiers, **When** the tracker is shown, **Then** each step is one sixteenth (duration-1 token or expanded sustain) and cells show note, rest (`.`), sustain (`_`), hit tokens, and effect suffixes already legal on that atom.
2. **Given** an `inst name` or `inst(name,N)` in the pattern, **When** the tracker renders, **Then** those appear as row markers that do not consume a step.
3. **Given** a focused tracker cell, **When** the user sets a note, rest, sustain, hit, or effect via keyboard (tracker focused only) or the visible note palette, **Then** the `pat` statement in the editor buffer is rewritten as one Monaco undo step and a subsequent successful parse refreshes the tracker. Tracker writebacks parse straight away instead of waiting for the editor's autosave and parse delays, so the change shows at once and a quick second edit (for example `C`, `→`, `E`) builds on the first rather than undoing it. Keyboard note entry uses letter keys for pitch class, **Shift+letter** for sharps that exist in the chromatic palette (`C#` `D#` `F#` `G#` `A#`), digit keys `2`–`6` to set the octave preference and—when the selected cell already holds a note—retune that note’s octave (letter then digit, or digit alone on an existing pitch), **↑**/**↓** for octave preference only, and (when **Hear on click** is enabled) auditions the entered or retuned pitch on the instrument active at that step—the same preview path as clicking a note cell.
4. **Given** a pattern declared with a name modifier (`pat bass:oct(-1) = …`), **When** the tracker opens it, **Then** the surface is read-only and points the author to Monaco so the declaration modifier is not dropped.
5. **Given** pitches that would only appear after a `seq` transform (`:oct`, `:rev`, …), **When** the tracker shows a pattern, **Then** it shows the pattern definition tokens, not the transformed pitches.
6. **Given** invalid song text after a Monaco edit, **When** parse fails, **Then** the tracker keeps the last good model, existing diagnostics remain visible, and the UI does not invent a fallback song.
7. **Given** `channel 1 => inst lead seq lead_seq` and `lead_pat` already on that sequence, **When** the user creates a pattern and chooses channel 1, **Then** the name field suggests the next free `leadN_pat` name (`lead_pat`, then `lead2_pat`, …) from that channel’s patterns and instrument. The new `pat name = .` is appended, and the name is added at the end of `lead_seq` so the pattern sits on channel 1. Repeats already written on that sequence stay as written.
8. **Given** a song whose channels come from `section` / `form` (or `channel auto`), **When** the user creates a pattern for channel 2 (role `harm`), **Then** the dialog asks whether to add it to an existing section or start a new one. **Existing section**: the name is appended to that section’s `harm` line only, the other role lines are not changed, and a note says the channel now runs a different length there. A one-line `section name use …` is rewritten as a section block with the same patterns plus the new one. **New section**: the author names the section (default `part`, then `part2`, …) and picks its place in the `form` list (default: the end). The new section gives the new pattern on the chosen role and repeats each other role’s last pattern, so every role is defined. A section name that already exists, or that would collide with a generated `<section>_<role>` sequence, is refused in the dialog and the file is not changed. When some role has no pattern to repeat, or the song has no form, only the existing-section choice is offered.

### User Story 2 — Flatten compact patterns on first edit (Priority: P1)

**Why this priority**: Without an explicit policy, visual edits would silently destroy repeats and in-RHS comments.

**Independent test**: Open `pat hook = (C4 E4)*2`, edit one cell, see `C4 E4 C4 E4` (or equivalent flat form) written immediately; Undo restores the compact RHS.

**Acceptance scenarios**:

1. **Given** a `pat` RHS that contains `*`, parentheses, or a quoted token list, **When** the tracker displays it, **Then** steps show the expanded timeline, a compact-pattern notice is shown, and the file is not rewritten by viewing alone.
2. **Given** such a pattern, **When** the user makes the first mutating edit, **Then** the rewrite applies immediately as one Monaco undo step: repeats/quotes expand and comments inside that pattern RHS are dropped (no confirm dialog). Undo restores the previous compact text.
3. **Given** that rewrite, **When** it applies, **Then** the whole `pat` statement body becomes the current flat steps; durations stay as `:N` unless the user edited inside that span; comments outside the statement, other statements, and `pat name =` vs shorthand `name =` are preserved.
4. **Given** an already-flat `pat`, **When** a cell is edited, **Then** the statement span is patched as one undo step with no expand side effects.

### User Story 3 — Arrangement grips rewrite classic seq/channel (Priority: P1)

**Why this priority**: Completes the chosen scope (tracker plus visual sequence editing) without replacing seek/loop.

**Independent test**: On a song with `seq lead = a b c` used by one channel, move block `b` before `a` via grip or Move controls; confirm the `seq` line updates and Undo restores it; seek/loop still work on the ruler.

**Acceptance scenarios**:

1. **Given** the Pattern Grid, **When** the user clicks a pattern block (not a grip), **Then** that block occurrence is selected, Monaco jumps to the `pat` as today ([014](../../complete/014-pattern-grid-seek-and-loop/spec.md)), clicking a *different* occurrence of the same pattern moves the active block selection to that occurrence (rather than clearing selection), and clicking the *same* occurrence a second time clears selection. Double-clicking a block, or pressing **Edit** in the selected-block bar, opens the Pattern Tracker on that block occurrence.
2. **Given** a block that comes from a classic `seq name = …` item, **When** the user reorders, duplicates, or deletes via grip or Move / Duplicate / Delete controls, **Then** that `seq` statement is rewritten, item modifiers (`bass_pat:oct(-1)`) are kept on the item, and the editor re-parses immediately without waiting on autosave or parse debounces.
3. **Given** a block that is a top-level `seq` / `pat` token on `channel N => …`, **When** arrangement mutates that reference, **Then** the channel clause is rewritten while `inst`, `speed`, and `lock` stay.
4. **Given** `pat*4` or `(a b)*2` on a classic `seq` RHS, **When** displayed, **Then** blocks show the expanded list; the first reorder or repeat-count edit confirms flatten and rewrites an explicit list (`a a a a` or `a b a b`).
5. **Given** several channels that share one `seq` definition, **When** the user mutates that sequence, **Then** the definition changes for all consumers and the UI states that shared impact.
6. **Given** blocks driven by `cat()`, `alias`, `section`, `form`, or `channel auto`, **When** shown, **Then** they are read-only in the visual surface and point at the text ([008](../../complete/008-song-composition-abstractions/spec.md)).
7. **Given** the timeline ruler, **When** the user seeks or sets a loop without using a grip, **Then** behaviour matches [014](../../complete/014-pattern-grid-seek-and-loop/spec.md).

### User Story 4 — Bidirectional sync and undo (Priority: P1)

**Why this priority**: The product promise is visual ↔ text without a second song model.

**Independent test**: Edit a cell, Undo in Monaco, confirm the tracker reverts; type a note in Monaco for that `pat`, confirm the tracker updates after parse.

**Acceptance scenarios**:

1. **Given** a successful parse, **When** `parse:success` fires, **Then** the step/sequence model rebuilds; selection is remembered as pattern name + step index (not a source offset).
2. **Given** a visual writeback, **When** it applies, **Then** it uses undoable Monaco replace with a distinct edit source (`pattern-editor` or `sequence-editor`) and does not call `setValue` on the whole buffer.
3. **Given** the tracker or arranger has focus, **When** parse refreshes the view, **Then** focus and caret are not stolen by Monaco.
4. **Given** one pointer gesture that paints several cells, **When** it completes, **Then** it is a single undo step.

### User Story 5 — Pointer-first input (Priority: P2)

**Why this priority**: Future-proofs touch without shipping a tablet layout in v1.

**Independent test**: With the tracker focused, enter a note from the palette with pointer only; move a sequence block with Move buttons without dragging; confirm no action requires hover alone.

**Acceptance scenarios**:

1. **Given** tracker and arrangement controls, **When** interacting, **Then** input uses Pointer Events; no hover-only actions.
2. **Given** cell and grip targets, **When** the author uses the zoom control, **Then** targets grow; at the largest step size, primary targets are at least about 44 CSS pixels on the short edge.
3. **Given** tracker keyboard entry, **When** focus is in Monaco or elsewhere, **Then** tracker note keys are inactive so they do not fight Monaco or MIDI step entry ([065](../../complete/065-web-midi-step-entry/spec.md)).
4. **Given** every drag gesture (cell paint, block reorder), **When** the surface is used without drag, **Then** an equivalent button or palette control exists.
5. **Given** the tracker or arrangement grip area, **When** rendered, **Then** `touch-action` is set so the browser does not claim the gesture for scroll/zoom.

### User Story 6 — Play the open pattern and follow its steps (Priority: P1)

**Why this priority**: Note entry is only half of a tracker. The author needs to hear the phrase under the caret, and see which step is sounding.

**Independent test**: Open `pat melody = C4 D4 . _`, press Play, hear only that pattern, and watch each cell highlight in order, including the rest and the sustain. Stop clears the highlight. Click a note cell and hear that pitch. The editor buffer is unchanged.

**Acceptance scenarios**:

1. **Given** the tracker is showing pattern `P`, **When** the user presses Play, **Then** only `P` is auditioned, on the same instrument and channel CodeLens pattern preview already uses (inline `inst` in `P`, else the channel whose sequence contains `P`, else the first instrument). The editor buffer is not modified.
2. **Given** that audition is running, **When** a step is sounding, **Then** that cell is highlighted, including rest and sustain steps. The highlight is separate from the selected cell.
3. **Given** Play is running, **When** the user presses Stop, **Then** audition stops and the highlight clears. Pressing Play again while it is already running also stops it.
4. **Given** the user presses Loop, **When** `P` repeats, **Then** each pass highlights from the first step again until Stop.
5. **Given** CodeLens ▶ Preview or ↺ Loop is used on the same pattern the tracker is showing, **When** that audition runs, **Then** the tracker highlights the same steps.
6. **Given** the tracker is open on pattern `P` and transport is playing the song, a play-from step, a loop range, or a Pattern Grid section, **When** playback is inside an occurrence of `P`, **Then** that step’s cell is highlighted, including rests and sustains. Play and Loop stay available for pattern-only audition. Outside `P`, the highlight is clear.
7. **Given** no instrument can be resolved, **When** Play is pressed, **Then** the existing preview error is shown and no cell is highlighted.
8. **Given** a read-only pattern (declaration modifier), **When** Play is pressed, **Then** the definition is still auditioned. Read-only blocks edits, not playback.
9. **Given** the tracker is showing pattern `P` and **Hear on click** is enabled (the default), **When** the user clicks a note cell, **Then** that pitch is auditioned and the editor buffer is unchanged. The instrument is the latest inline change at or before that step, including a temporary `inst(name, N)` that still covers the step; otherwise the channel that plays `P`; otherwise the first instrument in the file. A sustain cell that continues a note auditions that note. A named hit auditions that hit. A rest, or a sustain that does not continue a note, stays silent. The click still selects the cell.
10. **Given** the author turns **Hear on click** off, **When** they click a cell, **Then** the cell is selected and nothing is auditioned. The choice is remembered on this machine. Turning the control back on restores click audition.
11. **Given** song transport is playing, **When** the user clicks a note cell with **Hear on click** enabled, **Then** that note is auditioned and song playback continues. **Given** pattern Play or Loop is running, **When** the user clicks a note cell, **Then** that pattern audition stops and the cell is auditioned instead.
12. **Given** the tracker is open on pattern `P` and `P` appears on at least one channel timeline, **When** the user presses **Slice** in the tracker toolbar, **Then** Desktop plays the multi-channel arrangement slice ([087](../../complete/087-pattern-combination-preview/spec.md)) at the tethered Pattern Grid block (or at the first channel occurrence of `P` when no block was clicked) while highlighting `P`’s sounding step in the tracker. Pressing **Stop slice** stops slice playback without modifying the editor buffer. When `P` is unused on every channel timeline, **Slice** is disabled.
13. **Given** the tracker is open on pattern `P`, **When** `P` is selected from a Pattern Grid block, the tracker dropdown, CodeLens **Edit**, or the Monaco caret, **Then** matching Pattern Grid blocks carry a non-dimming active-pattern tether outline even if block selection was cleared, and the tracker header shows compact song context (tethered channel, sequence, 1-based step window, instrument, and any sequence item modifier such as `:oct(-1)`, plus total channel usage count `Used ×N` or `Unused`).

### Edge cases

- Empty `pat` RHS: tracker shows an empty editable step list (or a single rest row) without inventing tokens until the author adds one.
- Pattern used only via composition sugar: arranger read-only; tracker may still edit the underlying `pat` definition when selected from text or a navigable block.
- Shared `seq` rename of item order while song transport is active: writeback still applies; transport follows existing hot-reload / parse rules. Pattern-only audition (User Story 6) does not rewrite the buffer.
- Quoted pattern token blobs: treated as compact RHS (flatten on first edit).
- Duration `:N` displayed as a multi-step span: editing inside the span may rewrite that atom’s duration form; viewing alone does not expand `:N` into a pile of `_` in source.

## Requirements

### Functional requirements

- **FR-001**: System MUST treat the `.bax` editor buffer as the sole durable song source; visual editors MUST NOT maintain a parallel persisted song model.
- **FR-002**: System MUST project parsed `patternEvents` into a step model for the tracker without changing language semantics.
- **FR-003**: System MUST write pattern and sequence mutations through undoable Monaco edits that re-parse immediately via the existing Desktop pipeline (bypassing typing/autosave debounces for both `pattern-editor` and `sequence-editor` writes).
- **FR-004**: Viewing a compact RHS MUST NOT rewrite the file. The first mutating rewrite that expands `*`, parentheses, or quoted lists on a tracker `pat` MUST apply immediately as one undoable Monaco edit (header notice warns; Undo restores). The first mutating rewrite that expands a classic compact `seq` from Pattern Grid arrangement MUST confirm first; Cancel MUST leave source unchanged.
- **FR-005**: System MUST preserve statement keyword form (`pat` vs shorthand), comments outside the rewritten statement, and sequence item modifiers when rewriting.
- **FR-006**: System MUST keep composition constructs (`cat`, `alias`, `section`, `form`, `channel auto`) and declaration-modified patterns read-only in the visual surfaces.
- **FR-007**: System MUST preserve Pattern Grid seek/loop and click-to-navigate when arrangement grips are unused.
- **FR-008**: System MUST expose visual mutations as named commands (`setStep`, `setEffect`, `moveItem`, `duplicateItem`, `deleteItem`, and equivalents) so input devices share one write path.
- **FR-009**: System MUST NOT invent new directives, effects, note syntax, or chip-specific pattern columns.
- **FR-010**: Shared projection and serialization logic MUST live in platform-agnostic `app-core` (or engine read-only helpers); Desktop hosts the v1 UI.
- **FR-011**: The tracker MUST audition the open pattern alone and highlight the sixteenth step that is sounding, including rests and sustains, without modifying the editor buffer. While the tracker is open, song transport (full song, play-from, loop range, or a Pattern Grid section) MUST highlight the same way when playback is inside an occurrence of that pattern.
- **FR-012**: The tracker MUST audition a clicked cell when **Hear on click** is enabled. The control defaults to on, and the author’s choice MUST be remembered on this machine. A click MUST select the cell and MUST NOT modify the editor buffer. Rests and sustains that do not continue a note MUST stay silent. Song transport MUST keep playing. The instrument is the one active at that step (User Story 6, scenario 9). When **Hear on click** is enabled, entering a note from the keyboard or note palette MUST audition that pitch on the same instrument resolution.
- **FR-013**: Effect and instrument edits MUST use the existing language forms. A note MAY carry several effect suffixes. An instrument override is `inst name` from that step on, or `inst(name, N)` for the next N notes. A named effect is an `effect name = ...` statement referenced as `<name>`. The tracker MUST be able to append a new `pat` and MUST open from a CodeLens **Edit** action on a `pat` line. That action appears only where the tracker can open (Desktop with the Pattern Grid feature enabled) and does not depend on the pattern preview CodeLens setting. **New** MUST ask which channel the pattern is for when the song has channels, suggest a free `name_pat` from that channel’s patterns and instrument, and append the name to that channel’s classic `seq` or `pat` list without expanding repeats. For a channel driven by `section` / `form`, **New** MUST ask whether to add the name to an existing section’s role line or to a new section listed in the form. This create path is the only place the tracker writes `section` or `form` text; Pattern Grid arrangement edits on those lanes stay read-only (FR-006). Effect and instrument editing MUST use a modal popup. Effect text MUST NOT resize the cell; a corner mark opens the popup. Whether the tracker is open MUST be remembered for the next Desktop session.

- **FR-014**: Pattern Grid and Pattern Tracker MUST stay visibly tethered while open: double-clicking a Pattern Grid block (or using the selected-block **Edit** button) MUST open the tracker tethered to that block occurrence; Pattern Grid blocks matching the open tracker pattern MUST show a non-dimming tether outline without dimming unselected blocks; the tracker header MUST display channel/sequence/instrument/usage context (and any sequence item modifier badge on the tethered slot); and the tracker toolbar MUST offer **Slice** playback ([087](../../complete/087-pattern-combination-preview/spec.md)) alongside solo pattern Play/Loop when the pattern is used on a channel timeline. Block **Edit**/double-click opens the tracker; the drawer is always shown in Visual Mode (amended 2026-12-14: the View / Panels toggles, `Ctrl/Cmd+Shift+T`, and the tracker Close control were removed on Desktop — see spec 116).

### Non-goals

- Piano roll or pitch-vs-time editing surface.
- Per-cell volume column or FamiTracker-style instrument column (language has no such columns).
- Game Boy `subpat` multi-column tracker rows (still future under [103](../../complete/103-instrument-editor-workspace/spec.md)).
- Automatic scale-lock snapping of notes in the grid ([007](../../complete/007-scale-awareness/spec.md) diagnostics on written text still apply).
- Web-lite tracker or arranger UI in this feature.
- Replacing Monaco as the primary text editor.
- Dragging arrangement blocks as a substitute for seek/loop (014 remains authoritative for ruler behaviour).

## Success criteria

- **SC-001**: A flat pattern can be fully note-edited in the tracker with round-trip to text and Undo.
- **SC-002**: A compact pattern’s first tracker edit flattens immediately as one undo step; a compact classic `seq` arrangement edit still confirms (Cancel leaves source unchanged).
- **SC-003**: Classic `seq` reorder/duplicate/delete updates source; shared-seq impact is visible; composition lanes stay read-only.
- **SC-004**: Seek/loop and click-to-navigate regressions are absent relative to 014/100.
- **SC-005**: Unit tests cover projection, flatten serialization, and seq/channel rewrite before Desktop UI is considered complete.
- **SC-006**: User-facing docs state flatten-on-edit and the read-only cases.
- **SC-007**: Play and Loop audition only the open pattern; the sounding step is highlighted, including rests and sustains; Stop clears the highlight; the editor buffer is unchanged. With the tracker open, song and section playback highlight the open pattern’s cell at the playhead.
- **SC-008**: With **Hear on click** on, clicking a note, a sustain that continues that note, or a named hit auditions it and leaves the buffer unchanged; keyboard/palette note entry auditions the written pitch the same way. Rests stay silent. Turning the control off selects the cell without a sound (and skips entry audition), and that choice is still off the next time the tracker opens.

## Assumptions

- Feature id **105**; Desktop is the primary IDE ([constitution](../../constitution.md) §VIII).
- Instrument editor writeback (`applyUndoableReplace`) is the precedent for Monaco mutations.
- Statement spans come from Peggy statement locations; event-level locs alone are insufficient for repeats.
- Implementation issues for the four work slices are filed under the parent feature issue.

## Open questions

- Exact chrome for hosting the tracker (dedicated panel vs modal vs split under the Pattern Grid) can be resolved in `plan.md` without changing FR-001–FR-010.
- Compact classic `seq` flatten confirmation remains session-remembered per statement; tracker `pat` edits no longer prompt.

## References

- Parent issue: https://github.com/kadraman/beatbax/issues/239
- Implementation: [edit model (#240)](https://github.com/kadraman/beatbax/issues/240), [tracker panel (#241)](https://github.com/kadraman/beatbax/issues/241), [arrangement handles (#242)](https://github.com/kadraman/beatbax/issues/242), [docs (#243)](https://github.com/kadraman/beatbax/issues/243)
- [specs/global/language.md](../../global/language.md)
- [specs/complete/014-pattern-grid-seek-and-loop/spec.md](../../complete/014-pattern-grid-seek-and-loop/spec.md)
- [specs/complete/100-pattern-grid-zoom/spec.md](../../complete/100-pattern-grid-zoom/spec.md)
- [specs/complete/008-song-composition-abstractions/spec.md](../../complete/008-song-composition-abstractions/spec.md)

## Amendment (117/118)

- **FR-013**: on Desktop the tracker's effect editing is also reachable from the step-editor **knob bar** (117 US6 / 118 T041-T043): knob pages NOTE / VIB / ARP / BEND write through the same `setEffect` / `setEffectsOnNotes` path, with a "this note only / all ×N" prompt for shared named effects. The modal popup remains as the full editor. See [117](../117-visual-composition-workspace/spec.md) and [118](../118-visual-groovebox-controls/spec.md).
