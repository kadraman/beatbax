---
title: "Instrument page mockup conformance (Desktop): mockup 11 layout over the real editor capabilities"
id: 128
slug: "instrument-page-mockup-conformance"
status: in-progress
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
  settings scroll independently of the draft strip. *(2027-01-01, T054:
  mockup 11's source now depicts the section-tab nav and the rest of the
  shipped page, resolving this deviation in the mockup — SC-001 returns to
  full side-by-side scope once the maintainer reviews the regenerated
  captures, T043.)*
- **SC-002**: All existing instrument-editor tests pass; page-mode e2e covers
  type switch, waveform drawing and exact entry, audition from the screen,
  computer keys and MIDI, subpattern attach/edit/detach and macro locking,
  apply/revert, and read-only instruments.
- **SC-003**: `mockups:check` green (mockup 11 already regenerated).

## Assumptions

- The existing `DesktopInstrumentEditor.tsx` state/logic is reusable; the page
  is a new render target, not a fork.

## Decision log

- **2027-01-01 (maintainer, Visual Mode redesign review)** — the first
  page-mode implementation (in-editor picker panel + chrome toolbar +
  identity row) was rejected on manual review of the running app:
  1. **No in-editor instrument list**: the left picker panel is removed
     from Visual Mode. Instrument selection, editing, renaming, copy and
     delete move to the **Banks drawer** instrument bank — spec 131's
     instrument scope is pulled forward (see 131 decision log
     2027-01-01). FR-007's list rendering moves to the drawer; the
     `instrumentUsageCounts` projection (T000) is reused there.
  2. **No chrome toolbar in Visual Mode**: the management icon row
     (New/Duplicate/Rename/Show in editor/Delete) and the identity row
     (Instrument select + Name + Type) are hidden in page mode. Code mode
     keeps them unchanged (FR-006).
  3. **Name/Type move to Properties**: in Visual Mode the Properties
     section gains an identity group — Type as a regular editable select
     (same `patch({type})` draft path), Name read-only with renaming via
     the Banks drawer item action.
  4. Unchanged: page head (name + chip · type · used ×N), section-tab
     nav (decision 2026-12-31 item 6), sections, docked audition strip,
     commit footer (Live edit / draft state / Revert / Apply).
  5. **Usage projection amendment**: `instrumentUsageCounts` (T000) also
     counts bare hit tokens whose value names a known instrument (Game Boy
     drum convention) — otherwise the drawer tags referenced instruments
     "Unused" while the delete gate still sees them. Recorded here because
     T000's original text named only channel refs + INS markers.

- **2027-01-01 (maintainer, Visual Mode review round 2)** — second manual
  review of the running app:
  1. **No titles in Visual Mode**: both the modal header ("Instrument
     Editor" + shortcut hint + close) and the page head (name + chip ·
     type · used ×N) are dropped from page mode. The modal header was
     leaking into page mode through a missing `pageMode` gate (bug); the
     page head is removed by decision. The Properties identity group
     carries Name/Type; usage counts remain visible in the Banks drawer.
     Code mode keeps the modal header unchanged (FR-006).
  2. **Identity group layout fix**: the modal's fixed label-column rule
     (`.bb-inst-editor .bb-settings-label { flex: 0 0 7.5rem }`) stretched
     the page identity group's column fields (flex-basis becomes height in
     a column flex), separating labels from their inputs. Page-mode
     overrides constrain the fields (max 320px) and neutralise the label
     rule.
  3. **Bank-selection revert bug (root cause found and fixed)**: clicking a
     Banks drawer instrument row flashed the picked instrument, then reverted
     to the original. Root cause was NOT in the drawer→editor chain (which
     passes integration tests): spec 118's knob-bar session-follow effect
     (`DesktopKnobBar`) emitted `instrument-editor:select` whenever the
     shared session's instrument differed from the selected step's
     instrument — including when the session changed from the drawer. The
     knob bar stays mounted inside the tracker panel while it is hidden on
     the Instrument page, so every drawer pick was immediately pulled back
     to the step's instrument. Fix: the effect now emits only on
     step-selection transitions (`selectedStep` change), so only a new step
     selection may pull the shared session. Regression tests mount editor +
     drawer + tracker panel on one bus and fail on the pre-fix code.

- **2027-01-01 (maintainer, Visual Mode review round 3)** —
  1. **Wave editor drops the number grid**: the per-sample number inputs
     (T023, resolved decision 5) are removed — the bars already represent
     the values. Exact entry remains via canvas painting, presets and the
     hex field (T023 marked superseded in tasks.md).
  2. **Bank drawer group counts render as tags**: the "Instruments · N" /
     "Patterns · N" context lines become a label plus a tag-styled count
     (`.bb-bank-drawer__count-tag`), matching the item tag vocabulary.
  3. **One usage slot per drawer row**: unused entries showed both an
     "Unused" tag and a "×0" meta; rows now carry a single right-aligned
     meta slot — amber "Unused" text when the count is zero, "×N" (patterns
     keep "N st · ×N") otherwise — leaving more width for the instrument
     name. Item tags also gained `white-space: nowrap` so type labels like
     "Pulse 1" no longer wrap to two lines.

- **2027-01-01 (T021/T040/T041 implementation pass)** —
  1. **T021 FR-004 vocabulary landed in page mode** (FR-006 keeps the
     modal unchanged): target caption "Writes to instrument `<name>` ·
     Used ×N" above the page parameters (T000 projection re-introduced);
     standard schema fields render as label-above-control parameter blocks
     in a flex-wrap row; enums become named-choice selects (radio rows stay
     modal-only); integer ranges with span ≥ 15 get a slider paired with an
     exact number field (mockup 06 distinguishes volume 0–15 slider from
     0–7 number fields — the ≥15 threshold is the recorded rule); small
     integers keep number fields. EnvelopeEditor/SweepEditor composite
     internals keep their labelled CtrlPair controls pending maintainer
     visual review.
  2. **T040 complete**: page-mode jsdom cases for macro value edits (Len
     field) and subpat attach → software-macro lock → detach added; suite
     at 13 tests.
  3. **T041 spec written but unrun**: `tests/e2e/instrument-page.spec.ts`
     covers type switch, wave hex entry + canvas click, Apply/Revert,
     pointer + computer-key audition, subpat lock cycle. Electron launches
     are blocked from the agent shell — maintainer run required.
  4. **T053 assessed, deferred to a dedicated pass**: extend
     `ArrangeDragPayload` with `item: 'inst'`, draggable drawer instrument
     rows, step-cell drop targets in DesktopTrackerPanel reusing the
     INST-lane write path; drop feedback and copy/move semantics are open
     UX decisions.

- **2027-01-01 (maintainer, T021 review)** — the mockup-06 target caption
  ("Writes to instrument `<name>` · Used ×N") was rejected ("I didn't ask
  for that") and removed; the parameter vocabulary itself (label-above-
  control blocks, enum selects, range sliders) was KEPT per maintainer
  decision after a flex-direction oversight (column wrap instead of row)
  that broke field spacing was fixed. Visual review of the fixed layout
  pending. Note: the rejected caption also exposed a projection
  discrepancy — `instrumentUsageCounts` reported "Unused" for an
  instrument the drawer's bank-model projection counts as ×1; the caption
  is gone so the UI is unaffected, but the two projections should be
  reconciled if the caption ever returns.

- **2027-01-01 (maintainer decision, e2e finding — type-switch seeding)** —
  the first e2e runs exposed that with Live edit ON (the default), switching
  an instrument's type to wave left the draft invalid:
  `validateGBInstrument` requires a `wave` parameter and the type switch
  patched only `{type}`, so the live commit blocked and the commit footer
  showed "Saving live" indefinitely. Maintainer decision: **seed the new
  type's blankContent fields the draft lacks on type switch** (existing
  draft values always win) — switching to wave seeds the default 32-sample
  table, keeping the draft valid. Implemented as `changeType` in
  `DesktopInstrumentEditor.tsx` (reusing the create flow's
  `parseInstrumentBody(blankContent)` pattern), used by both Type selects
  (page identity group + modal identity row; presentation unchanged per
  FR-006). Covered by three jsdom cases: seed lands, existing values win,
  and the live-commit regression (source written, footer clears).

- **2027-01-01 (maintainer-approved mockup regeneration, T054)** — with the
  maintainer's approval, mockup 11's source was rewritten to depict the
  shipped Visual Mode page: section-tab nav with one visible panel (the
  2026-12-31 structural-deviation amendment is resolved in the source), no
  instrument list panel (selection lives in the Banks drawer; the nav-rail
  example links are mockup scaffolding), no page titles, the Properties
  identity group, the mockup-06 parameter vocabulary, wave editing via
  painting + presets + hex field (no per-sample number grid), and no
  "Writes to instrument" target caption (rejected in the T021 review). A
  `hardware` variant was added; the wave variant opens the Waveform panel.
  Mockup 01's drawer rows gained the round-3 single usage slot (amber
  "Unused") and the count tag. Generated HTML, index and PNG captures
  regenerated (`mockups:check` green; a jsdom smoke test of every variant
  passed). PNGs for untouched pages were restored — captures are
  environment-sensitive (font rasterisation) and only 01/11 changed.
  PENDING maintainer visual review of the captures; until approved SC-001
  keeps its amended scope (T043).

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
