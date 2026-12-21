---
title: "Pattern view relevance (Desktop): the Pattern page's job next to the Sequence page"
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
  - "specs/archive/119-sequence-view-editing/spec.md (superseded; absorbed into 126)"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/"
---

# Feature Specification: Pattern view relevance (Desktop)

> **Status: draft.** Opened after manual QA of 117/118 (2026-12-11). Desktop app
> only — FM-1 device layout is spec'd in the FM-1 repository. Spec 118 finishes
> the reusable groovebox controls (pages of 16, knob bar, Window/This-pattern
> transport); this spec decides what the Pattern page itself is for on
> Desktop.

## Summary

Give the **Pattern page** one clear job on Desktop — the step editor for the
selected pattern with the bank drawer, scope switcher (Alone / Together) and
playback controls — and remove what duplicated the Sequence page or served only
the FM-1 device.

## Problem

- On Desktop, the Pattern page looked like the Sequence page minus the grid,
  so its value was unclear.
- The Ghosts scope (other channels' notes overlaid on the edited pattern) was
  only valuable on a tiny device screen; on Desktop, Together already shows all
  channels.

## User scenarios

### User Story 1 — Pattern page does one thing well (Priority: P1)

**Independent test**: from the Pattern page a user can pick a pattern from the
bank drawer, edit its steps/effects/instrument (knob bar per 118), audition it
(This pattern / This pattern ⟳) or its tethered window (Window / Window ⟳),
and switch scope Alone / Together — without the Pattern Grid.

### User Story 2 — No duplicate surfaces (Priority: P2)

**Independent test**: every control on the Pattern page has a distinct job from
the Sequence page; removed Ghosts mode leaves no dead UI, styles or docs
references.

## Decisions (recorded 2026-12-11, from manual QA review)

1. **Ghosts scope removed** from Desktop (implemented in 118 branch): Together
   is the multi-channel view; Ghosts added no Desktop value. FM-1 keeps its own
   compact context view in its repo.
2. **No "where am I" mini-overview strip on the Pattern page** — not relevant on
   Desktop; the tether chip in the editor header (Ch · seq · steps x–y) already
   gives block context.
3. FM-1 mockups removed from `specs/global/mockups/`; mockups there are Desktop
   only, flat layout (no per-spec subfolder).

## Open questions

1. Bank drawer vs dropdown as the pattern picker on the Pattern page — keep
   both (current) or simplify to one?
2. Should the Pattern page show the "Used ×N" chip with click-to-jump to each
   block on the Sequence page (currently a static chip)?

## References

- [Desktop mockups (shared)](../../global/mockups/) — 03-step-editor-scopes, 06-knob-bar
- [ui-vocabulary.md](../../global/ui-vocabulary.md)
