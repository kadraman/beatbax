# Plan: Visual groovebox controls (118)

Continuation of [117](../../complete/117-visual-composition-workspace/plan.md) — slice 3 of [#287](https://github.com/kadraman/beatbax/issues/287). 117's plan holds the shared architecture (pages/layout, bank drawer, Pattern Grid, Song page, shortcuts); this plan only sequences the remaining work. All 117 invariants apply (one undoable source edit per gesture + immediate parse; no plugin imports from core; no language changes).

## Phase order

```mermaid
flowchart LR
  A[Step editor pages + next-pass looping T033-T035] --> B[Knob bar + channel colours T041-T045]
  A --> C[Silence + auto-follow T050-T051]
  B --> D[Docs QA ship T060-T063]
  C --> D
```

Rationale: looping (FR-012) is the riskiest audio behaviour and unblocks the step-editor QA checklist; the knob bar builds on the finished step editor and scope switcher (117 T030/T032); silence/auto-follow touch the grid and banks only; docs/QA/ship last.

## Work items

1. **Step cells in pages of 16 + looping** — `DesktopTrackerPanel.tsx` (16-cell pages/rows), `section-focus-controller.ts` and `playback-manager.ts` for per-pass re-resolve of "Everything in the window" loops independent of transport Live, with fallback to the next pass boundary so audio never glitches or drops the loop (117 plan risk register).
2. **Knob bar** — new `components/panels/DesktopKnobBar.tsx` attached to the step editor, driven by the 117 T040 app-core knob model; effect writes via the 105 `setEffect` path with the named-effect prompt; instrument writes via `instrument-editor-writeback.ts` honouring 099 Live/Apply; one shared instrument draft session across the Visual Instrument page, the 103 modal and the knob bar (T043a).
3. **Channel colours** — conformance tests against the single `@beatbax/ui-tokens/channel-meta` source on grid, step editor, mixer, visualizer (T044).
4. **Overlays** — Visualizer, Help, Copilot as Visual overlays/on demand (T045).
5. **Silence + auto-follow** — all-rest styling (dim + hatch + length) on grid/banks/step editor via the 117 T010 silence flag; auto-follow default on, scroll only, setting in `components/settings/general.tsx` (T050/T051).
6. **Docs, QA, ship** — user docs, `docs/qa/visual-composition-workspace.md`, amendment notes to 105/113/116, STATUS.md update, move this folder to `specs/complete/` on ship (T060–T063).

## Constitution check

- `.bax` remains the only durable model; every gesture one undoable edit + parse — yes, all writebacks are source-backed app-core functions.
- No new syntax; no AST/ISM/scheduler changes — looping re-resolves through the existing parse path only.
- Core never imports a chip plugin; knob labels come from the chip editor schema — per 117 plan.
- Determinism: looping fallback replays from the next pass boundary, so behaviour is deterministic per pass.

## Tests

- Unit (app-core): silence flag consumers, window-loop re-resolve helpers, knob write targets per chip.
- Integration (desktop): loop picks up an edit on the next pass with Live off; knob drag = one undo; auto-follow never fights manual scroll; silence rendering selectable.
- Manual QA: `docs/qa/visual-composition-workspace.md` (1024/1280/1920 px, keyboard-only and pointer-only, AltGr, themes, 3+ channel chips, undo, audible next-pass looping).
