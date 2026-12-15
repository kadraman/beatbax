---
title: "Effects bank and editor (Desktop): list all effects, usage counts, drag onto step cells"
id: 129
slug: "effects-bank-and-editor"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-14"
issue: "https://github.com/kadraman/beatbax/issues/300"
area: desktop
related:
  - "specs/features/131-bank-drawer-instruments-effects/spec.md"
  - "specs/features/128-instrument-page-mockup-conformance/spec.md"
  - "specs/complete/033-effects-system/"
  - "specs/features/121-step-editor-mockup-conformance/spec.md (FX lane)"
  - "specs/global/mockups/11-instrument-page.html (effect tags)"
---

# Feature Specification: Effects bank and editor (Desktop)

> **Status: draft.** Opened 2026-12-14. Effects are currently only editable
> via the TrackerEffectDialog; there is no overview, usage info, or drag path.

## Summary

Make effects first-class in Visual Mode: an effects bank (list with "used ×N"
/ "unused" tags), an editor view grouped with the Instrument page (mockup 11
shows effect tags such as "arpeggio"), and drag-onto-cell / FX-lane drop on the
Pattern page applying the effect suffix (`<name>`).

## Problem

- `effect name = ...` definitions and per-note effect suffixes are editable
  only inside the tracker panel's EffectDialog; there is no way to see all
  effects, which are used, or to reuse one by dragging it onto a cell.

## User scenarios

### User Story 1 — See all effects with usage (Priority: P1)

**Independent test**: with a song defining `effect vib = vib 3,6` used on two
steps and `effect unused_fx = ...` on none, the effects list shows both with
"used ×2" and "unused" tags.

### User Story 2 — Edit an effect (Priority: P1)

**Independent test**: editing an effect body in the editor rewrites the
`effect name = ...` line with one undo step.

### User Story 3 — Apply an effect by dragging (Priority: P2)

**Independent test**: dragging an effect from the bank onto a step cell writes
the `<name>` suffix on that cell; dropping on the FX lane applies to the
selected note; unused effects are visually distinct.

## Requirements

### Functional requirements

- **FR-001**: An effects list MUST show every `effect` definition from the AST
  with name, body preview, and usage count ("used ×N" / "unused" tag).
- **FR-002**: An effect editor MUST edit the definition body, writing one
  undoable source change per apply.
- **FR-003**: Effects MUST be draggable onto Pattern-page step cells (writes
  `<name>` effect suffix on the target step) and onto the FX lane.
- **FR-004**: Effects used by an instrument or pattern MUST appear as tags
  (mockup 11 header tags).
- **FR-005**: Bank placement is per 131 (bank drawer); this spec owns the
  editor view and the drop targets.

### Non-goals

- New effect syntax (grammar unchanged, spec 033).
- Inline effect parameter editing beyond the existing dialog's fields.

## Success criteria

- **SC-001**: New mockup page for the effects view added to
  `specs/global/mockups/`; `mockups:check` green.
- **SC-002**: Usage counts computed from the AST match actual suffix usage;
  edit round-trips; drop writes suffix; undo works.
- **SC-003**: Existing effect tests pass.

## Assumptions

- Usage counting walks pattern steps' effect suffixes + effect references.

## Open questions

1. Effects view as its own page tab vs grouped into the Instrument page
   (mockup 11 suggests grouped with tags)?
2. Drag onto a cell that already has effects — append or replace?

## References

- `apps/desktop/src/renderer/src/features/tracker/DesktopTrackerDialogs.tsx` (TrackerEffectDialog)
- `packages/app-core/src/editor/tracker-effect-catalog.ts`
- Mockups: `specs/global/mockups/11-instrument-page.html`; new effects mockup TBD
