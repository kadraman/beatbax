---
title: "Desktop MIDI import wizard"
id: 114
slug: "desktop-midi-import-wizard"
status: "in-progress"
authors:
  - "kadraman"
created: "2026-12-04"
updated: "2026-12-05"
issue: "_none_"
area: "desktop"
related:
  - "specs/complete/096-desktop-midi-import/spec.md"
  - "specs/complete/104-midi-import-section-form/spec.md"
  - "specs/complete/006-midi-importer/spec.md"
  - "specs/complete/066-new-song-wizard/spec.md"
---

# Feature Specification: Desktop MIDI import wizard

## Summary

Replace the single-page Desktop **Import MIDI** dialog ([096](../../complete/096-desktop-midi-import/spec.md)) with a **five-step wizard** that explains Arrangement as selectable cards, hides noisy `default` / `user` source labels, ends on Confirm then a post-import **Results** step, and keeps conversion semantics unchanged (same engine APIs as CLI / 096).

## Problem

- The one-screen dialog stacks every option with a source caption under each control. Labelling **default** on engine fallbacks (and **you changed this** on every edit) reads as status spam and obscures the useful cases (**from config**, **last used**).
- Arrangement (`seqs` / `form` / `beginner`) is a dropdown of opaque tokens; composers do not learn that it only changes `.bax` syntax, not the packed patterns.
- Chip, config, timing, and song-shape decisions compete for attention on one page.
- Closing immediately after Confirm leaves no in-dialog summary of what conversion produced.

## User scenarios

### User Story 1 — Step through import with a clear Arrangement choice (Priority: P1)

**Why this priority**: Makes Import MIDI usable without reading CLI docs.

**Independent test**: File → Import → MIDI on a MIDI with no config; pick Game Boy on step 1; choose **Sections + form** on step 2; set timing on step 3; Import on step 4; review Results on step 5 and Done; editor shows unsaved `.bax` whose text matches `beatbax import midi … --chip gameboy --arrangement form`.

**Acceptance scenarios**:

1. **Given** Import MIDI opens, **When** the wizard shows, **Then** it starts on step **1. File & chip** with the MIDI file name, config banner (companion / none / browsed), Chip with a tracker-style **Required** badge when empty, Browse/Clear, and expandable Tracks inspect (intro help; inspect still lazy on first expand).
2. **Given** no chip is selected, **When** the user tries Next, **Then** they remain on step 1 and Import is not available.
3. **Given** a chip is selected, **When** the user advances to step **2. Song shape**, **Then** Arrangement is three selectable cards — Sequences (`seqs`), Sections + form (`form`), Beginner Mode (`beginner`) — each with a one-line promise and a short example hint; Section bars is a select of common values (4 / 8 default / 16 / Whole song) and Title is on this step.
4. **Given** step **3. Timing**, **When** shown, **Then** Quantize mode (human labels), Grid, Fail on errors, and Add arrangement notes appear with short help; primary action is Next (not convert).
5. **Given** step **4. Confirm**, **When** shown, **Then** a review lists MIDI, config, chip, arrangement, section bars, title, quantize, grid, and the two toggles; primary action is **Import**.
6. **Given** conversion succeeds, **When** Import finishes, **Then** behavior matches 096 for the document and Output, the wizard advances to step **5. Results** (summary, diagnostics, short recommendations including that Arrangement only changes the end-of-file section/channel block), and **Done** closes the wizard; on failure the wizard stays on step 4 with the error (no Results).
7. **Given** the user clicks Next on steps 1–3, **When** the footer primary control is replaced, **Then** that click MUST NOT start conversion (Import is `type="button"` and only runs on step 4).
8. **Given** step **5. Results**, **When** shown, **Then** Back is hidden or disabled (document already replaced) and the primary footer action is **Done**.

### User Story 2 — Quiet value-source badges (Priority: P1)

**Why this priority**: Removes the “default” / “you changed this” clutter that made the previous dialog unreadable.

**Independent test**: Open a MIDI with companion config that sets quantize and title; confirm those fields show **from config**, fields using engine fallbacks or user edits show **no** source caption, and a single config banner names the file.

**Acceptance scenarios**:

1. **Given** a field’s source is `default` or `user`, **When** rendered, **Then** no source caption is shown for that field.
2. **Given** a field’s source is `config` or `remembered`, **When** rendered, **Then** a quiet badge shows **from config** or **last used** respectively.
3. **Given** a companion or browsed config is selected, **When** any step is shown, **Then** one banner identifies that config (and “found next to the MIDI file” when applicable) instead of repeating default under every control.
4. **Given** field precedence and which values are passed to `resolveConvertOptions`, **When** Import runs, **Then** behavior remains 096 FR-022 (only presentation of sources changes).

### Edge cases

- Clearing the config mid-wizard recomputes fields; remembered/session values still apply where 096 says they do.
- Beginner Mode card warns that a partial lane set fails conversion; user may still select it.
- Back from step 3 or 2 preserves edits; Cancel before Results discards without changing the document; after a successful import, Done (or Cancel/Close) only dismisses the Results step.
- Chip placeholder option stays `disabled` + `hidden` so it is not a choosable list row.
- Dialog Section bars offers the common set; engine/config may still use any integer ≥ 0.

## Requirements

### Functional requirements

- **FR-001**: Import MIDI MUST present five ordered steps: File & chip → Song shape → Timing → Confirm → Results, with Cancel / Back / Next before Results; **Import** on step 4; Done on Results.
- **FR-002**: Leaving step 1 MUST require a selected chip (same as 096 Import enablement). Chip MUST show a tracker-style **Required** badge when empty (not a redundant “Select a chip to continue” footer line).
- **FR-003**: Arrangement MUST be chosen via cards for `seqs` | `form` | `beginner` with human titles and explanatory copy; values passed to conversion are unchanged.
- **FR-004**: Source captions MUST NOT appear for `default` or `user`. Captions for `config` / `remembered` MUST use the labels in US2. Precedence and `buildMidiConvertArgs` behavior MUST remain as 096 FR-022.
- **FR-005**: Conversion, companion detection, Browse/Clear, Tracks inspect, session memory, and Output reporting MUST remain as 096 (engine/CLI unchanged). Successful conversion MUST load the document before Results; Output reporting may run while Results is open. Generated source MUST include `arrangement=<mode>` on the chip/quantize header comment line.
- **FR-006**: Conversion MUST run only from step 4 via an explicit **Import** control that is not a form `submit` button activated by replacing Next under the same pointer click.
- **FR-007**: Desktop MUST expose the flow as **File → Import → MIDI** (no ellipsis; native menu and renderer menu bar), nesting under Import so later formats can share the submenu. The action id remains `file:import-midi`. This amends 096 FR-001’s flat **File → Import MIDI…** label.
- **FR-008**: After a successful Import, the wizard MUST show step **5. Results** with conversion summary counts, diagnostics, and short recommendations (including that Arrangement changes the end-of-file section/channel block while patterns stay shared); primary action **Done** closes the wizard. Convert failure MUST remain on Confirm with an error (no Results).

### Non-goals

- Copilot-authored `.import.json` (deferred feature 115).
- Engine or CLI conversion changes.
- Multi-step New Song Wizard redesign.
- Removing Fail on errors (still maps to CLI `--strict`).

## Success criteria

- **SC-001**: Existing 096 e2e scenarios still pass after adapting selectors to the stepped flow (Confirm → Results → Done).
- **SC-002**: Arrangement card copy makes clear that all modes share the same patterns/bar slices and differ only in `.bax` syntax.
- **SC-003**: A companion-config import shows at most one config banner plus badges only on config / remembered sources.
