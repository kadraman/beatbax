---
title: "Pattern view relevance and FM-1 alignment (the groovebox editor on a small screen)"
id: 120
slug: "pattern-view-relevance"
status: draft
authors:
  - "kadraman"
created: "2026-12-11"
updated: "2026-12-11"
issue: "TBD — open a feature issue before implementation PRs"
area: desktop
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/features/118-visual-groovebox-controls/spec.md"
  - "specs/features/119-sequence-view-editing/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/117-visual-composition-workspace/"
---

# Feature Specification: Pattern view relevance and FM-1 alignment

> **Status: draft.** Opened after manual QA of 117/118 (2026-12-11). The
> Pattern page currently duplicates the Sequence page minus the grid, and its
> value is unclear on desktop — but it is the surface that matters for the FM-1
> application (240 × 240, pages of 16, four knobs, overlays).

## Summary

Make the **Pattern page** the groovebox-style step editor it was designed to be
(FM-1-relevant: bank drawer, 16-cell pages, knob bar, scope switcher, Window /
This-pattern transport), and disassemble what it duplicates from the Sequence
page so each page has one clear job. Spec 118 finishes the reusable groovebox
controls; this spec decides the page's content and FM-1 parity.

## Problem

- On desktop, the Pattern page looks like the Sequence page without the grid —
  users ask "what is the point of this page?".
- The FM-1 device has limited screen estate; the Pattern page (pages of 16,
  knob bar, overlays) is the right primary surface there, per
  `specs/global/ui-vocabulary.md`.
- Ghosts mode's value (other channels' notes at the foot of each cell) is
  unclear next to Together — needs a decision: keep as the compact
  context view for small screens, or drop/merge.

## User scenarios

### User Story 1 — Pattern page has one clear job (Priority: P1)

**Independent test**: from the Pattern page alone, a user can edit the selected
pattern (steps, effects, instrument via knob bar), audition it (This pattern /
This pattern ⟳) or its window (Window / Window ⟳), and switch patterns from
the bank drawer — without the Pattern Grid.

### User Story 2 — FM-1 parity of the Pattern page (Priority: P2)

**Independent test**: every Pattern-page element has a counterpart in
`specs/global/ui-vocabulary.md` and the FM-1 mockups (07-fm1-screens,
08-fm1-character-grid); pages of 16, four-knob bar, overlays.

### User Story 3 — Ghosts earns its place or goes (Priority: P2)

**Independent test**: either Ghosts is documented as the compact
"other channels at the same steps" view for small screens (with the foot-of-cell
rendering from 118), or it is removed. Decision needed.

## Requirements

- TBD — pending the Sequence-vs-Pattern disassembly (119) and the Ghosts decision.

## Open questions

1. Should the Pattern page gain a mini overview of where the current pattern's
   blocks sit (a thin strip), or stay grid-less?
2. Ghosts: keep (FM-1 context view) or remove?
3. Should the bank drawer be the pattern picker on the Pattern page (current),
   or a dropdown (current) plus drawer?

## References

- [117 mockups (shared)](../../global/mockups/117-visual-composition-workspace/) — 03-step-editor-scopes, 06-knob-bar, 07-fm1-screens, 08-fm1-character-grid
- [ui-vocabulary.md](../../global/ui-vocabulary.md)
