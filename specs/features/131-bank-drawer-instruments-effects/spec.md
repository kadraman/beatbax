---
title: "Bank drawer for instruments and effects (Desktop): usage counts and drag sources"
id: 131
slug: "bank-drawer-instruments-effects"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-15"
issue: "https://github.com/kadraman/beatbax/issues/302"
area: desktop
related:
  - "specs/features/128-instrument-page-mockup-conformance/spec.md"
  - "specs/features/129-effects-bank-and-editor/spec.md"
  - "specs/complete/117-visual-composition-workspace/ (bank drawer)"
  - "specs/global/mockups/02-song-page.html (drawer with Unused tag)"
---

# Feature Specification: Bank drawer for instruments and effects (Desktop)

> **Status: draft.** Opened 2026-12-14. Depends on 128 (instrument page) and
> 129 (effects editor) for the drop targets and editors.

## Summary

Extend the bank drawer (`features/bank-drawer/`) beyond patterns/sequences to
instruments and effects: per-page context shows an Instruments bank and an
Effects bank with channel colour / type tag / "used ×N" / "unused" tags;
instrument/effect items are drag sources for Pattern-page step cells
(instrument → INS chip, effect → `<name>` suffix); the existing pattern and
sequence sources target Sequence lanes and Song roles (pattern drops on Song
create a one-pattern sequence). Double-click opens the respective editor.

## Problem

- The bank drawer lists sequences on the Song page and patterns on the Sequence
  and Pattern pages. The Song page also exposes a clearly labelled, wrapper-only
  Pattern source: dropping a pattern onto a role creates a one-pattern
  sequence, so roles still contain sequences only. Instruments and effects
  have no bank presence: no list, no usage counts, no drag sources.

## User scenarios

### User Story 1 — Instruments and effects appear in the bank with usage (Priority: P1)

**Independent test**: on the Pattern page the drawer shows an Instruments group
(lead used ×4, …) and an Effects group (vib used ×2, unused_fx Unused) like
mockup 02's bank items.

### User Story 2 — Drag instrument/effect onto a cell (Priority: P1)

**Independent test**: dragging `lead` onto a step cell sets that cell's
instrument (INS); dragging `vib` onto a cell adds the `<vib>` effect suffix;
drop is one undoable edit.

## Requirements

### Functional requirements

- **FR-001**: Bank drawer MUST support per-page groups: patterns, sequences
  (existing), plus instruments and effects where relevant.
- **FR-002**: Instrument items MUST show name, type tag, channel colour when
  bound, and "used ×N"; effect items show name and "used ×N" / "Unused" tag.
- **FR-003**: Items MUST be drag sources: instrument → Pattern-page step cell
  (INS write), effect → step cell (`<name>` suffix) and FX lane; pattern →
  Sequence lanes and Song roles (a Song-role drop creates a one-pattern
  sequence); sequence → Song roles.
- **FR-004**: Double-click / Enter on an instrument opens the Instrument page
  editor (128); on an effect opens the effect editor (129).
- **FR-005**: Bank model (`@beatbax/app-core/editor/bank-model`) MUST be
  extended with instruments/effects groups; duplicate/rename/delete write-back
  (bank-definition-writeback) MUST cover them.

### Non-goals

- Creating new instruments/effects from the drawer (the "+ New" path lives on
  the pages, 128/129).

## Success criteria

- **SC-001**: Drawer shows instruments/effects with correct usage counts;
  drag-onto-cell writes the reference with one undo; double-click opens editor.
- **SC-002**: Existing bank-drawer tests extended and passing; `mockups:check`
  green if drawer mockups change.

## Assumptions

- Usage counts derive from the AST (channel inst refs, effect suffixes).

## Open questions

1. One drawer with all groups vs tabs per kind on wide windows?

## Decision log

- **2027-01-01 (maintainer, review round 3 follow-up)** — further Bank
  drawer row design is deferred to GitHub issue #344
  (https://github.com/kadraman/beatbax/issues/344): hover/focus-reveal
  action icons, a distinct background for Unused items, and
  instrument-type icons (pulse/wave/noise/…), to be reviewed for ALL Bank
  item kinds. Record here when picked up.

- **2027-01-01 (maintainer, pulled forward from the 128 Visual Mode
  redesign review)** — the instrument bank lands ahead of the effects
  bank, driven by the 128 Visual Mode redesign (128 decision log
  2027-01-01):
  1. **Instrument scope pulled forward**: the full instrument bank is
     built now — Instruments group with name / type tag / channel colour
     when bound / used ×N (reusing 128 T000's `instrumentUsageCounts`),
     click to edit in the Instrument page editor, **+ New in the drawer
     header**, per-item rename / duplicate / delete, and drag onto
     Pattern-page step cells (INS write). The effects bank and the
     remaining pattern/sequence drag targets stay with the rest of 131.
  2. **Non-goal amended**: "+ New" for instruments moves INTO the drawer
     header (previously "lives on the pages"). The Visual Mode Instrument
     page loses its chrome toolbar, identity row and in-editor picker;
     Code mode keeps the modal toolbar and identity row unchanged.
  3. **Pages**: the Instruments group shows on the Instrument page
     (selection + management) and the Pattern page (drag source to step
     cells). Song, Sequence and Mix keep their existing
     pattern/sequence groups; the effects group is out of this slice.

## References

- `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`
- `packages/app-core/src/editor/bank-model.ts`, `bank-definition-writeback.ts`
- `specs/features/128-instrument-page-mockup-conformance/spec.md`, `129-effects-bank-and-editor/spec.md`
- Mockups: `specs/global/mockups/02-song-page.html` (bank item + Unused tag)
