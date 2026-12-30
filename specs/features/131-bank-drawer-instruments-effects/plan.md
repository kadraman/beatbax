# Implementation Plan: Bank drawer for instruments and effects (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-30 | **Branch**: `feat/131-bank-drawer-instruments-effects`

## Summary

Extend the bank drawer beyond patterns/sequences with Instruments and
Effects groups: per-page context, item anatomy (type tag, channel colour
when bound, used ×N / Unused), drag sources onto Pattern-page step cells
(instrument → INS write, effect → `<name>` suffix), and double-click /
Enter opening the respective editors (128 instrument page, 129 effect
editor). Bank model and definition write-back extended to cover
instruments/effects (FR-005).

Codebase facts established during planning (2026-12-30):

- Drawer today: `apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx`
  (466 lines) — patterns/sequences only; drag payloads via
  `setArrangeDrag(event, { kind: 'bank', item: 'pat' | 'seq', name })`
  (`apps/desktop/src/renderer/src/lib/arrangement-drag.ts:37`,
  `ArrangeDragPayload`); double-click → `onOpenPattern` (:373).
- Bank model: `buildBankModel`
  (`packages/app-core/src/editor/bank-model.ts:186`) projects patterns +
  sequences + silence info only; definition write-back
  (`packages/app-core/src/editor/bank-definition-writeback.ts`) has
  `renameDefinition` (:356) / `duplicateDefinition` (:384) /
  `deleteDefinition` (:421) for pat/seq.
- **Step cells have no drop targets today** (`DesktopTrackerPanel.tsx` has
  no `onDrop`) — instrument/effect drops are new write paths, shared with
  129 (which owns the effect-suffix apply machinery).
- Instrument assignment to steps already exists via the tracker instrument
  dialog (`DesktopTrackerDialogs.tsx:450-475`, `onApply({ name, notes })`)
  — drops should reuse that write path, not fork it.
- Instrument usage inputs exist: channel inst refs (`channelInstruments`
  projection, `packages/app-core/src/editor/song-page-model.ts`) and
  pattern INS markers (`instrumentMarkerCoveringStep`,
  `packages/app-core/src/editor/pattern-editor-model.ts:909`).

## Scope conflict with shipped spec 133 — maintainer decision required

Spec 131 was drafted 2026-12-14, **before** spec 133 shipped
(2026-12-26). 133's amendments removed exactly what 131's text assumes:

- 133 decision 7: **no bank drawer on the Song page** —
  `bankFocusForPage('song')` returns `'none'`; the drawer serves the
  Sequence and Pattern pages only. 131's Problem statement ("the bank
  drawer lists sequences on the Song page") is no longer true.
- 133 decision 4: **assign-on-drop wiring reverted** — the Song page has no
  drop targets. 131 FR-003's "pattern → Song roles (a Song-role drop
  creates a one-pattern sequence); sequence → Song roles" conflicts with
  shipped behavior.

**Proposed amendment** (T900, maintainer sign-off required): scope 131's
drop targets to **Sequence lanes (patterns/sequences, existing) + Pattern
step cells (instruments/effects, new)**; the Song page remains drawer-free
per 133. If the maintainer instead wants Song-role drops back, that
re-opens 133 decisions 4/7 and must be recorded as a 133 amendment first.

## Open decisions to resolve before implementation

1. **Song-role drop targets** — the scope conflict above (proposed:
   amend 131 to Sequence lanes + Pattern cells only).
2. **One drawer with all groups vs tabs per kind** (spec OQ1). Proposed:
   one drawer with collapsible groups (Patterns / Sequences / Instruments /
   Effects) shown per page context — tabs add navigation state to a
   drawer that already overlays at <1280px. Confirm with maintainer (T900).
3. **Ordering vs 128/129**: double-click open targets (FR-004) and the
   effect drop machinery are owned by 128/129. Proposed: land 129's drop
   targets first (or build them as a shared task), then 131 wires drawer
   sources to them; instrument double-click opens the Instrument page
   editor as it exists at 131 implementation time (128 page conformance
   can land independently).

## Technical context

- **Bank model extension** (FR-001/002/005):
  `packages/app-core/src/editor/bank-model.ts` gains instruments/effects
  groups — instrument items: name, type tag, channel colour when bound,
  used ×N (channel inst refs + pattern INS markers); effect items: name,
  used ×N / Unused (suffix walk — shared projection with 129's
  `effect-bank-model.ts`; build one, consume both).
- **Drag payloads**: extend `ArrangeDragPayload`
  (`apps/desktop/src/renderer/src/lib/arrangement-drag.ts:37`) with
  `item: 'inst' | 'effect'` bank kinds; drawer items become drag sources
  (FR-003); drop targets: Pattern step cells (INS write via the existing
  instrument dialog path; effect suffix via 129's machinery) and Sequence
  lanes (existing pat/seq behavior unchanged).
- **Definition write-back** (FR-005): extend
  `bank-definition-writeback.ts` rename/duplicate/delete to instruments and
  effects. Caution: renaming an instrument/effect must update references
  (channel `inst` bindings, INS markers, effect suffixes) atomically —
  mirror `renameSection`'s reference-rewrite technique
  (`packages/app-core/src/editor/section-form-writeback.ts:913`); verify
  whether instrument rename reference-updating already exists in
  `instrument-editor-writeback.ts` before writing new code.
- **Double-click / Enter** (FR-004): instrument → Instrument page editor
  (128); effect → effect editor (129); patterns keep `onOpenPattern`.
- **Per-page context** (FR-001): Pattern page shows Instruments + Effects
  groups (plus patterns); Sequence page keeps patterns/sequences; Song
  page stays `'none'` per 133 (see conflict above).
- **Client profile**: desktop-full; web-lite out of scope. Tokens per 122;
  drawer overlay behavior at <1280px (126 T012) preserved.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — drops emit existing INS
      markers and `<name>` suffixes through existing write paths; definition
      edits emit existing `inst`/`effect` lines
- [x] AST / ISM / scheduler / expansion impact identified — none; all edits
      through existing source write-back (one undo per drop/apply)
- [x] Plugins remain isolated; core gains no plugin dependencies — N/A
- [x] Determinism and compatibility preserved — same drag/drop and write-back
      model; refused drops leave source untouched with a reason
- [x] Tests planned — bank-model projection tests, write-back reference
      tests, drawer jsdom tests, existing bank-drawer suites kept green
      (SC-002); `mockups:check` if drawer mockups change

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/bank-model.ts                 instruments/effects groups + usage
packages/app-core/src/editor/bank-definition-writeback.ts   rename/duplicate/delete for inst/effect
packages/app-core/src/editor/effect-bank-model.ts           shared with 129 (suffix usage walk)
apps/desktop/src/renderer/src/lib/arrangement-drag.ts       payload kinds 'inst' | 'effect'
apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx  groups, anatomy, drag sources, double-click
apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx   drop targets (shared with 129)
apps/desktop/src/renderer/src/styles.css                    drawer group/item vocabulary, token-only
packages/app-core/tests/bank-model.test.ts                  extended
apps/desktop/tests/bank-drawer-instruments-effects.test.ts  (new) jsdom
```

## Verification mapping

- **SC-001**: drawer shows instruments/effects with correct usage counts;
  drag-onto-cell writes the reference with one undo; double-click opens
  the editor.
- **SC-002**: existing bank-drawer tests extended and passing;
  `mockups:check` green if drawer mockups change; no coverage reduced.
