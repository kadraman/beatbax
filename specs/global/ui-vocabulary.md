# Shared visual composition vocabulary

This is the shared contract for BeatBax Desktop Visual Mode and M-VAVE FM-1 composition screens. It standardizes **meaning and behaviour**, not identical pixels on unlike displays. `.bax` text remains the song model; this document adds no language syntax.

Feature 117 owns the Desktop implementation. FM-1 feature 012 owns the corresponding firmware amendments and validation. Until that FM-1 feature ships, the current firmware order and screens remain the behaviour implemented in the FM-1 repository.

## Pages

The primary pages, in order, are:

1. **Song** — sections, roles, and form.
2. **Sequence** — patterns on channel lanes.
3. **Pattern** — step cells, edit scope, and contextual parameters.
4. **Instrument** — instrument sound settings.
5. **Mix** — channel monitoring, chip-dependent gain, and Master Output.

“Page” is distinct from Desktop's Visual / Code **editing mode**. FM-1 `SEQ` advances through this order. Desktop remembers the last page per document. Detail pages such as Envelope, Vibrato, Effects, Arpeggio, and Settings do not change the primary order.

## Channel identity

Channel numbers are one-based everywhere. Every lane, step row, mixer strip, ghost row, and visualizer uses the same channel number and hue for the active chip. Labels may be longer on Desktop.

### Desktop values

These are the canonical values from `packages/ui-tokens/src/channel-meta.ts`; consumers must use that module rather than copying these values into components.

| Chip | Channel labels and colours, in channel order |
|------|-----------------------------------------------|
| Game Boy (`gameboy`, `gb`, `dmg`) | Pulse 1 `#569cd6`; Pulse 2 `#9cdcfe`; Wave `#4ec9b0`; Noise `#ce9178` |
| NES | Pulse 1 `#569cd6`; Pulse 2 `#9cdcfe`; Triangle `#4ec9b0`; Noise `#ce9178`; DMC `#dcdcaa` |
| SID | Voice 1 `#569cd6`; Voice 2 `#9cdcfe`; Voice 3 `#4ec9b0` |
| Genesis | FM 1–6 `#569cd6`, `#9cdcfe`, `#4ec9b0`, `#ce9178`, `#dcdcaa`, `#c586c0`; PSG 1 `#6a9955`; PSG 2 `#f44747`; PSG 3 `#b5cea8`; Noise `#4fc1ff` |
| SNES | Ch 1–8 `#569cd6`, `#9cdcfe`, `#4ec9b0`, `#ce9178`, `#dcdcaa`, `#c586c0`, `#6a9955`, `#f44747` |
| Other / future chips | `Ch N`, using the deterministic fallback palette in `channel-meta.ts` |

### FM-1 Game Boy mapping

FM-1 uses a small RGB565 palette. The semantic hue is shared; the literal colour value is platform-specific.

| Channel | Identity | Desktop | FM-1 palette value |
|---------|----------|---------|--------------------|
| 1 | Pulse 1 / blue | `#569cd6` | Blue `0x001F` |
| 2 | Pulse 2 / cyan | `#9cdcfe` | Cyan `0x07FF` |
| 3 | Wave / green-teal | `#4ec9b0` | Green `0x07E0` |
| 4 | Noise / orange | `#ce9178` | Orange `0xFD20` |

Other FM-1 chips require their own feature spec and must define an explicit palette mapping before adding channels. White `0xFFFF` is selection/text, grey is secondary text, yellow `0xFFE0` is cursor/toast, red `0xF800` is muted/error, and magenta `0xF81F` is available for later channel mappings.

## Step cell

A step cell represents one sixteenth-note position in the authored pattern projection. Cells are presented in pages or wrapped rows of **16**, or as **one row that scrolls sideways** (Desktop: a user choice, default rows of 16); pattern length itself remains variable.

Shared states:

- **Note / hit:** channel fill and readable token.
- **Rest:** subdued token; an all-rest pattern is also marked as silence.
- **Sustain:** continuation glyph, never mistaken for an all-rest silence pattern.
- **Selected:** the editing target.
- **Playhead:** separate sounding-position indicator; never replaces selection.
- **Linked block:** another arrangement reference to the same pattern; use a dashed treatment, not the term “repeat pass”.
- **Repeat pass:** non-editable repeated occurrence of a shorter pattern in a window; dimmed and marked with its loop restart.
- **Read-only:** visible reason and no write affordance.
- **Silence:** dim plus a hatch/checker or other non-colour cue, with step length visible; never hidden.
- **Continues:** a longer pattern is truncated by the current window.

Only the first pass of the selected pattern may be edited in Together scope. Selecting another editable first-pass row may make it the selected pattern; repeat passes never become write targets.

### Desktop rendering

Desktop uses chunky graphical cells, wraps each group of 16 into rows, and shows a **2 CSS-pixel white selection outline** with an offset that does not cover the token. Silence uses a hatch in addition to reduced contrast. Text and controls must remain usable in light and dark themes. Step numbers sit on a ruler above each row of 16 (continuing across the wrap, e.g. 17…32 on the second row), each row carries a label column (channel chip, pattern name, state), and the editable row has an FX lane repeating note-effect bodies read-only. In Together scope, repeat passes are hatched with a `↻` restart marker and a pattern cut by the window ends with a `continues N more` marker (Desktop conformance: spec 121, mockups 01/03).

### FM-1 rendering

FM-1 composition screens use a **24 × 20 character grid**, with **10 × 12-pixel cells**. Text is a **3 × 5 font rendered at 2×**, yielding a 6 × 10 glyph. When a pattern is shown, FM-1 pages through groups of 16 steps and may use two columns of eight rows rather than Desktop's pixel grid.

The current composer draws selection as a full-width yellow bar (`0xFFE0`). Later step-cell selection uses that same inversion. Desktop's white outline stays on Desktop. Silence, on a screen that draws it, uses a checker or shade glyph plus dimming. Icons must be readable monochrome glyphs, defined before use. Do not assume arbitrary vector outlines, rotary graphics, or a full frame buffer. The rotary encoders are the panel skin; the LCD shows K1–K4 as labelled text/value rows.

## Contextual parameter bar (FM-1 knob bar)

On FM-1, **K1–K4** are the four physical encoders. Its knob pages keep those
four positions in hardware order. Desktop does not show encoder labels or
reserve empty positions; it shows the named parameters that apply to the current selection.

Page names are **NOTE**, **VIB**, **ARP**, **BEND**, **SOUND**, **SWEEP**, and **PATTERN**. Labels come from the chip editor/effect schema where applicable and state their target: “this note” or “instrument ×N”. Note pages have no volume control because per-note volume is not expressible.

Desktop uses a slider and editable value for ranged parameters, number fields
for small integers, and labelled selectors for named choices, as shown in
[mockup 06](mockups/06-knob-bar.html). Sound and Sweep controls belong to the
Instrument page. FM-1 presents four labelled text/value rows driven by K1–K4.
Desktop commits one pointer drag as one undo; discrete keyboard adjustments
are one undo each. FM-1 uses its model-edit and canonical-write path.

## FM-1 controls

- **SEQ:** next primary page.
- **HOME:** back one level; hold for the current page's control card; cancel an in-progress pick-up/drag before leaving when applicable.
- **ENV / LFO / ARP / FX:** open the corresponding parameter page (SOUND/envelope, VIB, ARP, effect/BEND selection as supported).
- **EDIT held:** context menu; double-tap may latch it.
- **SELECT:** pick/confirm, or pick up/drop a block.
- **CURSOR:** move the selection or picked-up block.
- **PAGE:** page through steps or tiles.
- **PLAY:** play/stop the current transport scope.

Every physical control must have a job or an on-screen “unused here” response on every page.

## Desktop Visual shortcuts

These bindings are scoped to Visual Mode and its focused surface. They do not replace Code/Monaco bindings.

| Action | Binding |
|--------|---------|
| Song / Sequence / Pattern / Instrument / Mix page | Ctrl/Cmd+1 / 2 / 3 / 4 / 5 |
| Toggle bank drawer | Ctrl/Cmd+B |
| Cycle Alone / Together | Ctrl/Cmd+\ |
| Toggle capped Cycle window | Ctrl/Cmd+Shift+\ |
| Play this pattern once / loop | F7 / Shift+F7 |
| Play everything in the window once / loop | F9 / Shift+F9 |
| Context menu | Shift+F10 or the platform menu key |
| Go to code | F12 |
| Duplicate linked / copy / paste | Ctrl/Cmd+D / C / V |
| Delete | Delete / Backspace where unambiguous |
| Selection | arrows; Shift for range; Ctrl/Cmd for a set |
| Copy drag | Ctrl on Windows/Linux; Option on macOS |

F4, F5, F6, F8, F11, Shift+F11, Shift+F1, Ctrl/Cmd+Alt+1/2, Ctrl/Cmd+Alt+I, Ctrl/Cmd+Shift+T/M, font-zoom keys, Ctrl/Cmd+wheel, and section-focus Alt+←/→ retain their existing meanings.

## Verification

Desktop review uses 1024, 1280, and 1920-pixel widths, keyboard-only operation, and light/dark themes. FM-1 review uses emulator LCD captures and the existing host text snapshots. The HTML mockups are not firmware and cannot themselves run in the emulator.

On 2026-12-08, `beatbax-fm1-composer` was checked in the Felucca panel emulator on its Song screen (empty channels). The LCD clips text at the row edge (`CHANNEL HAS NO SEQUENC`), uses a blue header with `SONG` and `0+0 STOP`, highlights the current channel with a full-width yellow bar, and shows K1–K4 as four text rows with the value on the right (`TEMPO 149`, `STEPS/BAR 16`, `CHANNEL CH 1`, `INSTRUMENT -`). The footer is `HOLD HOME FOR HELP`. That build does not draw step cells, per-channel hues, or bar and shade glyphs, so those were not part of the check. Emulator validation of the amended Song page and new FM-1 page order belongs to FM-1 feature 012; a flashing release additionally requires real-hardware sign-off.
