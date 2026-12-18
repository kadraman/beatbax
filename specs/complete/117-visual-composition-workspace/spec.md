---
title: "Visual composition workspace"
id: 117
slug: "visual-composition-workspace"
status: "complete"
authors:
  - "kadraman"
created: "2026-12-06"
updated: "2026-12-15"
issue: "https://github.com/kadraman/beatbax/issues/287"
area: "desktop"
related:
  - "specs/complete/116-visual-text-studio-modes/spec.md"
  - "specs/features/118-visual-groovebox-controls/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/spec.md"
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/complete/087-pattern-combination-preview/spec.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
  - "specs/complete/100-pattern-grid-zoom/spec.md"
  - "specs/complete/099-instrument-editor-live-edit/spec.md"
  - "specs/complete/103-instrument-editor-workspace/spec.md"
  - "specs/complete/004-daw-channel-mixer/spec.md"
---

# Feature Specification: Visual composition workspace

> **Status: complete — slice 2 of #287 (shipped in #290).** This slice shipped pages, the bank drawer, drag-and-drop arranging and the
> Song page (Phases 0–2) plus the finished step-editor items T030/T031/T032 and knob-model T040. Step-editor 16-cell
> pages and next-pass looping, the knob bar, silence/auto-follow and docs/QA continue in
> [118](../../features/118-visual-groovebox-controls/spec.md) (slice 3 of #287).
>
> **Status: complete.** Open questions were answered from [research.md](research.md), author decisions on 2026-12-07, and the implementation review recorded in decisions 14–18 below. The first mockups are in [mockups/](../../global/mockups/index.html); their review fixed the remaining shortcuts and the FM-1 rendering constraints. On 2026-12-08 the current `beatbax-fm1-composer` Song screen was checked in the Felucca panel emulator (T001a).

## Summary

Turn Desktop's Visual Mode ([116](../../complete/116-visual-text-studio-modes/spec.md)) from "existing panels without the code editor" into a composition-first workspace, the core of [#287](https://github.com/kadraman/beatbax/issues/287). This combines three strands of that issue:

1. **Usable visual arranging and pattern editing** — a Sequence page (patterns on channel lanes) and a Song page (sequences into sections), Pattern and Sequence banks in a drawer, drag-and-drop, right-click and keyboard actions instead of rows of text buttons, a resizable step editor, and editing patterns alone or together with everything that plays at the same time.
2. **A groovebox design language** — chunky step cells, fixed channel colours, a contextual four-knob bar, section buttons, and overlays rather than permanent panels.
3. **A shared UI vocabulary with the planned M-VAVE FM-1 firmware** — the same step cell, colours, selection style, knob bar and page names, legible at 240 × 240, written down in [`specs/global/ui-vocabulary.md`](../../global/ui-vocabulary.md).

`.bax` text stays the only durable song model, and no language syntax is added.

## Problem

Spec 116 made Visual Mode exclusive and gave it the screen, but composing there is still hard:

- **One arrangement model for two kinds of song.** Classic songs put patterns into `seq` lists per channel; structured songs group per-role sequences into `section`s ordered by a `form` ([008](../../complete/008-song-composition-abstractions/spec.md)). The Pattern Grid shows both on one surface, and there is no way to build a `section` from sequences without code.
- **Banks are hard to reach.** The Pattern Bank ([113](../../complete/113-hybrid-arranger-step-workspace/spec.md)) is a collapsible strip on the grid. There is no bank for sequences, no drag from a bank to the grid, and editing a pattern from the bank is indirect.
- **Arranging is button-heavy.** Selecting a grid block shows many text actions (`◀ ▶ Dup Del Swap Clone Unique +`…), which is confusing. Blocks cannot be dragged to reorder.
- **The grid does not follow edits.** Adding or duplicating a block at the end of a lane can land off-screen.
- **Silence looks like music.** Rest-only patterns render like any other block.
- **The step editor has fixed height and limited context.** With the editor gone there is room to show more, but the Tracker cannot be resized, and editing one pattern against the others playing at the same time is awkward when their lengths differ.
- **Playback does not match editing.** Composers need to play one pattern, or everything in the current window, looping while they edit. Pattern loops already pick up edits on each pass; Pattern Grid loop ranges replay a snapshot unless transport Live is on.
- **Desktop and FM-1 risk drifting apart** without a written shared vocabulary.

## Concepts

- **Pages** — Visual Mode is organised into pages shared with FM-1, in this order: **Song**, **Sequence**, **Pattern**, **Instrument**, **Mix**. "Mode" stays reserved for Visual / Code (116).
- **Sequence page** — arrange the patterns inside sequences on channel lanes, and edit their steps. When opened from a Song role, it identifies the section, role and sequence being edited.
- **Song page** — arrange the song at the section/form level: order sections in a `form` and assign one sequence to each role in a section. It does not expose pattern blocks as role items; patterns are arranged inside sequences on the Sequence page.
- **Pattern page** — the step editor for the selected pattern, with its edit scope and knob bar.
- **Pattern Bank** — every `pat` in the file, with usage count and Unused badge (exists since 113; becomes a drawer here).
- **Sequence Bank** — every `seq` in the file, plus generated `<section>_<role>` sequences shown read-only and tagged *generated*.
- **Bank drawer** — a collapsible left drawer holding both banks.
- **Edit scope** — the step editor shows **Alone** (one pattern), **Alone with ghosts** (other channels drawn faintly behind it), or **Together** (every pattern playing in the window across all channels).
- **Linked block** — a grid block that references the same pattern as another block (113 called these grid ghosts). **Repeat pass** — a ghosted, non-editable repetition of a shorter pattern in the step editor. The two are never both called "ghost" in UI text.
- **Knob bar** — four labelled knobs attached to the step editor whose meaning follows the selection, organised in pages (NOTE, VIB, ARP, BEND, SOUND, SWEEP, PATTERN).

## User scenarios

### User Story 1 — Arrange patterns on channels (Sequence page) (Priority: P1)

**Why this priority**: Placing and reordering patterns is the most frequent arranging task and currently needs text buttons or code.

**Independent test**: On a classic `seq` song, drag `bass_b` from the Pattern Bank to the end of channel 3, drag it before `bass_a`, then press Delete on it. Each step is one undo, the grid keeps the new block in view, and the `.bax` text shows the matching `seq` edits.

**Acceptance scenarios**:

1. **Given** the Sequence page, **When** the user drags a pattern from the Pattern Bank onto a channel lane, **Then** it is inserted at the drop position (between blocks, with an insertion marker) as one undoable edit, preserving neighbouring item modifiers. Dropping onto a block never replaces it silently; replacing uses **Replace with…** in the context menu.
2. **Given** a block on an editable lane, **When** the user drags it along the lane, **Then** it moves to the drop position; dragging with the copy modifier (Ctrl on Windows and Linux, Option on Mac) inserts a linked duplicate (113 Dup semantics).
3. **Given** a selected block, **When** the user right-clicks it or presses the matching key, **Then** the same actions as today (move left/right, duplicate, delete, swap, insert, clone unique, replace with, edit, go to code) are available from a context menu and keyboard, and the block itself shows no row of text buttons.
4. **Given** auto-follow is on (the default), **When** a block is added, duplicated or moved past the visible area, **Then** the grid scrolls (without changing zoom) so that block is visible; the option can be turned off, and it never fights a manual scroll in progress.
5. **Given** a read-only lane (`cat(...)`, `alias`), **When** the user drags onto it, **Then** the drop is refused with a clear reason and **Go to code**.

### User Story 2 — Build sections from sequences (Song page) (Priority: P1)

**Why this priority**: Structured songs are BeatBax's taught model (Beginner Mode, New Song wizard), yet sections cannot be assembled from sequences visually.

**Independent test**: On a `section`/`form` song, create a new sequence `lead_hook` from two patterns on the Sequence page, create a section `chorus`, assign `lead_hook` to its lead role on the Song page, add `chorus` to the form twice, open the role's sequence on the Sequence page, and play it. Undo walks back each edit.

**Acceptance scenarios**:

1. **Given** Visual Mode, **When** the user creates a sequence with **New** from the Song page's Sequence Bank or uses **Group into sequence** on a contiguous multi-selection in one editable Sequence-page lane, **Then** a `seq` definition is added and listed in the Sequence Bank. Cross-lane grouping is refused with an explanation rather than guessing which lane to use. On the Song page, the user assigns it from the Sequence Bank to a role.
2. **Given** a section, **When** the user drops a sequence from the Sequence Bank onto one of its role lanes, **Then** that role is assigned the sequence and the Song page presents it as one sequence reference, not as its constituent patterns.
3. **Given** a pattern from the Pattern Bank, **When** the user drops it onto a Song role, **Then** BeatBax creates a one-pattern sequence named `<pattern>_seq` (appending the smallest available numeric suffix on collision) and assigns that sequence to the role in one undoable edit. The sequence is listed in the Sequence Bank and can be edited on the Sequence page.
4. **Given** a section role that already contains direct pattern items, **When** the user views it on the Song page, **Then** the existing song is preserved and the role is identified as needing conversion; an explicit **Wrap in sequence** action moves the full ordered role item list, including modifiers, into a sequence named `<section>_<role>_seq` (appending the smallest available numeric suffix on collision) and replaces the role items with that sequence reference in one undoable edit. Opening the page never rewrites existing songs silently.
5. **Given** the Song page, **When** the user creates, renames, duplicates, reorders or deletes sections, **Then** the `section` definitions and `form` list are rewritten; the song structure is shown as a row of section buttons (Intro, Verse, Chorus, … , add new) as well as on the timeline.
6. **Given** a sequence assigned to a section role, **When** the user chooses **Edit sequence**, **Then** the Sequence page opens with the section, role and sequence identified and the sequence's patterns available for editing. A return action leads back to the Song page.
7. **Given** a classic `seq` song with no sections, **When** the user opens the Song page, **Then** BeatBax explains that the song has no sections and offers to create the first one; it never converts the song silently. Because spec 008 rejects empty sections, **Create first section** creates a valid rest-backed role/form scaffold with collision-free names and leaves all existing channel bindings unchanged. Its rest placeholders are replaced by later bank drops.

### User Story 3 — Banks in a drawer (Priority: P1)

**Why this priority**: Banks are the source for drag-and-drop and the quickest way to find and edit material.

**Independent test**: On Song, search the Sequence Bank and assign a sequence to a role; switch to the Pattern source and drop a pattern onto a role, confirming the role displays the resulting sequence. On Sequence, search the Pattern Bank and edit a pattern.

**Acceptance scenarios**:

1. **Given** Visual Mode, **When** the user opens the bank drawer (toolbar, View menu or shortcut), **Then** the Sequence page lists patterns; the Song page lists sequences and offers a clearly labelled Pattern source ("drop to create a sequence"). A Song role always displays and stores a sequence reference: dropping a sequence assigns it, while dropping a pattern creates and assigns a one-pattern sequence. Instrument and Mix have no pattern or sequence bank, so the drawer says so. At window widths of 1280 px and wider it pushes the workspace aside; below that it overlays and closes after a drop. It never covers the step editor's selected cell or the mixer.
2. **Given** a bank entry, **When** the user double-clicks it or chooses **Edit**, **Then** it opens in the step editor (alone when unused; tethered to its first use otherwise, as for CodeLens Edit in 116). Generated `<section>_<role>` sequences open read-only with **Go to section**.
3. **Given** a bank, **When** the user chooses **New**, **Duplicate**, **Rename** or **Delete** on an entry, **Then** the definition is created or changed; rename updates every reference, and delete of a used entry asks first and lists its uses. Confirming used deletion explicitly deletes the definition and its references in one edit; the operation is refused if it would leave a required sequence, role or form empty. Generated entries remain read-only.
4. **Given** a pattern or sequence entry, **When** the user previews it, **Then** it plays on its own (087 combination preview rules) without changing playback position.

### User Story 4 — Edit alone or in combination, with live looping (Priority: P1)

**Why this priority**: Writing chiptune means hearing and seeing melody, bass and drums together; this is the heart of the Visual workflow.

**Independent test**: Select a 16-step lead pattern that plays against a 32-step bass and a 4-step drum loop. Switch between **Alone**, **Alone with ghosts** and **Together**, loop the window, and change a lead note while it loops; the change is heard on the next pass at the latest.

**Acceptance scenarios**:

1. **Given** the step editor, **When** the user drags its top edge, **Then** its height changes (with sensible minimum and maximum) and is remembered per editing mode.
2. **Given** a selected pattern, **When** the edit scope is **Alone**, **Then** only that pattern's steps are shown and editable; **Alone with ghosts** also shows faintly, behind it, the notes of other channels that play at the same time.
3. **Given** the edit scope **Together**, **When** patterns in the window have different lengths, **Then**:
   - the window is the tethered block or section span, as in 113 All Channels;
   - each row keeps its own length; shorter patterns repeat across the window as repeat passes;
   - a **continues** marker shows where a longer pattern is cut off by the window, and a **loop restart** marker shows where each row starts again;
   - an optional **Cycle** window (lowest common multiple of the row lengths) is available, capped, with a warning when the cap applies;
   - only the first pass of the selected pattern is editable; repeat passes and `:rev` / `:rot` rows are read-only, and `:oct` rows are editable with a pitch-offset notice (113).
4. **Given** either scope, **When** the user plays **This pattern** or **Everything in the window**, with or without loop, **Then** edits are heard while looping, on the next pass at the latest (aim: the next time the edited step is reached), without the loop stopping; stopping returns to the previous position.
5. **Given** a playing loop, **When** the user selects a different pattern or window, **Then** the loop follows the selection only if the user asks (no surprise jumps).
6. **Given** any pattern, **When** shown as step cells, **Then** cells are laid out in pages of 16 (desktop wraps in rows of 16; FM-1 pages through them); pattern length stays variable, and a 4-step pattern shows 4 live cells and repeat passes.

### User Story 5 — See silence at a glance (Priority: P2)

**Why this priority**: Rest-only blocks currently look like music, which makes arrangements hard to read.

**Independent test**: A song with `pat rest16 = . . . … .` used on channel 4 shows those blocks dimmed with their length, and they are still selectable and replaceable.

**Acceptance scenarios**:

1. **Given** a pattern whose steps are all rests, **When** rendered on the grid, in banks or in the step editor, **Then** it is shown as silence (dimmed with a hatch or low-contrast fill, not only a colour change, and with its length) and stays reachable for selection, replacement and editing. Silence is never hidden, because hiding breaks alignment between lanes.
2. **Given** a pattern made only of sustains (or sustains and rests), **When** rendered, **Then** it is shown as normal music, because a leading sustain continues the previous pattern's note.

### User Story 6 — Groovebox look and contextual controls (Priority: P2)

**Why this priority**: #287 asks for a tactile, retro instrument rather than an editor with panels.

**Independent test**: Selecting a pulse note shows the NOTE page with four labelled knobs (pitch, length, instrument, pan); dragging the length knob changes that note and is one undo; selecting a noise note relabels the knobs.

**Acceptance scenarios**:

1. **Given** a selection (note, pattern, instrument), **When** shown, **Then** the knob bar shows four labelled knobs on the current page, with tabs for the other pages; knobs can be dragged or keyboard-adjusted, stepped parameters use detents, and each completed drag is one undoable edit. More than four parameters means more pages, never more knobs.
2. **Given** a knob, **When** shown, **Then** its label says what it writes: "this note" for note tokens and effects, or "instrument ×N" for instrument settings used by N notes.
3. **Given** a note that uses a shared named effect, **When** the user turns an effect knob, **Then** BeatBax asks "this note only" (writes an inline effect on that note) or "all ×N" (edits the named effect), as 113 does for shared patterns.
4. **Given** an instrument knob, **When** the Instrument Editor Live setting is off, **Then** the change stays a draft until Apply, as in 099; with Live on, each valid change is written. Note and effect knobs always write immediately, like the tracker.
5. **Given** any surface, **When** a channel appears (lane, step row, mixer strip, ghost, visualizer), **Then** it uses that channel's fixed colour and number for the current chip.
6. **Given** Visual Mode, **When** Visualizer, Help or Copilot are needed, **Then** they open as overlays or on demand (116), not as permanent panels.

**Knob pages (Game Boy; other chips keep the page names with chip-specific labels from the chip editor schema):**

| Selection | Page | K1 | K2 | K3 | K4 | Writes to |
|-----------|------|----|----|----|----|-----------|
| Pulse or wave note | NOTE | Pitch | Length | Instrument (pick) | Pan | note token |
| Pulse or wave note | VIB | Depth | Rate | Waveform | Delay | note effect |
| Pulse or wave note | ARP | Offset 1 | Offset 2 | Offset 3 | — | note effect |
| Pulse or wave note | BEND | Semitones | Curve | Delay | Time (or port speed) | note effect |
| Noise note | NOTE | Length | Pan | Instrument (pick) | — | note token |
| Pulse instrument | SOUND | Duty | Volume | Env direction | Env period | instrument |
| Pulse 1 instrument | SWEEP | Time | Direction | Shift | — | instrument |
| Wave instrument | SOUND | Volume (4 detents) | Shape (opens wave draw) | — | — | instrument |
| Noise instrument | SOUND | Width (7 / 15) | Divisor | Shift | Env period | instrument |
| Pattern | PATTERN | Length | Instrument | — | — | pattern definition |

Note pages have no volume knob: per-note volume is not expressible in `.bax` (105 non-goal; `:vol(n)` on sequence items is rejected by `beatbax verify`). Volume is an instrument control only.

On the PATTERN page, **Length** appends rests when growing and requires confirmation before destructive truncation; compact patterns use the existing flatten-on-edit policy. **Instrument** sets or replaces the pattern's persistent inline `inst name` marker at step 0 and is disabled when the pattern has no steps. It never silently changes a channel or shared sequence item. Other chips keep NOTE / VIB / ARP / BEND / PATTERN only where their existing syntax supports the values; instrument labels and ranges come from the chip editor schema. Unsupported parameters are disabled with a reason rather than invented.

### User Story 7 — Shared vocabulary with FM-1 (Priority: P2)

**Why this priority**: The desktop and hardware versions must be recognisably the same product.

**Independent test**: A reviewer compares [`specs/global/ui-vocabulary.md`](../../global/ui-vocabulary.md) with the desktop UI and a 240 × 240 FM-1 mockup and finds the same step cell, colours, selection outline, knob bar labels and page names in the same order.

**Acceptance scenarios**:

1. **Given** `specs/global/ui-vocabulary.md`, **When** read, **Then** it defines the logical step cell and states, channel colours and numbering per chip, selection treatment, four-parameter knob pages and labels, page names and their order (Song, Sequence, Pattern, Instrument, Mix), the FM-1 button map, and platform-specific type/icon rules. Desktop uses a white selection outline and rotary/slider controls; FM-1 uses its 24 × 20 character grid, 10 × 12 cells, 3 × 5 font at 2×, RGB565 palette and labelled K1–K4 rows.
2. **Given** the desktop Visual Mode, **When** compared with the document, **Then** every listed element matches; the desktop may show more at once but reuses the same logical pieces.
3. **Given** the FM-1 repo, **When** its UI contract refers to these elements, **Then** it links to this document rather than redefining them. Current FM-1 primitives are checked in the emulator; validation of the amended Song page and page order is owned by the follow-up FM-1 feature 012 and does not require firmware implementation in 117.

### Edge cases

- Dropping onto a compact `seq` (`bass*4`) uses the 105 flatten confirmation first.
- Dragging a shared (`Used ×N`) pattern's block versus editing its content: moving never forks; editing follows 113 Make unique / Edit all.
- Very long songs: drag auto-scrolls the grid at its edges; auto-follow never fights a user's manual scroll in progress.
- Patterns with time transforms (`:rev`, `:rot`) stay read-only in Together scope (113).
- Chips with 3, 4, 5 or more channels adapt lane count, colours, knob labels and ghosts.
- Deleting the last section in a `form` or last item in a role is refused (113).
- A sequence that names itself or forms a cycle is refused when grouping or dropping, matching the expander's cycle warning.
- A Cycle window whose lowest common multiple exceeds the cap falls back to the 113 window with a warning.
- Live editing while looping must never leave the audio in an inconsistent state or drop the loop.

## Requirements

### Functional requirements

- **FR-001**: `.bax` text MUST remain the only durable song model; every gesture (drop, move, knob drag, bank action) MUST apply as one undoable edit followed by an immediate parse (113 FR-001).
- **FR-002**: The feature MUST NOT add `.bax` syntax or change AST, ISM or scheduler semantics. If a requested action cannot be expressed in existing syntax, it is out of scope until a language spec covers it.
- **FR-003**: Visual Mode MUST organise its views as the pages Song, Sequence, Pattern, Instrument and Mix, in that order, with the Sequence page and Song page for arranging (US1, US2), and MUST remember the last page per song. Instrument is a true page host reusing the 103 editor state/writeback (Code Mode keeps the modal), and Mix hosts the existing mixer as its primary surface.
- **FR-004**: A left bank drawer MUST hold the Pattern Bank and a new Sequence Bank with search, usage counts, Unused badges, edit, new, duplicate, rename, delete and preview (US3). The Sequence page lists patterns; the Song page lists sequences and a clearly labelled Pattern source whose drops create sequences. New and converted Song roles MUST use sequence references only. Existing direct-pattern roles remain intact and visibly marked for explicit conversion until wrapped in a sequence. Instrument and Mix do not list a bank. It pushes the workspace at 1280 px and wider and overlays below that. This amends 113 FR-005 (strip → drawer).
- **FR-005**: Patterns and sequences MUST be draggable from the page-appropriate bank onto valid grid targets: patterns onto Sequence-page pattern lanes, sequences onto Song-page role lanes, and patterns from the Song page's clearly labelled wrapper-only Pattern source onto Song roles. A dropped pattern MUST be wrapped in a sequence named `<pattern>_seq`; if that name collides with an authored pattern/sequence or generated section-role sequence, append the smallest available numeric suffix. The sequence and role assignment MUST be one undoable edit. Blocks MUST be draggable along and between valid lanes, with visible insertion markers and refusal on invalid targets. Dropping MUST insert, never replace; replacing is an explicit action.
- **FR-006**: Every drag action MUST have a pointer-only and a keyboard equivalent (context menu, shortcuts); 113's no-drag-only rule stays. Visual Mode shortcuts MUST be scoped to Visual Mode and MUST NOT reuse F4, F11, Shift+F11, Ctrl/Cmd+Alt+1/2, Ctrl/Cmd+Alt+I, Ctrl/Cmd+Shift+T/M, the font-zoom keys or Ctrl/Cmd+wheel.
- **FR-007**: Selecting a grid block MUST NOT show a row of text action buttons; actions move to a context menu, keyboard and drag (US1).
- **FR-008**: The grid MUST keep newly added, duplicated or moved blocks in view when auto-follow is on (default on, scroll only, never changing zoom); the option MUST be user-selectable.
- **FR-009**: Patterns whose steps are all rests MUST be shown as silence (dimmed with a non-colour cue and their length) on the grid, banks and step editor, and MUST stay selectable; sustain-only patterns MUST NOT be marked as silence (US5).
- **FR-010**: The step editor MUST be height-resizable between 160 CSS pixels and 70% of the workspace height, remembered per edit scope. (Amended by 121 T027: the height is remembered once for both scopes — flipping Alone/Together no longer resizes the panel; the legacy per-scope key still seeds the unified one.)
- **FR-011**: The step editor MUST offer Alone, Alone with ghosts and Together edit scopes. Together MUST use the 113 window and repeat-pass rule with continues and loop-restart markers and an optional Cycle window capped at 64 steps, falling back to the 113 window with a warning above that cap. Only the first pass of the selected pattern MUST be editable (US4).
- **FR-012**: Playback MUST offer This pattern and Everything in the window, each with loop. Edits MUST be heard while looping on the next pass at the latest, without stopping the loop, whether or not transport Live is on (087 / 014 baseline).
- **FR-013**: A contextual knob bar MUST follow the selection with four knobs per page and the pages in the US6 table; labels MUST come from the chip editor schema (103) so core does not depend on a plugin. Each completed adjustment MUST be one undo. Effect knobs MUST write through the 105 `setEffect` path and prompt for shared named effects; instrument knobs MUST use the instrument writeback and follow the Instrument Editor Live / Apply setting (099).
- **FR-014**: Channel colours and numbering MUST be fixed per chip and used consistently on every surface.
- **FR-015**: `specs/global/ui-vocabulary.md` MUST define the elements in US7 and be the reference for both desktop Visual Mode and FM-1 work.
- **FR-016**: Code Mode, web-lite and exports MUST behave as today.
- **FR-017**: Before Sequence Bank grouping or sequence drops into sequences ship, the language spec and grammar doc MUST state that a `seq` item may name another `seq` (current engine behaviour, including cycle handling).
- **FR-018**: Visual Mode MUST make the page hierarchy explicit: the Song page arranges sections and assigns sequences to roles; the Sequence page edits the patterns inside those sequences. Opening a role's **Edit sequence** action MUST identify the Song section and role in the Sequence page and provide a return path to Song. These are Visual editing rules only; existing `.bax` section role lists and Code Mode remain valid and unchanged.

### Amendments to other specs

This feature amends the following; each amended spec gets a note linking here when 117 ships.

- **105 FR-013** — effect editing moves from a modal popup to the knob bar pages (the popup may remain as a fallback).
- **113 FR-005** — the Pattern Bank strip becomes the bank drawer.
- **113 / 105 block grips** — the row of text action buttons on a selected block is replaced by a context menu, keyboard and drag (FR-007).
- **116 availability table and FR-006** — adds the bank drawer, pages and knob bar to Visual Mode only; Help and Copilot open as Visual overlays instead of forcing Code Mode. Problems, Output, Find, Replace and Command Palette keep their 116 Code-mode behaviour.
- **103 Instrument Editor hosting** — Visual's Instrument page reuses the same instrument selection, draft, Live / Apply and writeback state as the 103 workspace; Code Mode keeps the modal.
- **FM-1 `specs/global/ui.md` and FM-1 spec 005 D1** — page order becomes Song → Sequence → Pattern → Instrument → Mix, and the FM-1 Song screen becomes the section and form builder (it was a lane overview). Recorded in the FM-1 repo by linking to `specs/global/ui-vocabulary.md`.

### Non-goals

- New `.bax` syntax, language semantics or audio engine changes.
- Per-note volume (not expressible today).
- A one-step conversion of classic `seq` songs to `section` / `form`.
- A DAW-style free timeline, overlapping clips on one channel, or a piano roll as the primary view.
- Building the FM-1 firmware (this feature only defines the shared vocabulary and checks legibility).
- Copying the look or branding of a specific commercial product.
- Web-lite editing UI.
- AI-generated music as part of the workflow.

## Success criteria

- **SC-001**: A new user can arrange a 4-channel song from the banks on the Sequence page, and assemble a 3-section song on the Song page, without opening Code Mode.
- **SC-002**: Every arranging action is reachable by drag, by context menu and by keyboard, and no text action row appears on block selection.
- **SC-003**: Editing a pattern Together with patterns of different lengths never edits a repeat pass by mistake, and live edits are heard while looping.
- **SC-004**: All-rest patterns are distinguishable from music at a glance on every surface.
- **SC-005**: `specs/global/ui-vocabulary.md` exists, Desktop Visual Mode matches it in a side-by-side review with the shared Desktop mockups in `specs/global/mockups/`. (FM-1 device-screen layout and emulator validation are tracked in the FM-1 repository, not here.) Step-editor conformance to mockups 01/03 shipped as [spec 121](../complete/121-step-editor-mockup-conformance/spec.md).
- **SC-006**: All existing Code Mode, web-lite and export tests pass unchanged.
- **SC-007**: A user can tell from the page labels and mockups that Song assigns one sequence per role, while Sequence edits the patterns inside a sequence; no Song role drop presents a bare pattern as its final arrangement item.

## Assumptions

- Spec 116 (Visual/Code modes) has shipped; this feature replaces the Visual Mode layout it introduced.
- Spec 113 writeback helpers (Clone Unique, Swap, Insert, section/form operations) are the base for new gestures.
- `section` role items and Beginner `use` names may be sequence names (008). A `seq` item may name another `seq` in the engine, which expands nested sequences and skips cycles with a warning; this is documented by FR-017 before 117 relies on it.
- Pattern and sequence loop auditions re-parse on every pass; Pattern Grid loop ranges replay a resolved snapshot unless transport Live is on, so window looping needs new work to meet FR-012.

## Resolved decisions

Answered on 2026-12-07; reasoning and sources in [research.md](research.md#decision).

1. **Names**: pages Song, Sequence, Pattern, Instrument, Mix, in that order, shared with FM-1. "Sequence mode / Section mode" are retired.
2. **Song page on classic songs**: explain and offer to create the first section; never convert silently; no conversion action in 117.
3. **Sequence Bank contents**: includes generated `<section>_<role>` sequences, read-only and tagged; **Group into sequence** creates a sequence from selected blocks (after FR-017). Song role drops use authored sequences; pattern drops create a one-pattern sequence and assign it to the role.
4. **Different lengths in Together**: 113 window and repeat passes, continues and loop-restart markers, optional capped Cycle window; first pass of the selected pattern is the only editable one.
5. **Live edit timing while looping**: heard on the next pass at the latest; aim for the next time the step is reached.
6. **Silence**: dim, never hide; only all-rest patterns count.
7. **Auto-follow**: on by default, scroll only.
8. **Drawer placement**: left; push at 1280 px and wider, overlay below.
9. **Effects attachment**: to the note; any FX lane is a view that writes to the note token.
10. **16-step cells**: pages of 16; pattern length stays variable.
11. **Knob bar**: four knobs per page, pages per the US6 table, no note volume; instrument knobs follow Live / Apply.
12. **FM-1 button map**: SEQ cycles pages; ENV / LFO / ARP / FX pick knob pages; EDIT held opens the context menu (double-tap latches); SELECT picks up a block, CURSOR moves it, SELECT drops, HOME cancels.
13. **Keyboard map**: Delete, Ctrl/Cmd+D duplicate, Ctrl/Cmd+C/V, Ctrl/Option-drag copy, Shift and Ctrl/Cmd selection, arrow keys move the selection. Pages use Ctrl/Cmd+1–5, the drawer Ctrl/Cmd+B, edit scope Ctrl/Cmd+\ and Cycle window Ctrl/Cmd+Shift+\. This pattern plays with F7 (once) / Shift+F7 (loop); everything in the window uses F9 / Shift+F9. Shift+F10 opens the context menu and F12 goes to code. All are scoped to Visual Mode and avoid the keys in FR-006 and section-focus Alt+←/→.
14. **Classic section scaffold**: “empty” means a valid rest-backed role/form scaffold because 008 rejects empty sections. Existing classic channels are never rebound silently.
15. **Edit transactions and bank deletion**: cross-lane transfer uses one source-backed compound write and one undo. Group into sequence accepts only a contiguous selection in one editable lane. Used bank deletion requires an explicit definition-and-references confirmation and is refused if a required list would become empty.
16. **Instrument / Mix pages and PATTERN knobs**: Instrument is a true Visual page sharing 103/099 state, Mix hosts the mixer, and Code Mode keeps the 103 modal. PATTERN Length grows with rests and confirms truncation; Instrument edits only the pattern's persistent step-0 inline instrument.
17. **Limits and chip fallback**: Cycle is capped at 64 steps. Step-editor height is 160 CSS pixels to 70% of workspace height per edit scope. Non-Game-Boy chips expose only syntax/schema-backed knobs and disable unsupported parameters with a reason.
18. **FM-1 rendering and verification**: shared vocabulary means shared semantics, not identical pixels. FM-1 keeps its 24 × 20 character grid, 10 × 12 cells, 3 × 5 font at 2×, RGB565 palette and K1–K4 text/value rows. The current composer cursor is a full-width yellow bar, and the transport text is `0+0 STOP`. Feature 117's emulator check (T001a, 2026-12-08) covers the primitives that composer draws. Step cells, bar and shade glyphs, and the amended Song page are not on that firmware; FM-1 feature 012 owns those screens and their emulator/hardware validation.

## References

- Issue: https://github.com/kadraman/beatbax/issues/287
- Visual/Code modes: [116](../../complete/116-visual-text-studio-modes/spec.md)
- Arranger, banks, All Channels: [113](../../complete/113-hybrid-arranger-step-workspace/spec.md), [105](../../complete/105-tracker-pattern-editor/spec.md)
- Sections and forms: [008](../../complete/008-song-composition-abstractions/spec.md)
- Combination preview and loop: [087](../../complete/087-pattern-combination-preview/spec.md), [014](../../complete/014-pattern-grid-seek-and-loop/spec.md)
- Instrument Editor Live / Apply: [099](../../complete/099-instrument-editor-live-edit/spec.md), [103](../../complete/103-instrument-editor-workspace/spec.md)
- Shared vocabulary: [`specs/global/ui-vocabulary.md`](../../global/ui-vocabulary.md) (written in tasks T002)
- FM-1 firmware: [hugelton/Felucca](https://github.com/hugelton/Felucca)
- Research and mockups: [research.md](research.md)
