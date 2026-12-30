# Implementation Plan: Effects bank and editor (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-30 | **Branch**: `feat/129-effects-bank-and-editor`

## Summary

Make effects first-class in Visual Mode: an effects list with usage counts
(FR-001), an effect editor view that rewrites the `effect name = ...` line in
one undoable edit (FR-002), and drag-onto-step-cell / FX-lane drop targets
that apply the `<name>` suffix (FR-003). Bank drawer placement is owned by
131 (FR-005); this spec owns the list/editor view and the drop targets.

Codebase facts established during planning (2026-12-30):

- Effect definition **upsert write-back already exists**:
  `insertNamedEffect(source, name, body)`
  (`packages/app-core/src/editor/tracker-effect-catalog.ts:205`) replaces an
  existing `effect <name> = ...` line or inserts after the last effect/chip
  line. Body parse/format helpers: `parseEffectBody` / `formatEffectBody` /
  `draftEffectBody` / `EFFECT_CATALOG` (same file).
- Effect **application to steps already exists** via `TrackerEffectDialog`
  (`apps/desktop/src/renderer/src/features/tracker/DesktopTrackerDialogs.tsx:186`)
  with the apply path in `DesktopTrackerPanel.tsx:2128`
  (`effectsOnSelectedStep` :134, `namedEffects` :861, `PatternEditResult` +
  `commitEdit`/`gateSharedEdit`).
- **No step-cell drop targets exist today** — `DesktopTrackerPanel.tsx` has
  no `onDrop`/`onDragOver` handlers. FR-003 drop targets are new write paths
  and must route through the same shared-edit gate as dialog applies.
- **No effects list or usage counting exists** — a new app-core projection
  must walk `ast.effects` definitions plus pattern-step effect suffixes.

## Open decisions to resolve before implementation (from spec.md + planning)

1. **Effects view placement** (spec OQ1): own page tab vs grouped into the
   Instrument page. Proposed: **grouped section on the Instrument page** per
   mockup 11's effect tags — `VISUAL_PAGES` is a fixed five-page enum
   (`packages/app-core/src/utils/visual-page.ts`) wired to Ctrl/Cmd+1…5 and
   the page switcher; a sixth page is a larger cross-cutting change. Confirm
   with maintainer (T900).
2. **Drop on a cell that already has effects** (spec OQ2): append vs replace.
   Proposed: **append if absent, no-op if already present** (idempotent),
   matching the named-effect semantics of the existing dialog apply. Confirm
   with maintainer (T900).
3. **New effects mockup** (SC-001): the spec requires a new mockup page under
   `specs/global/mockups/` with `mockups:check` green. Mockups are generated
   from the token source per 122 FR-015 — the mockup must be authored and
   regenerated **before** implementation tasks start (T000).

## Technical context

- **Editor view**: new section grouped with the Instrument page (decision 1)
  or a dedicated view; list rows show name, body preview, used ×N / Unused
  (FR-001, FR-004 tags per mockup 11).
- **Write-back**: definition edits via `insertNamedEffect` upsert — one
  `onApplySource` call per apply (FR-002). Suffix application reuses the
  TrackerEffectDialog apply machinery (`DesktopTrackerPanel.tsx:2128`) so
  shared-pattern gating (Make unique / Edit all ×N) behaves identically.
- **Drop targets**: new `onDragOver`/`onDrop` on Pattern-page step cells and
  the FX lane in `DesktopTrackerPanel.tsx`; drag payloads arrive via
  `apps/desktop/src/renderer/src/lib/arrangement-drag.ts` (`ArrangeDragPayload`
  currently only `{ kind: 'bank'; item: 'pat' | 'seq' }` :37 — extension is
  owned by 131; 129 consumes the `effect` item kind).
- **Usage counting**: new app-core projection (e.g. extend
  `packages/app-core/src/editor/bank-model.ts` or a new
  `effect-bank-model.ts`) walking `ast.effects` + pattern step suffixes;
  assumption per spec: suffix usage is the count source.
- **Ordering**: 131 (drawer groups + drag sources) depends on this spec's
  drop targets and editor view; coordinate so 129 lands first or the drop
  machinery is built as a shared task.
- **Client profile**: desktop-full; web-lite out of scope; Code mode
  unchanged. Tokens per 122 (zero hardcoded colours, light + dark).

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — emits only existing
      `effect name = body` definitions and `<name>` suffixes (spec 033
      grammar unchanged; spec non-goal)
- [x] AST / ISM / scheduler / expansion impact identified — none; edits go
      through existing source write-back paths (one undo per apply)
- [x] Plugins remain isolated; core gains no plugin dependencies — N/A
- [x] Determinism and compatibility preserved — same draft/write-back model;
      drop applies route through the existing shared-edit gate
- [x] Tests planned — new app-core projection tests + desktop jsdom tests +
      existing effect suites kept green (SC-003); `mockups:check` (SC-001)

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/effect-bank-model.ts        (new) effects list + usage projection
packages/app-core/tests/effect-bank-model.test.ts        (new)
apps/desktop/src/renderer/src/features/tracker/DesktopTrackerPanel.tsx   drop targets (cells + FX lane)
apps/desktop/src/renderer/src/features/tracker/DesktopTrackerDialogs.tsx  reuse; no fork
apps/desktop/src/renderer/src/features/instrument-editor/                effects section (decision 1)
apps/desktop/src/renderer/src/styles.css                 effects list/editor vocabulary, token-only
specs/global/mockups/                                    new effects mockup page (T000, 122 FR-015)
apps/desktop/tests/effects-page.test.ts                  (new) jsdom
```

## Verification mapping

- **SC-001**: new effects mockup authored + `npm run mockups:check` green.
- **SC-002**: usage counts match actual suffix usage (projection tests);
  edit round-trips through parse; drop writes the suffix with one undo.
- **SC-003**: existing effect tests pass (`npm test` green, no coverage
  reduced).
