---
title: "Instrument page mockup conformance (Desktop): mockup 11 layout over the real editor capabilities"
id: 128
slug: "instrument-page-mockup-conformance"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-31"
issue: "https://github.com/kadraman/beatbax/issues/299"
area: desktop
related:
  - "specs/complete/103-instrument-editor-workspace/"
  - "specs/complete/082-gameboy-uge-instrument-subpatterns/"
  - "specs/complete/098-instrument-editor-preview-pitch/"
  - "specs/complete/099-instrument-editor-live-edit/"
  - "specs/features/131-bank-drawer-instruments-effects/spec.md"
  - "specs/global/mockups/11-instrument-page.html"
---

# Feature Specification: Instrument page mockup conformance (Desktop)

> **Status: draft.** Opened 2026-12-14. Mockup 11 was redesigned 2026-12-14 to
> demonstrate the shared layout with Game Boy pulse1/pulse2/wave/noise and
> NES DMC examples. The page must preserve the capabilities of the existing
> editor even where a specific chip or control is not illustrated.

## Summary

Turn the Visual Instrument page from a re-hosted dialog (`presentation:
'page'`) into a real page component per mockup 11: instrument list (channel
colour, type, usage) on the left; instrument identity above the schema-driven
settings and a docked audition strip below; named Sound/Sweep parameters, hardware
previews, native Game Boy subpatterns, and editable macro or sample values. Keep the draft state and
Apply/Revert visible while settings scroll. Presets stay in the New flow (103).

## Problem

- The Instrument page places the legacy modal editor in the page host; it does
  not match mockup 11 and wastes the page layout.

## User scenarios

### User Story 1 — Page matches mockup 11 (Priority: P1)

**Independent test**: Side-by-side with mockup 11 in both themes passes at 1024,
1280 and 1920 px. Select a pulse, Wave, imported instrument and NES DMC example
to verify that the appropriate controls and availability are shown.

### User Story 2 — All editor capabilities work from the page (Priority: P1)

**Independent test**: type switch changes fields; envelope/sweep widgets edit;
macros edit; Game Boy subpatterns can be created, attached, edited, and
detached; presets create candidates; audition uses the selected instrument
or draft; Live edit + Apply/Revert behave as
in the modal.

**Acceptance scenarios**:

1. **Given** the page, **When** the user switches type pulse1 → wave,
   **Then** hardware fields swap to wave volume + waveform and only applicable
   macros remain.
2. **Given** the Sound controls, **When** the user edits a value with the slider,
   a keyboard adjustment or direct entry, **Then** it edits the selected
   instrument through the existing Live edit/draft path.
3. **Given** a local Game Boy instrument, **When** the user opens Subpattern,
   **Then** they can Create or Attach a definition, edit its rows, or Detach it
   without deleting the definition. An attached subpattern locks software
   macros; Apply/Revert and Live edit cover the attachment and rows.

## Requirements

### Functional requirements

- **FR-001**: The Instrument page MUST render the mockup 11 structure: list,
  identity fields, type-specific audition, and labelled hardware and macro
  sections. The draft strip MUST distinguish instrument Live edit from
  transport Live and show Apply/Revert availability.
- **FR-002**: Field widgets MUST come from the chip's instrument-editor schema
  (`packages/engine/src/chips/*/instrument-editor.ts`) — duty enum, envelope
  widget, sweep widget, wave volume, noise width, uge_note, GM, note, subpat;
  NES DMC sample browser/rate/loop/level.
- **FR-003**: Software macros (vol_env / duty_env / arp_env / pitch_env and
  chip-specific) and drawable waveforms MUST have an editable value path
  without dragging. Each applicable macro shows a step preview without opening
  its editor. Signed offsets use a visible zero baseline. Step values and loop
  status remain available as text, and the preview follows draft edits. The
  Game Boy Wave editor must also let users set a sample with a click or draw
  across samples by dragging. Drawing and exact entries edit the same
  32-sample draft, with integer levels 0–15.
- **FR-004**: Instrument Sound/Sweep MUST use the same Desktop control
  vocabulary as the Pattern parameter bar (mockup 06), with the instrument
  target visible. Show the applicable named controls without FM-1 encoder
  labels or unused slots. Use labelled sliders with exact values for ranges,
  number fields for small integers, and named choices for enums. Preserve the
  existing instrument draft model; Sound/Sweep stay on the Instrument page.
- **FR-005**: The docked audition strip MUST preserve the existing
  Instrument Editor preview modes and paths (098/103): a piano with displayed
  computer-key bindings and octave controls for melodic voices; Trigger for
  samples and other one-shots; and Trigger plus an audition-only UGE strip for
  Game Boy Noise. MIDI enablement, device selection and feedback remain visible
  for all modes. Computer keys must not intercept typing in editor fields.
  Audition uses the current instrument or draft, with the existing Live edit
  and Apply/Revert paths (099); one undo per apply.
- **FR-006**: Code mode keeps the modal presentation unchanged.
- **FR-007**: Instrument list items show channel colour (when bound to a
  channel), type tag, and "used ×N" computed from the AST.
- **FR-008**: The Visual Instrument page MUST preserve the Game Boy Subpattern
  workflow from [103](../../complete/103-instrument-editor-workspace/spec.md#user-story-4--game-boy-subpat-row-editor-priority-p1).
  At the top of instrument settings, show the attached name or the unattached
  state and reveal row editing on demand. Preserve Create, Attach, Detach,
  add/remove row, source reveal, and the shared-definition notice. Rows MUST
  support Empty, Offset, Vol, Timbre, Fx, Jump, and Halt. Only local Game Boy
  instruments have write controls; an attached subpattern takes precedence
  over software macros and locks those controls. Game Boy Noise retains its
  editable UGE base note separately from audition-only notes.

### Remaining mockup coverage gaps

- **Properties and hardware:** Default note is not shown. Envelope has a
  static example preview, and sweep has controls but no preview.
- **Program editing:** Waveform drawing and exact sample values are shown,
  but not hex paste or shape presets. Software macros show value and loop
  toggles, not add/remove, graph painting, or loop-point editing.
- **Instrument management:** New describes the flow but does not show
  selecting and auditioning a candidate. Imported instruments show the
  read-only state but not the **Copy into song** action.
- **NES:** Only DMC is illustrated. The DMC example omits the bundled, Local,
  HTTPS, and GitHub source selector and should show **Browse…** only for
  Local, per [103](../../complete/103-instrument-editor-workspace/spec.md).

### Non-goals

- New instrument parameters (schema unchanged).
- Effects editing (129).
- Bank drawer instruments (131).

## Success criteria

- **SC-001**: Side-by-side vs mockup 11 passes both themes at 1024×700, 1280
  and 1920 px as a **vocabulary/styling conformance** check (tokens, control
  vocabulary, section anatomy). The section-tab nav vs mockup 11's single
  scrolling form is an accepted structural deviation (decision log,
  2026-12-31 item 6; mockup 11's caption records it). At minimum size the
  settings scroll independently of the draft strip.
- **SC-002**: All existing instrument-editor tests pass; page-mode e2e covers
  type switch, waveform drawing and exact entry, audition from the screen,
  computer keys and MIDI, subpattern attach/edit/detach and macro locking,
  apply/revert, and read-only instruments.
- **SC-003**: `mockups:check` green (mockup 11 already regenerated).

## Assumptions

- The existing `DesktopInstrumentEditor.tsx` state/logic is reusable; the page
  is a new render target, not a fork.

## Decision log

- **2026-12-31 (maintainer, via planning review)** — open questions and T900
  plan decisions resolved:
  1. **OQ1 waveform editor**: inline in the page body (mockup 11 vocabulary),
     not a separate tab.
  2. **OQ2 "Save to bank"**: out of scope here; owned by 131.
  3. **Architecture**: extend the page-mode branch of
     `DesktopInstrumentEditor.tsx` in place; no new page component and no
     sub-component extraction (modal path untouched per FR-006).
  4. **Usage counts (FR-007)**: one shared app-core projection
     `instrumentUsageCounts(ast, source)` consumed by 128 and 131 — build
     once (coordinate 128 T000 with 131 T000).
  5. **Wave exact entry (FR-003)**: per-sample number inputs (integer 0–15)
     added, bound to the same 32-sample draft as canvas painting.
  6. **Section structure**: page mode KEEPS the existing section-tab nav
     (maintainer override of the plan's scrolling-form proposal).
     Consequence: SC-001's side-by-side vs mockup 11 would differ
     structurally (mockup 11 shows a single scrolling form). Resolved
     2026-12-31: SC-001 amended to scope the side-by-side as
     vocabulary/styling conformance (tab nav = accepted structural
     deviation), and mockup 11's caption records the deviation.

## References

- Mockup: `specs/global/mockups/11-instrument-page.html` (+ png both themes)
- `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`
- `packages/engine/src/chips/gameboy/instrument-editor.ts`, `nes/instrument-editor.ts`
- `specs/complete/103-instrument-editor-workspace/spec.md`
