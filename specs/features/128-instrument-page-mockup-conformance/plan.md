# Implementation Plan: Instrument page mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-26 | **Branch**: `feat/128-instrument-page-mockup-conformance`

## Summary

Restyle the Visual Instrument page to mockup 11 by re-targeting the existing
`DesktopInstrumentEditor.tsx` (~4600 lines) at a page layout instead of
forking it: instrument list (channel colour, type tag, used ×N) on the left;
identity above the schema-driven settings; docked audition strip below; draft
state + Apply/Revert visible while settings scroll. The editor already
exposes `InstrumentEditorPresentation = 'modal' | 'page'`
(`DesktopInstrumentEditor.tsx:421`) with `setPresentation`/`getPresentation`
(:428-429) and presentation state at :587-588 — the page presentation is a
new render target over the same state/logic, per the spec's assumption. Code
mode keeps the modal (FR-006). Presets stay in the New flow (103).

## Open decisions to resolve before implementation (from spec.md)

1. Waveform editor (32-sample draw) inline in the page body vs a tab —
   mockup 11 shows it inline for wave type. Proposed: inline per mockup.
2. "Save to bank" (mockup header) — proposed: out of scope here, owned by
   131 (bank drawer instruments); render absent/disabled with a note until
   131 lands. Confirm with maintainer (tasks T900).

## Technical context

- **Editor component**: `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`
  — single component holding list/identity/settings/audition state;
  presentation state at :587-588. Page layout = new render branch over the
  same hooks/state; no logic fork (spec assumption).
- **Schemas (FR-002)**: `packages/engine/src/chips/gameboy/instrument-editor.ts`,
  `packages/engine/src/chips/nes/instrument-editor.ts` — duty enum, envelope
  widget, sweep widget, wave volume, noise width, uge_note, GM, note, subpat;
  NES DMC sample browser/rate/loop/level. Shared schema/draft/write-back in
  app-core: `packages/app-core/src/editor/instrument-editor-schema.ts`,
  `instrument-editor-draft.ts`, `instrument-editor-writeback.ts`,
  `instrument-meta.ts`, `instrument-sample-path.ts`, `subpat-format.ts`.
- **Subpatterns (FR-008)**: preserve 103's Game Boy subpat workflow
  (Create/Attach/Detach, row editing Empty/Offset/Vol/Timbre/Fx/Jump/Halt,
  shared-definition notice, macro locking) — spec 128 FR-008 links 103 US4.
- **Audition (FR-005)**: preserve 098/099/103 preview modes (piano +
  computer keys + octave controls for melodic voices; Trigger for samples /
  one-shots; Trigger + audition-only UGE strip for Game Boy Noise; MIDI
  enablement, device selection and feedback visible in all modes) and the
  Live edit + Apply/Revert paths (099), one undo per apply. Computer keys
  must not intercept typing in editor fields.
- **Control vocabulary (FR-004)**: same Desktop control vocabulary as the
  Pattern parameter bar (mockup 06) — labelled sliders with exact values,
  number fields for small integers, named choices for enums; instrument
  target visible; no FM-1 encoder labels or unused slots. Sound/Sweep stay
  on the Instrument page.
- **List items (FR-007)**: channel colour when bound (single per-chip colour
  source, 122 FR-014), type tag, "used ×N" computed from the AST — reuse
  `instrument-meta.ts` / the channel-meta colour source.
- **Mockup**: `specs/global/mockups/11-instrument-page.html` (+ png both
  themes; regenerated per 122 FR-015). The spec's "Remaining mockup coverage
  gaps" list must be decided per gap during plan review: implement, or record
  as an accepted gap.
- **Tests**: existing `apps/desktop/tests/instrument-editor-keys.test.ts`
  and `instrument-session.test.ts` must keep passing (no coverage reduced,
  constitution VII). No instrument e2e spec exists today — create
  `apps/desktop/tests/e2e/instrument-page.spec.ts` (SC-002).
- **Client profile**: desktop-full; Code mode modal unchanged (FR-006);
  web-lite out of scope.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — rendering + existing write
      paths only; instrument schema unchanged (spec non-goal)
- [x] AST / ISM / scheduler / expansion impact identified — none; edits go
      through the existing instrument draft/write-back path (one undo per
      apply, 099)
- [x] Plugins remain isolated; core gains no plugin dependencies — chip
      schemas are read, not modified
- [x] Determinism and compatibility preserved — same draft model, same
      write-back; no timing changes
- [x] Tests planned — existing suites kept green + new page-mode jsdom/e2e
      (SC-002); `mockups:check` (SC-003)

**Exceptions**: none.

## Project structure

```
apps/desktop/src/renderer/src/features/instrument-editor/
  DesktopInstrumentEditor.tsx              page render branch over existing state (no fork)
  (new) page-layout subcomponents if the branch grows
apps/desktop/src/renderer/src/styles.css   mockup-11 page vocabulary, token-only (122)
apps/desktop/tests/instrument-page.test.ts        new jsdom page-mode tests
apps/desktop/tests/e2e/instrument-page.spec.ts    new e2e (SC-002)
apps/desktop/tests/instrument-editor-keys.test.ts existing — keep green
apps/desktop/tests/instrument-session.test.ts     existing — keep green
```

## Verification mapping

- **SC-001**: side-by-side vs mockup 11, both themes, 1024×700 / 1280 /
  1920; at minimum size the settings scroll independently of the draft
  strip.
- **SC-002**: existing instrument suites green + new page-mode jsdom/e2e
  covering type switch, waveform drawing + exact entry, audition from the
  screen (computer keys + MIDI), subpattern attach/edit/detach + macro
  locking, apply/revert, read-only instruments.
- **SC-003**: `npm run mockups:check` green (mockup 11 already regenerated).
