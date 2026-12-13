---
title: "Hybrid song arranger and multi-channel step workspace"
id: 113
slug: "hybrid-arranger-step-workspace"
status: "complete"
authors:
  - "kadraman"
created: "2026-11-29"
updated: "2026-12-01"
issue: "https://github.com/kadraman/beatbax/issues/283"
area: "desktop"
related:
  - "specs/global/language.md"
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
  - "specs/complete/087-pattern-combination-preview/spec.md"
  - "specs/complete/100-pattern-grid-zoom/spec.md"
  - "specs/features/015-song-timing-pattern-grid-inspector/spec.md"
---

# Feature Specification: Hybrid song arranger and multi-channel step workspace

## Summary

Evolve BeatBax Desktop’s Pattern Grid and Pattern Tracker ([105](../../complete/105-tracker-pattern-editor/spec.md)) into a unified **horizontal DAW-style song arranger + docked multi-channel step editor** while keeping `.bax` text in Monaco as the sole durable source of truth and adding **no new language syntax**.

1. **Pattern assembly & variation**: **Dup** remains a **linked** sequence-slot duplicate (same `pat` name; DAW-style). **Clone Unique** forks one block occurrence into a new `pat` and rewrites only that slot. First tracker edit of a multi-used tethered pattern offers **Make unique for this block** vs **Edit all ×N**. Pattern Grid ghosts non-primary same-name blocks. Later: **Swap Pattern**, **Insert Existing Pattern**, and a collapsible **Pattern Bank**.
2. **Visual `section` / `form` arrangement**: Reorder, duplicate, delete, and clone sections in `form` lists, and swap/clone/insert role patterns inside `section` definitions ([008](../../complete/008-song-composition-abstractions/spec.md)), lifting the `section`/`form` read-only wall from 105 while keeping `cat()` and `alias` read-only.
3. **Aligned Multi-Channel Slice Step View**: Toggle the docked tracker between **1 Lane** (single `pat`) and **All Channels** (stacked horizontal 16th-note rows for every song channel across the focused block/section window), so composers can see counterpoint, bass, and drums aligned step-for-step and click any channel row to edit its underlying `pat`.

## Problem

1. **Assembling patterns into a song still requires round-trips to text**: Spec 105 supports `New` pattern creation and `◀ ▶ Dup Del` on classic `seq` items. **Dup** correctly creates another linked reference to the same `pat`, but composers cannot fork one occurrence into a variation (`Clone Unique`) without the Expand / step-edit path mutating every other bar that shares that `pat`, nor can they visually tell which grid block is the primary vs a linked Dup.
2. **Structured songs (`section` + `form`) hit a visual dead end**: `section` and `form` are BeatBax’s primary structured-song model (Beginner Mode, New Song Wizard, MIDI import 104), yet Pattern Grid arrangement controls treat `section`/`form` lanes as read-only (`105 FR-006`).
3. **Single-pattern editing lacks vertical harmonic/rhythmic context**: Chiptune writing across 4–5 monophonic voices depends on seeing melody, harmony, bass, and percussion on the same 16th-note grid. A classic vertical 64-row tracker conflicts with BeatBax’s variable-length, channel-agnostic `pat` model and horizontal timeline, whereas a **horizontal multi-channel slice matrix** keeps time left-to-right across both panes and handles shorter repeating patterns via ghosted loop cells.

## User scenarios

### User Story 1 — Assemble, swap, and fork patterns visually (Priority: P1)

**Why this priority**: Solves "we have patterns, but no good way of bringing them together" for both classic `seq` and `section` songs.

**Independent test**: On a song where `bass_pat` plays 4 times in `seq bass_seq`, select occurrence 4, click **Clone Unique**, edit step 4 in the tracker, and confirm bars 1–3 still play `bass_pat` while bar 4 plays `bass_pat2` and Undo reverts the whole fork in one step.

**Acceptance scenarios**:

1. **Given** a selected Pattern Grid block (or an open pattern in the tracker with `Used ×N` where `N > 1` and a tethered block), **When** the user triggers **Clone Unique**, **Then** BeatBax suggests/creates a free `pat` copy (via `suggestPatternName`, e.g. `bass_pat` → `bass2_pat` with copied RHS), rewrites *only* that block’s reference in its classic `seq` or `channel` list (preserving item modifiers such as `:oct(-1)`), selects the new pattern in the tracker, and commits the whole change as one Monaco undo step.
2. **Given** the Pattern Tracker is open on a pattern with `Used ×N` (`N > 1`) and a tethered block, **When** the user makes the first step/content edit in that session for that shared `pat`, **Then** BeatBax prompts **Make unique for this block** vs **Edit all ×N** (and Cancel) *before* any Expand confirm; **Make unique** runs Clone Unique then re-applies the pending edit on the clone (Expand still applies if the clone’s RHS is compact); **Edit all ×N** continues on the shared `pat` (remembered for the rest of the session for that `statementKey` so it is not re-prompted every cell).
3. **Given** a channel lane with two or more blocks that share the same `pat` name, **When** the Pattern Grid renders them, **Then** the chronologically first instance on that lane is the **primary** (full opacity) and later same-name instances are **linked ghosts** (muted / reduced opacity), except a selected or tracker-open block which stays full opacity; tooltips distinguish primary vs linked.
4. **Given** the user clicks **Dup** on a selected block, **When** the sequence is rewritten, **Then** a linked slot copy of the same `pat` name is inserted (existing 105 behavior); Dup does **not** create a new `pat` definition.
5. **Given** a selected Pattern Grid block on an editable lane, **When** the user chooses **Swap** and picks another defined `pat`, **Then** that slot’s pattern name is replaced while preserving any item modifiers (`:oct(-1)`) on the slot.
6. **Given** an editable `seq`, `channel`, or `section` role lane, **When** the user triggers **Insert Pattern** (`+`) and picks an existing `pat`, **Then** the pattern reference is inserted after the selected block (or at the end of the lane when none is selected) without appending a duplicate `pat` definition.
7. **Given** the collapsible **Pattern Bank** strip on the Pattern Grid, **When** opened, **Then** every defined `pat` in the file is listed with its usage count, **Unused** patterns are visually badged, clicking a pill opens it in the tracker, and choosing **Insert** places it onto the active channel/section target.
8. **Given** a compact `seq` (`bass_pat*4`), **When** **Clone Unique** or **Swap** targets one pass of that repeat, **Then** the existing session-scoped flatten confirmation from 105 applies before expanding `bass_pat*4` into explicit items (`bass_pat bass_pat bass_pat bass2_pat`).

### User Story 2 — Arrange `section` and `form` songs on the Pattern Grid (Priority: P1)

**Why this priority**: Makes BeatBax’s structured composition model (`spec 008`) a first-class visual citizen instead of forcing authors back to raw text for every arrangement change.

**Independent test**: Open a song with `form main = intro > theme > outro`, duplicate `theme` and move it on the Form lane, then swap Channel 4’s pattern in the cloned section; confirm `form main` and `section` blocks update cleanly and Undo restores them.

**Acceptance scenarios**:

1. **Given** a song with a `form` lane in the Pattern Grid, **When** the user selects a section header block and uses **Move earlier (`◀`)**, **Move later (`▶`)**, **Duplicate (`Dup`)**, or **Delete (`Del`)**, **Then** the `form` statement’s section list is rewritten while preserving its separator style (`,` vs `>`) and surrounding comments.
2. **Given** a `section` header block on the `form` lane, **When** the user triggers **Clone Section**, **Then** a new `section <name> { … }` copy with the same role assignments is inserted above the `form` statement and referenced at that slot in `form`, as a single undoable edit.
3. **Given** a channel block inside a `section` (block form or Beginner `section … use …`), **When** the user triggers **Swap**, **Clone Unique**, **Insert**, **Move**, or **Delete** on that role’s item, **Then** that `section`’s role line is rewritten (converting one-line `section … use` to a block when a role gains/loses items so arity diverges), and any resulting role-length difference is surfaced clearly.
4. **Given** lanes driven by `cat(...)`, `alias`, or multi-form ambiguity where a channel is not bound to a single editable `section` role, **When** inspected, **Then** they remain read-only with **Go to text**.

### User Story 3 — Edit in vertical harmonic/rhythmic context via Multi-Channel Slice View (Priority: P2)

**Why this priority**: Brings classic tracker multi-voice awareness into BeatBax’s horizontal layout without forcing fixed-length frames or vertical scrolling.

**Independent test**: Click a block in bar 2 (`steps 17–32`), switch the tracker from **1 Lane** to **All Channels**, verify Channels 1–4 appear stacked on aligned steps `01..16`, click a note on Channel 3’s row to switch active editing to Channel 3’s `pat`, change that step, and confirm Monaco updates Channel 3’s `pat`.

**Acceptance scenarios**:

1. **Given** the tracker is open with a tethered block or section window (`startStep..endStep`), **When** the user toggles **All Channels**, **Then** all song channels render as stacked horizontal step rows aligned on a shared 16th-note column header covering that window, respecting channel colors and mute/solo controls.
2. **Given** **All Channels** mode, **When** the user clicks a step cell on another channel’s row that maps to an editable `pat` step, **Then** that channel’s `pat` becomes the active editable pattern at the corresponding local step without closing or jumping the slice window.
3. **Given** a channel in the slice window whose `pat` is shorter than the window and repeats (`arp_motif*4`), **When** rendered in **All Channels** mode, **Then** the first pass renders as primary editable cells and subsequent passes in the window render as **ghost repeat cells**; attempting to edit a ghost cell offers **Edit primary step** (affects all repeats) or **Clone / Unroll** for that slot.
4. **Given** a channel block in the slice window that carries a sequence transform (`:oct(-1)` or `:rev`) or declaration modifier, **When** rendered in **All Channels** mode, **Then** the row header badges the transform; pitch-shifted slots (`:oct`) still edit raw `pat` tokens (with clear pitch-offset notice), while time-reordering transforms (`:rev`, `:rot`) mark cells read-only in slice view so step indices are never mis-mapped.
5. **Given** channels in the focused section/slice whose resolved step totals differ, **When** viewed in **All Channels** mode, **Then** shorter rows show explicit tail/end markers aligned with [015](../015-song-timing-pattern-grid-inspector/spec.md).

### Edge cases

- **Unused patterns in All Channels mode**: If the user selects an `Unused` pattern from the Pattern Bank or dropdown while in **All Channels** mode, the tracker falls back to **1 Lane** (with a hint that the pattern is not yet placed on a timeline) until placed.
- **Deleting the last section in a `form` or last item in a `section` role**: Refused with a clear inline message rather than producing invalid empty `form` / role syntax.
- **Collision with generated `<section>_<role>` sequence names**: Checked via the same validation rules established in 105 (`tracker-new-pattern.ts`).

## Requirements

### Functional requirements

- **FR-001**: System MUST preserve `.bax` text in Monaco as the single durable song model; every assembly, section/form, and multi-channel slice mutation MUST apply as a single undoable Monaco edit (`applyUndoableReplace`) followed by immediate parse.
- **FR-002**: System MUST NOT introduce new `.bax` directives, keywords, or AST/ISM/scheduler changes.
- **FR-003**: System MUST provide `clonePatternSlot` for classic `seq` and top-level `channel` item lists (Phase 0), and later `swapSequenceItem` / `insertSequenceItem` plus `section` role support, preserving item modifiers and respecting 105’s compact-statement flatten confirmation.
- **FR-003a**: Pattern Tracker MUST intercept the first content edit of a multi-used tethered pattern with **Make unique for this block** vs **Edit all ×N** before Expand; Expand remains solely about compact RHS flatten.
- **FR-003b**: Pattern Grid MUST style non-primary same-`patName` blocks on a channel lane as linked ghosts; Dup MUST remain a linked slot duplicate and MUST NOT create a new `pat` definition.
- **FR-004**: System MUST provide `moveFormSection`, `duplicateFormSection`, `deleteFormSection`, and `cloneSectionInForm` operations in `packages/app-core` that preserve the authored `form` separator (`,` vs `>`) and validate section/generated-seq name uniqueness.
- **FR-005**: Pattern Grid MUST offer a collapsible **Pattern Bank** listing all defined `pat`s, highlighting `Unused` patterns (`usageCount === 0`), and allowing click-to-edit and insert-onto-lane actions with pointer-only equivalents (no drag-only actions).
- **FR-006**: Pattern Tracker MUST support toggling between **1 Lane** and **All Channels** slice projection for an active timeline window (`startStep..endStep`), distinguishing primary steps, ghosted loop passes, and read-only time-transformed (`:rev` / `:rot`) rows.

### Non-goals

- Classic vertical hex tracker UI (time continues to flow left-to-right across both Pattern Grid and Step Editor).
- Arbitrary unquantized DAW clip positioning, overlapping clips on one monophonic channel, or piano-roll pitch-vs-Y grid.
- Editing `cat(...)` or `alias` expressions visually (remain read-only with **Go to text**).
- Web-lite editing UI in this feature (platform-agnostic writeback stays in `packages/app-core`).

## Success criteria

- **SC-001**: Cloning a repeated block creates a unique `pat` copy, updates only that slot in `seq` / `channel` / `section`, and reverts cleanly in one `Ctrl/Cmd+Z`.
- **SC-002**: Unused `pat` definitions are visible in the Pattern Bank and can be inserted or swapped onto a channel or section without typing in Monaco.
- **SC-003**: `form` section order and `section` role patterns can be edited visually with round-trip fidelity and zero regressions to `spec 008` expansion semantics.
- **SC-004**: **All Channels** slice mode aligns 16th steps across all chip channels for the focused window, switches editable pattern on row click, and prevents silent mis-edits on ghost repeats or `:rev`/`:rot` transforms.

## Assumptions

- Spec 105 Stage A coupling (immediate parse on `pattern-editor` and `sequence-editor` writebacks, instance-aware block selection, tether badges, and **Slice** playback) is the baseline this feature extends.
- Feature stays behind the existing Pattern Grid capability / feature flag on Desktop.

## Open questions

- Whether clicking a ghost repeat cell in **All Channels** mode should default to a two-button inline popover (**Edit all repeats** vs **Clone Unique for this pass**) or require clicking **Clone Unique** first. Default in `plan.md`: inline two-choice popover so neither accidental global mutation nor silent unrolling happens.

## References

- Baseline tracker & grips: [specs/complete/105-tracker-pattern-editor/spec.md](../../complete/105-tracker-pattern-editor/spec.md)
- Composition (`section` / `form`): [specs/complete/008-song-composition-abstractions/spec.md](../../complete/008-song-composition-abstractions/spec.md)
- Arrangement slice playback: [specs/complete/087-pattern-combination-preview/spec.md](../../complete/087-pattern-combination-preview/spec.md)
- Timing inspector alignment: [specs/features/015-song-timing-pattern-grid-inspector/spec.md](../015-song-timing-pattern-grid-inspector/spec.md)

## Amendment (117/118)

- **FR-005**: the Pattern Bank strip is the **bank drawer** in Visual Mode (117), which also lists sequences and the all-rest **silence** tag (118 T050).
- **Block grips**: the row of text action buttons on a selected block is replaced by a context menu, keyboard and drag (117 FR-007); blocks stay selectable and show Master / Linked badges.
- Long selections auto-follow (scroll only, never during a manual scroll; setting in Settings → General) — 118 T051 / FR-008. See [117](../117-visual-composition-workspace/spec.md) and [118](../118-visual-groovebox-controls/spec.md).
