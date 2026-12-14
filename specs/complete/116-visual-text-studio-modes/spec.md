---
title: "Visual and Code studio modes"
id: 116
slug: "visual-text-studio-modes"
status: "complete"
authors:
  - "kadraman"
created: "2026-12-06"
updated: "2026-12-06"
issue: "https://github.com/kadraman/beatbax/issues/287"
area: "desktop"
related:
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/113-hybrid-arranger-step-workspace/spec.md"
  - "specs/complete/103-instrument-editor-workspace/spec.md"
  - "specs/complete/076-desktop-first-client-split/spec.md"
  - "specs/complete/014-pattern-grid-seek-and-loop/spec.md"
  - "specs/complete/059-channel-visualizer/spec.md"
---

# Feature Specification: Visual and Code studio modes

## Summary

Desktop gains two exclusive editing modes, **Visual** and **Code**, that operate on the same open `.bax` document. Only one mode is presented at a time. **Visual** is the default. It fills the workspace with the existing Pattern Grid arranger and Pattern Tracker (preferring All Channels when a timeline window is available). **Code** is the Monaco-centred layout. Pattern Grid and Pattern Tracker are Visual-only surfaces. Mode switches preserve the document text, the Monaco undo stack, and playback position. Instrument Editor, channel mixer and Fullscreen Visualizer are available in both modes; the side panel (Visualizer tab, Help, Copilot) and Problems / Output are Code-only, and opening them from Visual switches to Code.

The folder slug keeps its original `visual-text-studio-modes` name. The non-visual mode was renamed from "Text" to "Code" during implementation; a stored legacy `text` value is read as `code`.

This is the **first slice** of [#287](https://github.com/kadraman/beatbax/issues/287). Groovebox reskin, FM-1 shared UI vocabulary, fixed 16-step grids, and note-vs-step effect attachment stay out of scope; they continue in [117](../117-visual-composition-workspace/spec.md).

## Problem

BeatBax already ships Pattern Grid, Tracker (All Channels), Instrument Editor, mixer, visualizer, and Copilot, but they sit around a permanently visible Monaco editor. Composers who want a composition-first path still see a code-first shell. [#287](https://github.com/kadraman/beatbax/issues/287) asks for distinct Visual and code modes; this feature delivers the mode switch and Visual layout reuse without inventing a second app or new language syntax.

## User scenarios

### User Story 1 — Switch between Visual and Code (Priority: P1)

**Why this priority**: Exclusive modes are the core product ask of #287.

**Independent test**: Launch Desktop with a fresh profile and confirm Visual Mode is active (Pattern Grid and Tracker visible, Monaco hidden). Choose Code Mode and confirm Monaco is shown with the same text and undo history, and Pattern Grid and Tracker are hidden.

**Acceptance scenarios**:

1. **Given** a fresh install, **When** Desktop starts, **Then** Visual Mode is active.
2. **Given** Code Mode, **When** the user selects Visual Mode, **Then** Monaco is hidden (still mounted), Pattern Grid and Pattern Tracker fill the composition area, and Code Mode controls are unchecked / inactive.
3. **Given** Visual Mode, **When** the user selects Code Mode, **Then** Monaco is shown with the same buffer content, Pattern Grid and Pattern Tracker are hidden regardless of their stored panel preferences, and Visual Mode controls are unchecked / inactive.
4. **Given** either mode, **When** the user edits in that mode and switches, **Then** the other mode reflects the same `.bax` text (the Monaco model remains the source of truth).
5. **Given** Visual Mode, **When** Song Visualizer (tab), Help, Copilot, Output, or Problems is opened, **Then** Desktop switches to Code Mode and shows it there.
6. **Given** either mode, **When** the user opens the Instrument Editor, **Then** the existing Instrument Editor modal opens (spec 103) without changing mode.
7. **Given** the Settings window, **When** the user changes General → Editing mode, **Then** the workspace switches immediately and the choice persists.

### User Story 2 — Preserve undo and playback across the switch (Priority: P1)

**Why this priority**: Mode switching must not feel like loading a second project.

**Independent test**: In Visual Mode, edit a step so Monaco gains an undo entry; switch to Code; Undo restores that edit. Start playback, switch modes, confirm playhead / transport state continues.

**Acceptance scenarios**:

1. **Given** a Visual Mode step edit committed through Monaco's undo stack, **When** the user switches to Code Mode and triggers Undo, **Then** that edit reverts.
2. **Given** playback is running, **When** the user switches modes, **Then** transport continues (play/pause/stop state and song position are not reset by the mode switch alone).
3. **Given** a mode stored from a previous session, **When** Desktop starts, **Then** that mode is restored.

### User Story 3 — Move between modes from context (Priority: P2)

**Acceptance scenarios**:

1. **Given** Code Mode, **When** the user activates a `pat` CodeLens **Edit**, **Then** Desktop switches to Visual Mode and shows the requested surface. For CodeLens **Edit**, the pattern's earliest block on the Pattern Grid is selected and scrolled into view as if clicked, and the Tracker shows that block's slice ready to play and audition; a pattern not used in the arrangement opens on its own, without a block.
2. **Given** Visual Mode, **When** the user activates the grid's **Go to code** action, **Then** Desktop switches to Code Mode with the caret at that source line.
3. **Given** Visual Mode, **When** the user runs Find, Replace, or the Command Palette, **Then** Desktop switches to Code Mode first.

### User Story 4 — Fullscreen Visualizer in both modes (Priority: P2)

**Acceptance scenarios**:

1. **Given** either mode, **When** the user presses F11, clicks the toolbar Visualizer button, or chooses View → Fullscreen Visualizer, **Then** the Song Visualizer fills the BeatBax window without changing mode.
2. **Given** the window-filling Visualizer, **When** the user triggers it again, **Then** it enters OS fullscreen; triggering it a third time or pressing Esc exits.
3. **Given** the Visualizer exits, **Then** the workspace is in the same mode and layout as before.

### Edge cases

- Pattern Grid capability unavailable: selecting Visual Mode falls back to Code Mode with the status message "Visual Mode needs Pattern Grid".
- Tracker has no block/section window: All Channels may be unavailable; Visual Mode still shows the tracker in 1 Lane (or an empty tracker) rather than failing the mode switch.
- Zoom In/Out/Reset continue to affect editor prefs in Visual Mode for when Code Mode returns.
- File-reload banner: remains reachable (host stays mounted with Monaco).

## Availability by mode

| Surface | Visual | Code |
|---|---|---|
| Pattern Grid | Yes (always shown in Visual; no toggle) | No |
| Pattern Tracker | Yes | No |
| Monaco editor | Hidden, still mounted | Yes |
| Problems / Output | Hidden (status-bar counts switch to Code) | Yes |
| Right dock: Song Visualizer, Help, Copilot | Hidden | Yes |
| Wrap / Fold toolbar buttons | Hidden | Yes |
| Find / Replace / Command Palette | Switches to Code | Yes |
| Channel mixer | Yes (visibility remembered per mode) | Yes |
| Fullscreen Visualizer | Yes | Yes |
| Toolbar, transport, status bar, Instrument Editor modal | Yes | Yes |

Visual is a single composition column: the mixer is its only mixing surface (the Pattern Grid rows also carry mute / solo), and the Song Visualizer is reached as a Fullscreen Visualizer rather than a dock.

## Requirements

### Functional requirements

- **FR-001**: Desktop MUST expose exclusive **Visual** and **Code** editing modes; only one is active at a time.
- **FR-002**: Both modes MUST operate on the same Monaco text model / open document; Visual edits continue to write through existing Pattern Grid / Tracker / Instrument Editor paths (specs 105, 113, 103).
- **FR-003**: Switching modes MUST NOT recreate or dispose the Monaco editor instance solely for the switch.
- **FR-004**: Visual Mode MUST show Pattern Grid and Pattern Tracker as the primary composition surfaces and hide the Monaco editor pane.
- **FR-005**: Both modes MUST keep Instrument Editor available via the existing toolbar / View toggle / modal.
- **FR-006**: Problems / Output and the right dock (Song Visualizer tab, Help, Copilot) are Code-only. Visual Mode MUST hide them without changing their stored state, and opening any of them from Visual Mode MUST switch to Code Mode first.
- **FR-007**: Mode MUST persist across sessions (`ui.editingMode`: `visual` | `code`; legacy `text` reads as `code`).
- **FR-008**: Default mode for new installs MUST be **Visual**.
- **FR-009**: Mode MUST be switchable from the View menu, a toolbar control, keyboard shortcuts, and Settings → General → Editing mode. The Visual | Code switch is centred in the window title bar (independent of toolbar visibility). Shortcuts: Ctrl/Cmd+Alt+1 (Visual), Ctrl/Cmd+Alt+2 (Code), and F4 (toggle, also from the code editor). The toggle uses a function key so AltGr layouts, where Ctrl+Alt+letter types characters, are unaffected.
- **FR-010**: Web-lite MUST remain unchanged.
- **FR-011**: Pattern Grid and Pattern Tracker MUST be hidden in Code Mode regardless of stored panel preferences. Code Mode MUST NOT overwrite the stored Pattern Grid preference.

> Amendment (2026-12-14, spec 122 desktop UX work): the Pattern Grid and Pattern Tracker are no longer configurable options on Desktop — the View menu / macOS menu items, the status-bar Panels menu entries, the `view.togglePatternGrid` / `view.togglePatternTracker` shortcuts (Ctrl/Cmd+Shift+G / +T), and the tracker's Close control are removed, and both surfaces are always shown in Visual Mode (any stored "hidden" preference is cleared at startup). Web-lite keeps its own Pattern Grid toggle (spec 097/123).
- **FR-012**: Code-only toolbar controls (Wrap, Fold) MUST be hidden in Visual Mode.
- **FR-013**: Cross-mode actions MUST switch modes as described in User Story 3.
- **FR-014**: Because Visual Mode is the default and Fullscreen Visualizer is available in both modes, the Desktop Pattern Grid and Song Visualizer MUST NOT require opt-in feature flags. Their entries are removed from Settings → Features, the "Show pattern grid" toggle is removed from Settings → General, and Desktop stores both flags as enabled on startup (overriding a legacy opt-out). Shared app-core defaults are unchanged so web-lite is unaffected.
- **FR-015**: Channel mixer visibility MUST be remembered separately for Visual and Code Mode (`panel.channel-mixer` holds the active mode's value; `panel.channel-mixer.visual` / `.code` hold the inactive mode's). A mode with no stored value shows the mixer.
- **FR-016**: Fullscreen Visualizer MUST be available in both modes from F11, a toolbar button, and View → Fullscreen Visualizer, per User Story 4. On Windows / Linux the window Toggle Full Screen accelerator moves to Shift+F11.

### Amendments to shipped specs

- Spec 014 / 105 / 113 / 076: on Desktop, Pattern Grid and Pattern Tracker are no longer gated by the Experimental Pattern Grid feature flag. They are shown only in Visual Mode instead of alongside Monaco. Web-lite Pattern Grid behaviour (spec 097) is unchanged.
- Spec 059 (Song Visualizer): on Desktop the Song Visualizer is no longer behind its Beta flag. The dock tab is Code-only; its performance mode is also reachable as Fullscreen Visualizer from both modes.

### Non-goals

- Groovebox / pixel / four-knob / FM-1 shared visual language (later slice of #287).
- Fixed 16-step groovebox grids or new note-vs-step effect attachment rules.
- New `.bax` language syntax or engine changes.
- A separate Visual-only application.
- Removing or deprecating Code Mode.
- Changing Pattern Grid / Tracker edit semantics beyond layout and default All Channels preference in Visual Mode.

## Success criteria

- **SC-001**: Users can choose Visual or Code; the two are never shown as simultaneous primary editors, and Visual-only panels never appear in Code Mode.
- **SC-002**: A round-trip Visual → Code → Visual preserves document text and at least one Monaco undo step from a Visual edit.
- **SC-003**: Playback continues across a mode switch without an intentional Stop.
- **SC-004**: Code Mode keeps the pre-116 Monaco workflows (editing, Find, CodeLens, diagnostics) working.

## Assumptions

- Specs 105 and 113 already provide the Visual composition surfaces; this feature is primarily shell layout and mode state.
- Desktop-full profile with Pattern Grid capability is the target surface.

## Open questions

- None for this slice. Deferred to later #287 work: effect attachment, fixed 16-step grid, FM-1 button map, groovebox chrome.

## References

- Issue: https://github.com/kadraman/beatbax/issues/287
- [105](../../complete/105-tracker-pattern-editor/spec.md), [113](../../complete/113-hybrid-arranger-step-workspace/spec.md), [103](../../complete/103-instrument-editor-workspace/spec.md), [014](../../complete/014-pattern-grid-seek-and-loop/spec.md)

## Amendment (117/118)

- The availability table changes: in Visual Mode the **Song Visualizer, Help and Copilot open as right-side overlays** (118 T045) instead of switching to Code Mode; **Output and Problems still switch to Code**. The fullscreen Visualizer is unchanged (both modes).
- Visual Mode gains the composition pages (Song / Sequence / Pattern / Instrument / Mix), the bank drawer, and the step-editor knob bar (117/118). See [117](../117-visual-composition-workspace/spec.md) and [118](../118-visual-groovebox-controls/spec.md).
