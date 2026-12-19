---
title: "Step editor mockup conformance (Desktop)"
id: 121
slug: "step-editor-mockup-conformance"
status: complete
authors:
  - "kadraman"
created: 2026-12-12
updated: 2026-12-16
issue: "https://github.com/kadraman/beatbax/issues/306"
area: desktop
related:
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/complete/118-visual-groovebox-controls/spec.md"
  - "specs/features/120-pattern-view-relevance/spec.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/"
---

# Feature Specification: Step editor mockup conformance (Desktop)

> **Status: complete** (shipped in #309) (branch `feat/121-step-editor-mockup-conformance`). Opened after manual QA of 118 (2026-12-12): the Pattern
> page step editor works but does not look like the shared Desktop mockups
> that 117's SC-005 made the conformance reference. Desktop app only; FM-1
> device layout is spec'd in the FM-1 repository. The knob bar head (tabs +
> "Writes to …" caption above the knobs, value under each dial) shipped with
> 118 as T074; this spec covers the step editor canvas and chrome.

## Summary

Restyle and restructure the Pattern page step editor to match the shared
Desktop mockups — [03-step-editor-scopes](../../global/mockups/03-step-editor-scopes.html),
[01-sequence-page](../../global/mockups/01-sequence-page.html) and
[vocab.css](../../global/mockups/vocab.css) — so a side-by-side review (117
SC-005) passes: the mockup step-cell vocabulary (channel colour, beat emphasis,
sustain ties, rests, FX chips), the step-number ruler, the FX lane, row labels,
the header with its scope segmented control, and the Together markers.

## Problem

The step editor is functionally complete (117/118: scopes, pages of 16, knob
bar, silence, looping) but renders as a generic grid of dark boxes with the
step number and token stacked inside each cell. Compared with the mockups:

| Element | Mockup (03 / 01 / vocab.css) | Current Pattern page |
|---|---|---|
| Note cell | channel-colour fill with glow; token only | plain dark surface; number + token stacked in text |
| Sustain | 40 % channel colour + horizontal tie bar | `_` token text |
| Rest | centred `·` glyph, no number | `.` token text |
| Beat emphasis | every 4th cell from the row start slightly lighter | none |
| Step numbers | ruler above the first row (1…16, 17…32), aligned with cells | inside every cell |
| FX display | warning-amber chip on the cell (short name, distinct from the channel colour) + **FX lane** under the editable row with full bodies (`vib 3,6`); held effects show one top-slotted tie line per effect | `FX` / `INS` corner buttons that open dialogs; no lane |
| Row label | left column: channel chip + pattern name + sub-caption (`editable`, `32 steps, cut by window`) | none in Alone |
| Header | channel chip + `lead_a · 16 steps · bar 4 on Pulse 1 · linked ×4`, scope segmented control | dropdown + chips + two buttons |
| Together | other channels desaturated, `↻` loop-restart markers | slice matrix with run-start border marks and `End` text — different vocabulary |
| Resize handle | pill on the top border, centred | full-width 5px strip |

The gaps are visual and structural; every write path (105 setEffect, 118 knob
bar, undo, gating) stays as shipped.

## User scenarios

### User Story 1 — Cells read like the mockups (Priority: P1)

**Why this priority**: the cell is the vocabulary every surface shares
(ui-vocabulary); it is the single biggest reason the editor "looks nothing
like the mockups".

**Independent test**: open a 16-step pattern with notes, sustains, rests and
an effect, and compare the editor side by side with mockup 03: same fill,
tie, rest, emphasis, selection and FX treatment, with step numbers on a ruler
instead of inside cells.

**Acceptance scenarios**:

1. **Given** a note cell, **When** rendered, **Then** it is filled with the
   channel's fixed colour (FR-014 source) and shows only the note token; the
   step number is not inside the cell.
2. **Given** a sustain cell, **When** rendered, **Then** it is dimmed channel
   colour with a horizontal tie bar; a rest shows a centred `·` only.
3. **Given** a row, **When** rendered, **Then** every 4th cell from the row
   start has the beat-emphasis background; the ruler above the first row shows
   1-based step numbers aligned with the cells.
4. **Given** an all-rest pattern, **When** rendered, **Then** the cells keep
   the silence hatch treatment (118 T050) in the new vocabulary.
5. **Given** the selected or playing cell, **When** rendered, **Then** the
   white selection outline and the playing highlight (brightness lift + soft
   glow in the cell's own channel colour, eased by a short transition) read at
   least as clearly as before, and stay distinguishable when several channels
   play at the same time.

### User Story 2 — Editor chrome matches the mockups (Priority: P1)

**Independent test**: the header shows channel chip, pattern name and summary
(`pattern · N steps · placement · linked ×N`), a scope segmented control, and
the rows carry channel labels; the FX lane under the editable row shows this
pattern's note effects as read-only chips.

**Acceptance scenarios**:

1. **Given** the header, **When** rendered, **Then** it reads as a title line
   (channel chip + pattern name + muted summary) with the pattern picker, and
   the scope control is a segmented *Alone | Together* control (ghosts stay
   removed, 120 decision 1).
2. **Given** the editable row, **When** rendered, **Then** a label column
   shows the channel chip; the pattern name and `editable` state appear once in
   the header title line (and the label's tooltip), not repeated per row.
3. **Given** a step with effects, **When** rendered, **Then** the cell shows
   the effect chip and the FX lane repeats the full bodies (`vib 3,6`)
   read-only; clicking either still opens the Effects dialog.
4. **Given** cell size zoom or the wrap/scroll setting (118 T072), **When**
   changed, **Then** the ruler, lane and labels stay aligned with the cells.

### User Story 3 — Together matches the same vocabulary (Priority: P2)

**Independent test**: switch to Together over a window with 16-, 32- and
4-step patterns: other channels render desaturated with the same cell
treatment, and each repeat pass after the first is hatched with a `↻`
restart marker where the row starts again. (QA 2026-12-16: the `continues
N more` marker for window-cut patterns was removed — low value next to the
16-step page wrap; the `End` tail stays for channels that stop.)

**Acceptance scenarios**:

1. **Given** Together, **When** rendered, **Then** rows use the same cell
   classes as Alone, desaturated for read-only channels; the selected
   (editing) row's label is washed in its channel colour at full strength while
   the other row labels dim, and when the pattern is tethered to a Pattern Grid
   block, that block's row is marked as selected even before a cell is picked.
2. **Given** a shorter pattern repeating inside the window, **When** rendered,
   **Then** repeat passes are hatched and a `↻` marker sits where each pass
   starts (the 113 window and repeat-pass rule from 117 FR-011 stays).
3. **Given** a pattern longer than the window, **When** rendered, **Then** the
   window simply wraps to the next 16-step page; no cut marker is shown, and
   the `End` treatment stays for channels that stop.
4. **Given** Together with a picked cell, **When** the user clicks another
   channel's row, **Then** that row becomes the editable row in place — the
   FX and INST lanes render directly beneath it inside the matrix — and the
   previously edited row collapses back to read-only; the step row is NOT
   duplicated in a separate editor below the matrix (mockup 03: the selected
   row carries the `selected · editable` treatment, other rows `click row to
   edit`).
5. **Given** Together over a pattern with effects and an instrument marker,
   **When** rendered, **Then** matrix cells show the FX corner chip only on the
   effect's head step and the INS corner chip only on the instrument marker's
   head step — the same tags Alone cells carry — while held steps stay untagged.

## Requirements

### Functional requirements

- **FR-001**: Step cells MUST use one CSS class vocabulary modelled on
  `vocab.css` (`.cell.on`, `.sus`, `.rest`, beat emphasis, `.selected`,
  silence, playhead, FX/INS chips), coloured by the single per-chip channel
  colour source (FR-014), in dark and light themes.
- **FR-002**: Step numbers MUST move to a ruler above the first row, aligned
  with the cell columns; cells MUST NOT repeat the number inside them.
- **FR-003**: The editable pattern's steps MUST carry a row label column
  with the channel chip (the pattern name and state stay in the header title
  line and in the label's tooltip — not repeated in the row), an FX lane
  that lists the note effects of the pattern read-only (117 decision 9), and
  an INST lane that shows the instrument in force on each step (a temporary
  `inst(name,N)` shows `name×N` on its head step and a top-slotted tie line on
  held steps), all aligned with the cells. Lane colours are semantic and
  distinct from the channel palette: FX = status-warning (amber), INST =
  status-success (green).
- **FR-004**: The header MUST read as the mockup title line — channel chip,
  pattern name, muted summary (steps, placement, linked ×N) — and the scope
  control MUST be a segmented Alone | Together control. The header is a
  two-row strip at mockup control heights: a title row (identity, scope,
  context/status chips) and an action row (new/play/audition/zoom), matching
  the mockups' two-row topbar rather than one cramped wrapped row (T025).
- **FR-005**: Together MUST reuse the same cell vocabulary for other channels,
  desaturated, with `↻` restart markers on repeat passes; window-cut patterns
  show no marker (removed in QA 2026-12-16 — the page wrap already shows the
  continuation); editing rules MUST stay exactly as 117 FR-011
  (first pass of the selected pattern only). Matrix cells MUST also carry the
  same head-step corner tags as Alone cells: an FX chip on the step where the
  cell's effects start and an INS chip on the step where the instrument marker
  starts (held steps carry no tag — the editable row's lanes show the ties).
- **FR-006**: The resize handle MUST render as the mockup's centred pill on
  the top border, keeping the FR-010 height rules (as amended by T027: one
  height shared by both edit scopes, so scope flips never resize the panel)
  and keyboard resize. The
  dragged height MUST pin the mount host (`#bb-tracker-panel-host`, class
  `bb-tracker-host--fixed`) rather than only the panel root — in Visual mode
  the host is flex-sized (`flex: 1 1 45% !important`), so sizing the panel alone
  would leave the visible separator unmoved.
- **FR-007**: All behaviour (writes, undo, gating, prompts, looping,
  auto-follow, silence) MUST be unchanged; this feature MUST NOT touch the
  `.bax` write paths.
- **FR-009**: Blocking prompts and status messages in the step editor (make-unique
  vs edit-all, expand-repeated, repeat-pass options, status/error notices) MUST
  render as modal dialogs on the shared `TrackerDialogFrame` portal (backdrop,
  focus trap, Escape close — mockup 15 overlay convention), not as inline bars
  inside the panel; all `aria-label`/`data-testid` hooks stay stable (T028).
- **FR-008**: The step editor MUST keep exactly **16 columns per page at every
  width** (1024–1920 and beyond); the column count MUST NOT change with screen
  width — 16 steps = one bar at the default 4 steps/bar, wrapped rows stay
  bar-aligned, and the FM-1 shares the same page (117 decision: desktop wraps,
  FM-1 pages). Cell *size* SHOULD scale with available workspace width
  (extending the Pattern Grid `Zoom: Auto` rule of 100 to the step editor) up
  to a readability cap, so wide windows show larger cells instead of dead
  space; the shipped captures use 32/46 px cells at the 1024/1280/1920
  breakpoints. For patterns longer than 16 steps, the ruler MUST mark the
  wrapped page break (bar label or gap at step 17), not number 1–32 straight
  across the wrap.

### Non-goals

- No new edit scopes: Ghosts stay removed (120 decision 1).
- No SOUND/SWEEP knob pages (118 audit decision; the *Edit instrument →*
  action stays).
- No FM-1 work; shared vocabulary means shared semantics, not identical
  pixels (117 decision 18).
- No change to the Pattern Grid (sequence page) or mixer.

## Success criteria

- **SC-001**: A side-by-side review of the Pattern page against mockup 03 and
  the sequence-page step editor against mockup 01 passes the way 117 SC-005
  intended; the QA checklist records it.
- **SC-002**: The channel-colour conformance tests (118 T044) extend to the
  step-editor cells; jsdom tests assert the cell classes, ruler, FX lane,
  labels and markers instead of inline styles.
- **SC-003**: All existing desktop and app-core tests pass; e2e
  `editing-mode.spec.ts` selectors keep working.

## Assumptions

- The note-entry palette row (Oct, notes, Rest/Sustain, Effects, Instrument)
  is not in the mockups; it stays functional and is restyled only as needed to
  sit under the new rows (see open questions).
- `data-step-page`, `data-testid` hooks and the knob bar structure shipped in
  118 remain the test surface.

## Open questions

1. Palette row: keep always visible under the rows, or collapse behind a
   toggle when the on-screen keyboard/piano (013) lands?
2. Should the Together header expose the capped **Cycle** window (117 FR-011)
   as the mockup's `Window: block | Cycle` segmented control, or keep the
   current block-only window?
3. Should the knob bar add the mockup's *selected cell* line
   (`selected: step 7 of lead_a`), given the target caption already says
   `Writes to this note (step 7, G5)`?

## References

- Mockups: [03-step-editor-scopes](../../global/mockups/03-step-editor-scopes.html),
  [01-sequence-page](../../global/mockups/01-sequence-page.html),
  [06-knob-bar](../../global/mockups/06-knob-bar.html),
  [vocab.css](../../global/mockups/vocab.css)
- Shipped behaviour: [117](../../complete/117-visual-composition-workspace/spec.md)
  (FR-010/011/013, SC-005), [118](../../complete/118-visual-groovebox-controls/)
- [ui-vocabulary.md](../../global/ui-vocabulary.md) — step cell, channel colours, knob bar
