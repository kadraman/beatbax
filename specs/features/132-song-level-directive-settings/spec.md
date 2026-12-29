---
title: "Song-level directive settings (Desktop): configure existing .bax settings"
id: 132
slug: "song-level-directive-settings"
status: draft
authors:
  - "kadraman"
created: "2026-12-15"
updated: "2026-12-28"
issue: "https://github.com/kadraman/beatbax/issues/313"
area: desktop
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/features/124-song-metadata-editor/spec.md"
  - "specs/complete/125-transport-strip-redesign/spec.md"
  - "specs/features/130-mix-page-mockup-conformance/spec.md"
  - "docs/grammar/metadata-directives.md"
---

# Feature Specification: Song-level directive settings (Desktop)

> **Status: draft.** The accompanying mockups and this spec define the Desktop
> UX. No `.bax` syntax, engine semantics, or live application code changes are
> part of this design pass.
>
> **Ordering: spec 125 (transport-strip-redesign) shipped first (#314).** Its
> BPM button opens the tempo editor popover this spec's tempo path routes to
> (`openTempoEditor()`); the legacy ±1 runtime nudge buttons are gone.
>
> **Pending decisions** (2026-12-20, revisit before implementation):
> 1. **Editor placement (with spec 124)** — *resolved 2026-12-28 per maintainer
>    review*: both Song Metadata (124) and Song Settings (132) use in-place
>    forms on the Song page with side-by-side wrapping field cells, label above
>    control, mirroring the read-view summaries (no dialog, no
>    one-setting-per-line stack).
> 2. **Tempo (FR-002)** — resolved by shipped spec 125: the Transport BPM
>    button opens the tempo popover (numeric, clamped 20–300, writes the saved
>    `bpm` directive in one undoable edit). Song Settings displays the saved
>    BPM and routes Edit tempo there via `openTempoEditor()`; no duplicate
>    `bpm` field.
> 3. **Song Volume on Mix (US3 / FR-006 / FR-007)**: the benefit is unclear and
>    the Mix page is redesigned by spec 130. Pending revisit: keep on Mix,
>    move into Song Settings, or fold into 130.

## Summary

Summarize existing top-level `.bax` playback and musical settings directly below
Song Metadata on the Visual Song page. Show the controls only when the user
chooses **Edit settings**. Reuse the Transport BPM editor, keep chip identity
guarded on existing songs, and place the persisted Song Volume control on Mix
separately from live Master Output.

## Problem

- The Song page presents arrangement and metadata, but does not explain or
  expose existing song-level directives such as `stepsPerBar` and `scale`.
- Song volume and live monitoring output can be mistaken for the same setting.
- Chip/region settings need to be discoverable without allowing an unsafe chip
  switch to silently invalidate instruments or channel assignments.

## User stories

### User Story 1 — Configure musical settings at Song level (Priority: P1)

**Independent test**: Open **Edit settings** in Visual Mode and change
`stepsPerBar` and `scale`. Cancel leaves the summary and source unchanged;
saving updates both values and the diagnostics, and one undo reverts that save.

**Acceptance scenarios**:

1. **Given** a song, **When** the Song page opens, **Then** Song Settings shows
   the current `bpm`, `stepsPerBar`, and optional `scale` values in a compact
   summary below Song Metadata, with no fields open by default.
2. **Given** a tempo value, **When** the user wants to edit it, **Then** the
   existing Transport BPM control is the single editing path; Song Settings
   does not introduce a second tempo editor.
3. **Given** the `stepsPerBar` field, **When** the user changes it and saves,
   **Then** the existing directive is updated in one undoable edit and the UI
   explains that it affects bar grouping/numbering, not step duration.
4. **Given** the scale controls, **When** the user saves changes to the root,
   supported mode, or enforcement, **Then** the existing `scale` directive is updated,
   and parser diagnostics follow the existing `warn`, `error`, or `off`
   behavior. `chromatic` remains an existing supported mode.
5. **Given** a song without a `scale` directive, **When** the user picks a root
   from the scale select (which offers a **not set** placeholder) and saves,
   **Then** a new `scale` line is written in the same undoable edit and the
   summary shows the declared scale. *(Added 2026-12-28 per maintainer review;
   placeholder-select opt-in replaces the earlier Add scale checkbox, same day.)*

### User Story 2 — Understand chip and region constraints (Priority: P1)

**Independent test**: Open songs for Game Boy, NES, and SMS. The chip is
identified; only NES/SMS summarize a region and offer NTSC and PAL when editing.

**Acceptance scenarios**:

1. **Given** an existing song, **When** Song Settings renders, **Then** the
   summary identifies the chip and the editor explains that chip identity is
   read-only because changing it may invalidate instruments and channel assignments.
2. **Given** a Game Boy song, **When** Song Settings renders, **Then** no
   region selector is shown.
3. **Given** an NES or SMS song, **When** the user opens **Edit settings**,
   **Then** a region selector offers only NTSC and PAL and edits the existing
   `chip` directive without changing the chip identity.

### User Story 3 — Keep saved song gain distinct from monitoring (Priority: P1) — *pending revisit, see pending decision 3*

**Independent test**: On Mix, change Song Volume and Master Output independently.
The former updates the saved `volume` directive; the latter affects live
monitoring only. WAV options continue to control whether Master Output is used
for an offline render.

**Acceptance scenarios**:

1. **Given** the Mix page, **When** it opens, **Then** Song Volume is labelled
   as the saved `.bax` `volume` setting and Master Output is labelled as live
   monitoring gain.
2. **Given** either control, **When** the user changes it, **Then** changing
   Song Volume writes the existing `volume` directive in one undoable edit,
   while changing Master Output does not write to the song source.
3. **Given** WAV mixdown, **When** the user chooses whether to use Master
   Output, **Then** that remains an export-only option and does not change
   Song Volume or the monitoring value.

## Requirements

### Functional requirements

- **FR-001**: The Visual Song page MUST show a compact Song Settings summary
  directly below Song Metadata. **Edit settings** MUST reveal the controls
  in place. Save updates the summary; Cancel discards the draft. Both return
  to the summary and restore focus to **Edit settings**. *(Decision 1 resolved
  2026-12-28: in-place forms with side-by-side wrapping field cells, shared
  with the 124 metadata form.)*
- **FR-002**: Song Settings MUST display the saved BPM and direct tempo edits
  to the existing Transport BPM editor; it MUST NOT duplicate tempo editing.
  *(Decision 2, resolved by shipped spec 125: routes to the transport-strip
  tempo popover via `openTempoEditor()`; no duplicate `bpm` field.)*
- **FR-003**: Song Settings MUST edit `stepsPerBar` through its existing source
  directive in one undoable change and explain that it controls bar grouping
  and numbering, not note duration. The UI MUST use existing parser
  validation and MUST NOT invent a new range or timing interpretation.
- **FR-004**: Song Settings MUST edit the existing `scale` root, supported mode,
  and `warn` / `error` / `off` enforcement values, and MUST offer to declare a
  `scale` directive when the song has none (the root select carries a **not set**
  placeholder; picking a root reveals the mode/enforcement selects, written in
  the same undoable save). It MUST preserve existing parser diagnostics and
  scale-lock semantics. *(Amended 2026-12-28 per maintainer review: visual-mode
  scale creation — previously edit-only; placeholder-select opt-in replaces the
  first Add scale checkbox iteration.)*
- **FR-005**: For existing songs, chip identity MUST be displayed read-only.
  The UI MUST explain that chip changes may invalidate instruments and channel
  assignments. Region MUST be configurable only for NES and SMS, with NTSC and
  PAL choices; chips without region support MUST NOT show a region selector.
- **FR-006**: The Mix page MUST expose the saved Song Volume setting backed by
  the existing top-level `volume` directive. It MUST be visually distinct from
  Master Output, which is live monitoring gain and MUST NOT write to `.bax`.
  *(Pending decision 3: placement and value of Song Volume on Mix are under
  revisit with spec 130.)*
- **FR-007**: WAV mixdown's use-Master-Output option MUST remain independent of
  Song Volume and live monitoring state. *(Pending decision 3.)*
- **FR-008**: The Song Settings panel MUST NOT expose deprecated `time` or
  ignored `ticksPerStep`, imports, playback commands, or export directives.
- **FR-009**: Saving Song Settings MUST apply only the changed directives in
  one undoable edit, followed by the normal parse/diagnostic update. Cancel
  MUST NOT write to source. A committed Song Volume change also applies as
  one undoable edit.
- **FR-010**: This feature MUST NOT add `.bax` syntax or change AST, ISM,
  scheduler, expansion, or export semantics.

## Non-goals

- Editing chip identity on an existing song.
- Replacing or duplicating the Transport BPM editor.
- Reworking import, playback, or export workflows.
- Changes to web-lite, the CLI, parser, resolver, or audio engine.
- Per-channel scale locks in the Song Settings panel; those remain channel
  settings.

## Success criteria

- **SC-001**: A user can find and distinguish Song Metadata, Song Settings,
  Song Volume, and live Master Output without opening Code Mode.
- **SC-002**: Saving changes updates the summary and existing directives in
  one undoable edit; Cancel leaves both untouched. Song Volume round-trips
  through `volume`; Master Output remains source-independent.
- **SC-003**: NES/SMS region availability and chip-read-only behavior are
  explicit in the mockup and tests.
- **SC-004**: Dark and light mockup captures show the compact summary and
  the expanded editor; `npm run mockups:check` passes.

## References

- [`metadata-directives.md`](../../../docs/grammar/metadata-directives.md)
- [Scale-awareness spec](../../complete/007-scale-awareness/spec.md)
- [Song metadata editor](../124-song-metadata-editor/spec.md)
- [Mix page spec](../130-mix-page-mockup-conformance/spec.md)
- Mockups: [02 Song page](../../global/mockups/02-song-page.html), [12 Mix page](../../global/mockups/12-mixer-page.html)
