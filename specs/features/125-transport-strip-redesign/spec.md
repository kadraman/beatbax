---
title: "Transport strip redesign (Desktop): replace LCD/volume-knob rack with the cut-down strip"
id: 125
slug: "transport-strip-redesign"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-14"
issue: "https://github.com/kadraman/beatbax/issues/296"
area: desktop
related:
  - "specs/global/ux/component-guidelines.md (§1.16 app bar + transport strip)"
  - "specs/global/ux/ux-standard.md (§3.1 row 3 transport row)"
  - "specs/global/mockups/src/helpers.js (topbar transport row)"
  - "specs/complete/122-desktop-ux-design-system/"
---

# Feature Specification: Transport strip redesign (Desktop)

> **Status: draft.** Opened 2026-12-14. The app-bar shell shipped in 122 (P4c)
> but kept the **full legacy transport** inside the transport row; this feature
> replaces it with the cut-down strip the standard and mockups define.

## Summary

Redesign the transport row of the app bar (`features/app-bar/`) from the legacy
LCD/rotary-knob rack to the component-guidelines §1.16 strip: stop / play /
loop IconButtons, BPM button (opens tempo editor), chip label, Live toggle —
persistent in Visual and Code mode, token-styled, keeping the `data-fit-level`
compaction. Master Output moves to the Mix page (spec 130).

## Problem

- `features/transport/DesktopTransportBar.tsx` renders five LCD readouts
  (BPM / TIME / BAR:BT / STEP / LOOP), a beat LED, BPM nudge buttons, and a
  rotary volume knob with a VOL LCD — the old rack design.
- The UX standard §1.16 and the mockup topbar define a much smaller strip;
  the current implementation contradicts both.

## User scenarios

### User Story 1 — Transport matches the standard strip (Priority: P1)

**Independent test**: at 1920 and 1024 px, in both themes and both modes, the
transport row shows exactly the strip controls from the mockup topbar — no
LCD screens, no rotary knob, no beat LED.

**Acceptance scenarios**:

1. **Given** the app bar, **When** rendered, **Then** the transport area shows:
   rewind, play/pause (state-reflecting), stop, apply, loop (aria-pressed),
   live toggle, BPM (button), chip label, and a compact position readout.
2. **Given** narrow windows, **When** width drops, **Then** the
   `data-fit-level` compaction hides readouts first; play/stop + BPM survive.
3. **Given** either mode (Visual/Code), **When** switched, **Then** the strip is
   identical (never collapsed away).

### User Story 2 — All existing transport behaviour preserved (Priority: P1)

**Independent test**: every transport action works with its existing shortcut
and handle API; e2e transport tests pass unchanged.

## Requirements

### Functional requirements

- **FR-001**: The transport row MUST render the §1.16 strip: stop / play /
  loop IconButtons (`aria-pressed` on loop), BPM button opening the tempo
  editor, chip label, Live toggle; play button reflects playback state
  (`aria-label` Play/Pause).
- **FR-002**: A compact time/bar-beat readout MAY remain as text (not an LCD
  screen); step/loop readouts move out or become minimal text.
- **FR-003**: The rotary volume knob and VOL LCD MUST be removed from the
  transport; master volume lives on the Mix page (spec 130).
- **FR-004**: Beat LED removed or restyled as a token-based indicator if kept.
- **FR-005**: All transport actions MUST keep working via the existing
  `DesktopTransportBarHandle` API so `desktop-workspace.ts` wiring is unchanged
  in behaviour; shortcuts from `ui-vocabulary.md` shown in tooltips.
- **FR-006**: Strip is identical in Visual and Code mode; View → Transport Bar
  still hides the row (mode switch remains).
- **FR-007**: `data-fit-level` compaction (pri-1…pri-5) MUST still apply.

### Non-goals

- New transport actions (record stays disabled/coming-soon).
- Web-lite (spec 123).

## Success criteria

- **SC-001**: New mockup page for the transport strip (1024 + 1920, dark +
  light) added under `specs/global/mockups/src/pages/`; `mockups:check` green.
- **SC-002**: Side-by-side with the mockup passes; no `.bb-transport__lcd` or
  `rotary-knob` elements in the transport row (grep-audit).
- **SC-003**: Existing e2e transport tests pass; token audit shows zero
  hardcoded colours in the new strip.

## Assumptions

- The tempo editor is the existing BPM control path (nudge or a small popover).
- Position readout can reuse the playback-manager position events.

## Open questions

1. Keep a minimal TIME readout as text, or drop it (status bar already shows
   playback time per ux-standard §3.1 row 4)?
2. BPM as a button opening a popover vs inline stepper?

## References

- `specs/global/ux/component-guidelines.md` §1.16
- `specs/global/ux/ux-standard.md` §3.1 row 3
- `apps/desktop/src/renderer/src/features/transport/DesktopTransportBar.tsx`
- `apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx`
- Mockups: `specs/global/mockups/src/helpers.js` topbar; new strip mockup TBD
