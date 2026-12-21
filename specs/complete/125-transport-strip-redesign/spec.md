---
title: "Transport strip redesign (Desktop): replace LCD/volume-knob rack with the cut-down strip"
id: 125
slug: "transport-strip-redesign"
status: complete
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-21"
issue: "https://github.com/kadraman/beatbax/issues/296"
area: desktop
related:
  - "specs/global/ux/component-guidelines.md (§1.16 app bar + transport strip)"
  - "specs/global/ux/ux-standard.md (§3.1 row 3 transport row)"
  - "specs/global/mockups/src/helpers.js (topbar transport row)"
  - "specs/complete/122-desktop-ux-design-system/"
---

# Feature Specification: Transport strip redesign (Desktop)

> **Status: complete.** Shipped in #314 (2026-12-21). The app-bar shell shipped
> in 122 (P4c) but kept the **full legacy transport** inside the transport row;
> this feature replaced it with the reconciled strip shown in mockup 13.
>
> **Spec 132's tempo path routes here**: the strip's BPM button opens the tempo
> editor (numeric, clamped 20–300, writes the `bpm` directive in one undoable
> edit) that 132's Song Settings directs tempo edits to via
> `DesktopTransportBarHandle.openTempoEditor()`.

## Summary

Redesign the transport row of the app bar (`features/app-bar/`) from the legacy
LCD/rotary-knob rack to a compact, token-styled strip. The persistent controls
are Play/Pause, Stop, Loop, BPM (opens the tempo editor), and Live. (Chip
identity lives in the status bar only — amended 2026-12-20; it was briefly in
the strip per the first mockup draft.)
Rewind, Apply, and a bar:beat position readout are visible at wide widths and
give way to the persistent controls as the row compacts. The strip is identical
in Visual and Code mode and retains the existing `data-fit-level` mechanism.
Master Output moves to the Mix page (spec 130).

## Problem

- `features/transport/DesktopTransportBar.tsx` renders five LCD readouts
  (BPM / TIME / BAR:BT / STEP / LOOP), a beat LED, BPM nudge buttons, and a
  rotary volume knob with a VOL LCD — the old rack design.
- The UX standard and shared mockup topbar define the persistent control set,
  while the former acceptance criteria also required Rewind, Apply, and a
  position readout without specifying their compact priority.
- The dedicated [transport strip mockup](../../global/mockups/13-transport-strip.html)
  now resolves that difference: the six persistent controls stay visible at
  1024 px; the position readout hides first, followed by Rewind and Apply.

## User scenarios

### User Story 1 — Transport matches the standard strip (Priority: P1)

**Independent test**: at 1920 and 1024 px, in both themes and both modes, the
transport row matches [mockup 13](../../global/mockups/13-transport-strip.html)
— no LCD screens, rotary knob, BPM nudge controls, or beat LED.

**Acceptance scenarios**:

1. **Given** the app bar at a wide width, **When** rendered, **Then** it shows
   Rewind, state-reflecting Play/Pause, Stop, Apply, Loop (`aria-pressed`),
   bar:beat position, BPM button, and Live toggle.
2. **Given** the app bar at 1024 px, **When** rendered, **Then** the position
   readout is hidden first, then Rewind and Apply; Play/Pause, Stop, Loop,
   BPM, and Live remain visible.
3. **Given** the window becomes narrower than the 1024 px supported layout,
   **When** `data-fit-level` advances, **Then** Play/Pause, Stop, and BPM are
   the minimum persistent controls.
4. **Given** either mode (Visual/Code), **When** switched, **Then** the strip is
   identical (never collapsed away).

### User Story 2 — All existing transport behaviour preserved (Priority: P1)

**Independent test**: every transport action works with its existing shortcut
and handle API; e2e transport tests pass unchanged.

## Requirements

### Functional requirements

- **FR-001**: The persistent strip MUST render state-reflecting Play/Pause,
  Stop, Loop (`aria-pressed`), a BPM button opening the tempo editor, and
  Live toggle. Play/Pause MUST expose its current action through
  `aria-label`. Chip identity is shown in the status bar only, not duplicated
  in the transport.
- **FR-002**: At wide widths, Rewind, Apply, and a compact bar:beat position
  readout MUST be available. The readout MUST be the first item hidden by
  compaction; Rewind and Apply yield before the persistent control set.
- **FR-008**: Playback time MUST remain in the status bar and MUST NOT be
  duplicated in the transport. Step and loop LCD readouts are removed.
- **FR-003**: The rotary volume knob and VOL LCD MUST be removed from the
  transport. Live Master Output and saved Song Volume live on the Mix page
  (spec 130) as distinct controls; the saved setting does not return to the
  transport.
- **FR-004**: The beat LED MUST be removed from the transport.
- **FR-005**: All transport actions MUST keep working via the existing
  `DesktopTransportBarHandle` API so `desktop-workspace.ts` wiring is unchanged
  in behaviour; shortcuts from `ui-vocabulary.md` shown in tooltips.
- **FR-006**: Strip is identical in Visual and Code mode; View → Transport Bar
  still hides the row (mode switch remains).
- **FR-009** *(amended 2026-12-20)*: The strip MUST include a Record button
  (● Rec) for MIDI step entry. It is enabled only in Code mode and disabled in
  Visual mode — the same pattern as the page switcher tabs (disabled in Code) —
  so the strip stays structurally identical in both modes (FR-006). MIDI step
  entry drives the Monaco cursor inside `pat` bodies, so it has no Visual-mode
  role; the armed state is also shown in the status bar.
- **FR-007**: `data-fit-level` compaction MUST hide the position readout first,
  then Rewind and Apply. At widths below the supported 1024 px layout, it MAY
  hide Loop and Live; Play/Pause, Stop, and BPM MUST survive.

### Non-goals

- New transport actions beyond Record (see FR-009); real-time performance
  recording stays out of scope.
- Web-lite (spec 123).

## Success criteria

- **SC-001**: Dedicated mockup 13 documents the wide and 1024 px compact strip,
  with dark and light captures; `mockups:check` is green.
- **SC-002**: Side-by-side with the mockup passes; no `.bb-transport__lcd` or
  `rotary-knob` elements in the transport row (grep-audit).
- **SC-003**: Existing e2e transport tests pass; token audit shows zero
  hardcoded colours in the new strip.

## References

- `specs/global/ux/component-guidelines.md` §1.16
- `specs/global/ux/ux-standard.md` §3.1 row 3
- `apps/desktop/src/renderer/src/features/transport/DesktopTransportBar.tsx`
- `apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx`
- Mockup: `specs/global/mockups/src/pages/13-transport-strip.mjs`
