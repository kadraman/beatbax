---
title: "Pattern Grid mockup conformance (Desktop): vocab.css lanes and blocks on the Sequence page"
id: 127
slug: "pattern-grid-mockup-conformance"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-14"
issue: "https://github.com/kadraman/beatbax/issues/298"
area: desktop
related:
  - "specs/complete/121-step-editor-mockup-conformance/spec.md (non-goal: Pattern Grid)"
  - "specs/complete/126-sequence-page-mockup-conformance/spec.md"
  - "specs/complete/118-visual-groovebox-controls/ (FR-014 channel colours)"
  - "specs/global/mockups/01-sequence-page.html, vocab-layout.css"
---

# Feature Specification: Pattern Grid mockup conformance (Desktop)

> **Status: draft.** Opened 2026-12-14. Spec 121 explicitly excluded the
> Pattern Grid; this spec covers it.

## Summary

Restyle the Pattern Grid (`features/pattern-grid/DesktopPatternGrid.tsx`) to
the shared mockup vocabulary in `vocab-layout.css`: lane heads (channel chip,
name, M/S), ruler with playhead, blocks with note mini-strip, linked / silence /
selected states, insertion marker and drag ghost — channel colours from
`channel-meta.ts` only.

## Problem

- Grid lanes and blocks render with ad-hoc inline styles instead of the
  `vocab.css` classes, so the Sequence page does not match mockup 01.

## User scenarios

### User Story 1 — Grid matches mockup 01 (Priority: P1)

**Independent test**: side-by-side with `png/01-sequence-page-1920.png` (dark
and light) passes for lanes, ruler, blocks, markers.

**Acceptance scenarios**:

1. **Given** a lane, **When** rendered, **Then** `.lane` + `.lane-head` with
   `.chnum` (channel colour bg), name, M/S buttons.
2. **Given** blocks, **When** rendered, **Then** `.block` with `.bn` name,
   `.bl` steps label, `.notes` pitch-contour strip (decision 2026-12-28:
   bar height = note pitch normalized within the block's own tokens; drum
   tokens mid-height; rests gaps — same contract as `song-page-model.ts`
   `rawContour`); `linked` dashed border with ⛭; `silence` hatch; `selected`
   outline; `ghostdrag` during drag.
3. **Given** the ruler, **When** rendered, **Then** bar numbers + `.playhead`
   line aligned with lane bodies.

### User Story 2 — No behaviour change (Priority: P1)

**Independent test**: selection (click / Shift range / Ctrl toggle), drag-drop
from bank, right-click menu, loop range — all behave as 113/117 shipped.

## Requirements

### Functional requirements

- **FR-001**: Grid MUST use the `vocab-layout.css` classes listed above; no
  per-component inline colour styles; channel colour via `--ch` from
  `channel-meta.ts` (FR-014).
- **FR-002**: Ruler + playhead MUST align with lane bodies at all zoom levels
  (100/107 grid zoom) and window widths ≥ 1024.
- **FR-003**: Insertion marker (`.insert-marker`) and drag ghost
  (`.block.ghostdrag`) MUST appear during bank drags per mockup 04.
- **FR-004**: Behaviour (selection, drag, context menu, write paths, undo)
  MUST be unchanged.

### Non-goals

- Sequence page chrome and step editor (126 / 121).
- New grid interactions.

## Success criteria

- **SC-001**: Side-by-side vs mockup 01 passes both themes at 1024/1920.
- **SC-002**: Channel-colour conformance test (118 T044) extended to grid
  lanes/blocks passes.
- **SC-003**: Existing pattern-grid jsdom/e2e tests pass unchanged.

## Assumptions

- `vocab-layout.css` classes are the single vocabulary; `styles.css` grid
  rules shrink to layout only after migration.
- **Pitch contour everywhere** (user decision 2026-12-28, recorded in spec 126
  decision 12): block `.notes` strips render a pitch contour (bar height =
  normalized pitch; drum tokens mid-height; rests gaps), matching the amended
  mockup vocabulary (`src/helpers.js` `block()`) and the shared
  `song-page-model.ts` contour source. The presence-only reading of the
  original mockup is superseded.

## Open questions

1. Should the grid show "used ×N" chips on blocks like the instrument list?

## References

- `specs/global/mockups/src/vocab-layout.css` (lane/block/marker rules)
- `apps/desktop/src/renderer/src/features/pattern-grid/DesktopPatternGrid.tsx`
- `apps/desktop/tests/channel-color-conformance.test.ts`
