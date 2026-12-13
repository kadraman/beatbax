# Implementation Plan: Visual composition workspace

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-07 | **Branch**: `feat/117-visual-composition-workspace`

## Summary

Rebuild Desktop Visual Mode (116) around shared pages (Song, Sequence, Pattern, Instrument, Mix), a left bank drawer, drag-and-drop arranging with a context menu, a resizable step editor with Alone / Alone with ghosts / Together scopes and loops that pick up edits, a contextual four-knob bar, and silence styling. Every gesture is a text edit through existing writeback helpers; nothing new reaches the language, AST, ISM or scheduler. The shared desktop / FM-1 vocabulary is written to `specs/global/ui-vocabulary.md`. Decisions and their evidence are in [research.md](research.md).

## Constitution Check

GATE: complete before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — no new `.bax` syntax (FR-002). The one undocumented behaviour relied on (a `seq` item naming another `seq`) is documented in `specs/global/language.md` and the grammar doc first (FR-017, T003).
- [x] AST / ISM / scheduler / expansion impact identified — none. Writes go through text writeback and a normal parse; window looping reuses the existing resolve-and-play path.
- [x] Plugins remain isolated; core does not gain plugin dependencies — knob labels and ranges come from the chip editor schema (103) exposed by each chip plugin; desktop and app-core never import a plugin.
- [x] Determinism and compatibility preserved — each gesture produces one deterministic text edit; Code Mode, web-lite and exports unchanged (FR-016, SC-006).
- [x] Tests planned for new behavior — per phase in [tasks.md](tasks.md).

## Implementation Plan

### App-core (`packages/app-core`)

1. **Arrangement writeback** — extend [`sequence-editor-writeback.ts`](../../../packages/app-core/src/editor/sequence-editor-writeback.ts) with source-backed insert-at-index, move-to-index, replace and contiguous group-into-sequence operations. Add compound cross-lane transfer so remove + insert is one deterministic source edit and one undo. Resolve authored `SequenceItem` identities rather than confusing flattened nested-sequence leaf indices. Extend [`section-form-writeback.ts`](../../../packages/app-core/src/editor/section-form-writeback.ts) with create / rename section, drop item into role, and form insert / reorder. All reuse 113 helpers where they fit and preserve item modifiers and Beginner `use` form.
2. **Bank and definition models** — pure helpers listing patterns and sequences with recursive usage counts, Unused flags, generated `<section>_<role>` sequences (read-only), and an all-rest silence flag per pattern. Add reusable create / duplicate / rename / delete definition writebacks; used deletion explicitly removes references only after confirmation and refuses invalid empty lists.
3. **Together window model** — extend the 113 All Channels slice model with continues markers, loop-restart markers, an optional Cycle window (lowest common multiple, capped at 64 steps with fallback warning) and an editable mask (first pass of the selected pattern only).
4. **Knob bar model** — maps a selection (note, pattern, instrument) to knob pages from the US6 table, with labels and ranges taken from the chip editor schema. Effect writes go through the 105 `setEffect` command with a "this note / all ×N" decision for named effects; instrument writes use [`instrument-editor-writeback.ts`](../../../packages/app-core/src/editor/instrument-editor-writeback.ts) and honour the Instrument Editor Live / Apply state (099).
5. **Window loop that picks up edits** — pattern loops already re-parse per pass in [`codelens-preview.ts`](../../../packages/app-core/src/editor/codelens-preview.ts). Add the same per-pass re-resolve for "Everything in the window" loops, independent of transport Live, so FR-012 holds for Pattern Grid ranges (today they replay a snapshot via [`playback-manager.ts`](../../../packages/app-core/src/playback/playback-manager.ts)).

### Desktop (`apps/desktop/src/renderer/src`)

1. **Pages and layout** — page switcher (Song, Sequence, Pattern, Instrument, Mix) in Visual Mode, remembered per song using the existing document-path storage. Sequence and Pattern host the existing grid/tracker; Instrument is a true page sharing 103/099 state while Code keeps the modal; Mix hosts the existing mixer. Update the 116 availability rules in [`desktop-workspace.ts`](../../../apps/desktop/src/renderer/src/lib/desktop-workspace.ts) and [`panels-menu.ts`](../../../apps/desktop/src/renderer/src/components/shell/panels-menu.ts).
2. **Bank drawer** — new `components/panels/DesktopBankDrawer.tsx` replacing the Pattern Bank strip; push at 1280 px and wider, overlay below that closes after a drop.
3. **Pattern Grid** — in [`DesktopPatternGrid.tsx`](../../../apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx): drag sources and targets with insertion markers and refusal, context menu replacing block text buttons, silence styling, auto-follow (scroll only, setting in [`general.tsx`](../../../apps/desktop/src/renderer/src/components/settings/general.tsx)).
4. **Song page** — section buttons, role lanes accepting drops, form editing, and the no-sections explanation for classic songs.
5. **Step editor** — in [`DesktopTrackerPanel.tsx`](../../../apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx): height resize remembered per mode, scope switcher, markers, 16-cell pages, play This pattern / Everything in the window; window looping via [`section-focus-controller.ts`](../../../apps/desktop/src/renderer/src/lib/section-focus-controller.ts).
6. **Knob bar** — new `components/panels/DesktopKnobBar.tsx` attached to the step editor (not a separate row), drag and keyboard input, detents, one undo per completed drag.
7. **Channel colours** — one per-chip colour and number source used by grid, step editor, mixer ([`DesktopChannelMixer.tsx`](../../../apps/desktop/src/renderer/src/components/panels/DesktopChannelMixer.tsx)) and visualizer.
8. **Shortcuts** — Visual-Mode-scoped bindings in [`register-shortcuts.ts`](../../../apps/desktop/src/renderer/src/lib/register-shortcuts.ts) and [`pattern-grid-shortcuts.ts`](../../../apps/desktop/src/renderer/src/lib/pattern-grid-shortcuts.ts), avoiding the keys listed in FR-006.

### Phase order

```mermaid
flowchart LR
  P0[Contracts_vocabulary_shortcuts] --> P1[Pages_selection_writeback_bank_models]
  P1 --> P2[Sequence_page_drawer_drag_menu]
  P2 --> P3[Song_page_sections]
  P1 --> P4[Step_editor_scopes_and_loop]
  P4 --> P5[Knob_bar_shared_instrument_draft]
  P2 --> P6[Silence_autofollow_overlays]
  P3 --> P7[Docs_QA_ship]
  P5 --> P7
  P6 --> P7
```

### Dependencies

- 116 Visual / Code modes — complete
- 113 arranger writeback and All Channels slice — complete
- 105 tracker and `setEffect` — complete
- 087 / 014 combination preview, seek and loop — complete
- 099 / 103 Instrument Editor Live / Apply and chip editor schema — complete

## Risks

- **Window loop picking up edits** — re-resolving each pass must not glitch audio or drop the loop; fall back to replaying from the next pass boundary.
- **Drag accessibility** — every drag needs a keyboard and context-menu path (FR-006); test without a pointer.
- **Layout at 1024 px** — vertical space is scarce; the drawer overlays, the knob bar attaches to the step editor, and the mixer collapses to its VU strip.
- **Cross-repo drift** — the FM-1 repo links to `specs/global/ui-vocabulary.md` rather than copying it. FM-1 feature 012 owns the amended firmware screens; 117 validates only current primitives and static mockups.
- **Definition and cross-lane edits** — nested item identity, reference rewrites and compound source edits must be validated before any drag UI uses them.
- **Instrument draft ownership** — the Visual Instrument page and knob bar share the 103/099 draft session rather than maintaining competing component-local drafts.

## Testing Strategy

- **Unit (app-core)**: arrangement writeback (insert, move, replace, group, cycle refusal, modifier preservation, `use` form), section / form writeback, bank model (usage, generated sequences, silence flag for all-rest only), Together window (markers, Cycle cap, editable mask), knob bar mapping per chip and write targets.
- **Integration (desktop)**: drag and keyboard equivalents produce identical text and one undo each; loop picks up an edit on the next pass with Live off; instrument knobs respect Live off; auto-follow scrolls without zoom change.
- **Regression**: existing Code Mode, web-lite and export suites unchanged. Run `npm test`, `npm -w @beatbax/web-ui test` separately (the root script excludes web-lite), Desktop typecheck/build, and Desktop Playwright coverage.
- **Manual QA**: add a 117 checklist under `docs/qa/` for 1024 / 1280 / 1920 layouts, keyboard-only and pointer-only arranging, AltGr, light/dark themes, 3+ channel chips, undo, and audible next-pass looping. The current-firmware emulator check is T001a (Song screen: character rows, yellow full-row cursor, K1–K4 text rows). Amended FM-1 screens and hardware sign-off belong to FM-1 feature 012.
