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

## Sequence page chrome (spec 126, SC-001)

Side-by-side vs `specs/global/mockups/png/01-sequence-page-*.png` and `04-*.png` at 1024 and 1920, both themes.

| Check | Result | Notes |
|-------|--------|-------|
| Grid-tools row above the ruler: Banks toggle, "Patterns within the selected sequence" label, Follow chip (lit when on), Zoom chip showing the current mode + −/Auto/Fit/+ steppers | _ | 126 FR-008, mockup 01 callout 2/6 |
| Follow chip toggles the existing auto-follow setting and reflects it (lit state) | _ | 126 FR-008 / SC-004 |
| Zoom chip presents the relocated zoom toolbar; Ctrl/Cmd+scroll wheel zoom still works | _ | 126 FR-008, decision 6 |
| "Opened from Song" context bar: tag + section › role › trail + sequence name + ← Song return button; hidden when no context | _ | 126 FR-007, mockup 01 |
| Bank drawer (Sequence page): patterns only, search field, used ×N / Unused / silence tags, note mini-strips, pinned/closes-after-drop hint | _ | 126 FR-007 / T012, mockup 01 |
| Bank drawer at 1024px: overlay mode with scrim, Escape close, focus return to Banks toggle, closes after a drop | _ | 126 T012 |
| Right-click context menu per mockup 04: separators grouping edit/move/duplicate/insert-replace/clipboard/delete, shortcut column, danger Delete, provisional-shortcuts footer | _ | 126 FR-003 / T020 |
| Context menu Copy / Paste after entries call the existing clipboard path (Ctrl+C / Ctrl+V) | _ | 126 T020, decision 10 |
| Refused drop on a read-only (cat()/alias) lane: refuse outline + reason tooltip with Go to code action | _ | 126 FR-002 / T021, mockup 04 panel 4 |
| Copy-drag (Ctrl/Option): "linked copy" tooltip per mockup 04 panel 3 | _ | 126 FR-002 / T021 |
| Editing contract holds: one undoable .bax edit per block action (menu + keyboard); 64-step cap notice intact; auto-focus tether on selection | _ | 126 US3 / SC-002 |

### Mockup-04 menu gap notes (spec 126 decision 10)

- **"Group into sequence"** — not applicable on the Sequence page (blocks here already live inside a sequence; the action lives on Song for grouping patterns into a wrapper). Not implemented.
- **"Swap with next"** — gap: move left/right already cover reordering. Follow-up only if QA asks.

## Song page chrome (spec 133, SC-001)

Side-by-side vs `specs/global/mockups/png/02-song-page-*.png` at 1024/1280/1920, both themes.

| Check | Result | Notes |
|-------|--------|-------|
| Song metadata panel: heading + Name / Artist / Tags row + full-length wrapping Description from `ast.metadata`; empty values when absent | _ | 133 T012, mockup 02 |
| Song Settings summary below metadata: Tempo, Steps per bar, Scale, Chip; Region only for NES/SMS (Game Boy shows none) | _ | 133 T012, `nes-region` / `sms-region` examples |
| Sections row: `secbtn` vocabulary, `.on` selected outline, `.add` dashed "+ New section"; arrow-key navigation, right-click rename/delete | _ | 133 T011, mockup 02 |
| Form row: `.f` chips, `.on` current section; drag to reorder, right-click duplicate/remove | _ | 133 T011, mockup 02 |
| Vertical channel list (decision 14): one row per hardware channel for the chip — channel number chip (`--bb-channel`), hardware name + capability description, bound role tag, and pattern chips for the whole song in playback order (139 FR-007, supersedes the per-section display) | _ | 133 decision 14, 139 FR-007, mockup 02 |
| Instrument dropdown on every channel row: "— none —" plus all defined instruments; changing it writes `channel N => inst X` (the one approved Song-page write path); unbound channels shown greyed out | _ | 133 decision 14 |
| Pattern chips are navigation-only: click opens the Sequence page (seq items) or Pattern page (pat items); no item-level editing on the Song page (no item chips, context menu, keyboard moves, drag reorder, group-into-sequence) | _ | 133 decisions 5, 14 |
| Classic empty state: info notice panel with explanation + Create first section button (117 US2.7 scaffold unchanged) | _ | 133 T011, mockup 02 `classic-empty` |
| No bank drawer on the Song page: `bankFocusForPage('song')` returns `'none'`; the drawer serves the Sequence and Pattern pages only | _ | 133 decision 7 |
| No drop-assign on the Song page (assign-on-drop reverted): dropping patterns/sequences creates no wrappers and assigns nothing; item-level arrangement editing lives exclusively on the Sequence page | _ | 133 decision 4 |
| Sequence navigation (pattern chip) → Sequence page opens with "Opened from Song" context bar (section › role › sequence); ← Song returns with the same section selected | _ | 133 T015, US2 |
| "Song text" preview block removed (not in mockup 02; same text visible in Code mode) | _ | 133 T010 |
| Playback indication (spec 139): while playing, the playing section button, current form chip, and sounding pattern chip are highlighted — occurrence-exact (only the sounding occurrence of a repeated pattern), strong solid-fill style; each sounding channel row shows the current instrument label (clears on stop); follows playback, respects auto-follow and reduced motion | _ | 139 FR-007..FR-010, T060 manual QA signed off 2026-12-31 (both themes, 1024/1280/1920, slice playback, parse-error-during-playback) |

### Mockup-02 gap notes (spec 133 decisions)

- **Wrap in sequence** (117 US2.4) — not implemented; gap-noted for a follow-up functional spec (decision 4).
- **Sequence-page section-role drops** (127 FR-005) — still insert at gap, not assign; coordination follow-up (decision 4).
- **Drawer-head "+ New" / "Group into sequence"** — no existing write path; QA gap notes only (plan decision 9).
- **Edit metadata / Edit settings buttons + in-place forms** — land in 124/132 (decision 6); `metadata-edit` / `settings-edit` capture states pending.
- **One-click classic-song convert to sections/form** — spec 137 (decision 1).
- **Channel-instrument picker on role card** — superseded by decision 14: the vertical channel list ships an instrument dropdown on every channel row (writes `channel N => inst X`); the earlier read-only label (decision 3) is no longer the shipped design.

## Parse-error surfacing (spec 135, SC-001)

Automated coverage: `apps/desktop/tests/desktop-parse-error-surfacing.test.ts` (chip, banner, cycling, message link, slot, Song-page write-back, mode division, retired strings). The rows below are the manual SC-001 scenario. Manual QA run 2027-01-01; findings were resolved as the Phase 4 amendment (T040–T044).

| Check | Result | Notes |
|-------|--------|-------|
| Introduce a syntax error in Code mode: the app-bar chip (transport row, next to the page switcher) shows the error count in Visual mode; in Code mode the chip is hidden (Monaco markers + Problems panel + status bar cover it) | _ | 135 FR-001, amendment decision 5 |
| Song, Sequence, Pattern, Instrument and Mix each show the same shared banner (top of the Visual workspace) naming the current error `line:col — message` plus "Edits are paused until the text parses." | _ | 135 FR-002/FR-003 |
| Clicking the banner message (or the chip) switches to Code mode, cursors at that error and focuses the editor — the jump is deferred past the mode switch's layout pass (the editor pane is display:none in Visual mode) | _ | 135 amendment 2027-01-01 decision 1 |
| With several errors the banner shows `N of M` with prev/next arrows before the message (disabled at the first/last error, no wrap-around); each error's message links to its own location; stepping resets to the first error on the next failure | _ | 135 amendment decisions 2–3 |
| Dismissing the banner hides it; the next parse failure shows it again | _ | 135 spec summary |
| Fixing the text clears the chip and the banner — no stale error state | _ | 135 FR-004 |
| A song that parses but fails validation (`valid:false`) shows the same chip + banner with the first validation error | _ | 135 decision 4 |
| In Visual mode the status-bar error button is hidden (the chip + banner carry errors); the warning button stays — warnings never surface in the Visual banner | _ | 135 amendment decisions 4–5 |
| In Visual mode the status bar does not show the parse-status text ("Parse error"/"Parsing...") and clears a stale one on mode switch; the `0:00` next to it is the playback time (spec 125), not error-related | _ | 135 second-review decision 4 |
| Visual edits stay blocked while the text is broken (previous-match gates unchanged); the old per-page strings ("Song has errors" lane note, "Could not read the song." notice) no longer appear | _ | 135 FR-003, T021/T022 |
