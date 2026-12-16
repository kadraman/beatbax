# Visual composition workspace — QA checklist (specs 117 + 118)

Manual QA for the Desktop Visual Mode workspace: pages, bank drawer, drag & drop, edit scopes, knob bar, silence, auto-follow, overlays and looping. Automated coverage lives in `apps/desktop/tests/` (`desktop-knob-bar`, `desktop-pattern-grid-*`, `desktop-tracker-*`, `channel-color-conformance`, `instrument-session`) and `apps/desktop/tests/e2e/editing-mode.spec.ts`.

**Result values:** `Pass` | `Fail` | `Skip` | `_` (not run)

## Responsive layouts

| Check | Result | Notes |
|-------|--------|-------|
| Narrow window (~800px): grid + step editor stack, knob bar wraps without overlap | _ | |
| Knob bar stays visible as the pattern grows past one row — only the cells scroll, the panel never does | _ | T071 |
| Auto knob placement: beside the steps from 1100px of editor width up, below on narrower ones (Settings → Step editor → Knob bar) | _ | T071 |
| Step cells: Rows of 16 wraps at every bar; One row scrolls sideways and stays on one line | _ | T072 |
| Wide window: Together window caps at 64 steps, Window buttons still play the full block | _ | FR-011 |
| Step editor resize handle and keyboard resize keep cells readable | _ | T030 |
| Zoom (cell size SM/MD/LG, fit) keeps rows of 16 aligned | _ | T033 |
| Side-by-side with mockup 03 Alone panel: cell vocabulary (note fill, sustain tie, rest ·, beat emphasis, silence hatch), ruler numbers, FX lane (spec 121 SC-001) | _ | 121 T010–T013 |
| Side-by-side with mockup 03 header + mockup 01 step editor: title line, segmented Alone \| Together, row labels, centred-pill resize handle | _ | 121 T020–T024 |
| Side-by-side with mockup 03 Together panel: desaturated read-only rows, ↻ restart markers on repeat passes; cells fill their track at SM/MD/LG zoom, sustain tie lines stay inside cells, no cut marker | _ | 121 T030–T032 |

## Keyboard / pointer-only use

| Check | Result | Notes |
|-------|--------|-------|
| Every block action reachable by keyboard (Enter/Space select, context menu keys) | _ | 113 FR-005 pointer-only equivalents |
| Bank drawer items insert without drag (click-to-edit, + append) | _ | |
| Knob bar fully operable by keyboard (arrows, PageUp/Down, Shift fine) | _ | US6 |
| Knob bar head: tabs + "Writes to …" caption above the knobs, value under each dial; switching pages does not shift the knob row (mockup 06) | _ | T074 |
| Overlay panels closable by keyboard (Close button focusable, Esc where wired) | _ | T045 |
| AltGr / non-US layouts: F4, Ctrl+1…5 work; no layout-dependent keys in the knob bar | _ | 116 |

## Themes and chips

| Check | Result | Notes |
|-------|--------|-------|
| Light and dark themes: silence hatch, knob bar, overlays readable | _ | |
| gameboy / nes / genesis: channel colours and labels come from the single per-chip source on grid, song page, Together matrix, mixer, visualizer | _ | FR-014 / T044 conformance tests |
| Chips with more channels than the palette fall back to labelled `Ch N` | _ | |

## Undo and editing

| Check | Result | Notes |
|-------|--------|-------|
| One knob drag = one undo; keypress = one undo; Apply on instrument knobs = one undo | _ | US6 |
| Length knob: growing pushes later cells right; shrinking with Shrink = Rests leaves rests (length unchanged), with Delete removes the cells (pattern shortens); instrument markers after the note keep pointing at their cells | _ | T070 |
| Shared pattern edit prompts Make unique / Edit all ×N; Clone Unique retargets selection | _ | 113 |
| Named-effect knob prompt This note only / All ×N; All ×N edits the `effect` line once | _ | T042 |
| Instrument knob with Live off stays a draft until Apply; with Live on commits immediately | _ | 099 / T043 |
| Pattern length knob: growing appends rests; shrinking asks before dropping steps | _ | |

## Audio / looping

| Check | Result | Notes |
|-------|--------|-------|
| This pattern / Window once + loop start and stop from their buttons; Stop registers in one click | _ | FR-012, slice stop fixes |
| Loop (window) picks up an edit on the next pass with Live off; audio never drops the loop | _ | T034/T035 |
| Transport Loop + slice Loop exclusivity: stopping one does not require toggling the other | _ | |
| Silence patterns play nothing but stay selectable; sustain-only patterns sound | _ | FR-009 / T050 |

## Overlays (Visual Mode)

| Check | Result | Notes |
|-------|--------|-------|
| Ctrl/Cmd+Shift+V, Shift+F1, Alt+Shift+I open Visualizer / Help / Copilot as overlays without leaving Visual | _ | T045 e2e |
| Close button and re-pressing the shortcut dismiss; switching to Code returns panels to the side pane | _ | |
| Output / Problems still switch to Code Mode | _ | |
