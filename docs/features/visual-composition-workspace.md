# Visual composition workspace (Desktop)

Desktop's **Visual Mode** (default; spec 116) is a composition-first workspace around the Pattern Grid and the step editor (specs 117 + 118). Code Mode stays one switch away (**F4**) and both modes edit the same `.bax` document with the same undo stack.

## Pages

The page switcher (left of the transport, or **Ctrl/Cmd+1…5**) offers:

| Page | What it is |
|---|---|
| Song | the parts of the song: sections, forms, and what every channel plays in each part |
| Sequence | the arrangement: channels × pattern/sequence blocks on a timeline |
| Pattern | the Pattern Grid (arrangement blocks) + the step editor below |
| Instrument | the instrument editor as a page (same draft and Live/Apply state as the Code-mode modal) |
| Mix | the channel mixer |

## Song page (specs 133 + 139 + 140)

The Song page is **overview + navigation** — it shows the song's structure and
moves you to the pages where editing happens. It has no bank drawer and no
item-level editing; arrangement editing lives on the Sequence page.

- **Compact summary bar** (spec 140): song name · tempo · chip · scale, with a
  chevron that expands/collapses the full **Metadata** and **Settings** panels
  (collapsed by default; the choice persists across launches). Both panels
  have **Edit** buttons — metadata (name / artist / tags / description, spec
  124) and song settings (steps per bar, scale, region for NES/SMS, spec 132;
  tempo routes to the transport bar's BPM editor).
- **Sections row**: one button per section (`secbtn` vocabulary). Click selects
  a section. Arrow keys move the selection, **F2** renames, **Delete** deletes,
  right-click opens the context menu. **+ New section** copies the selected
  section and places the copy next in the form. Double-click opens the section
  in the Sequence page.
- **Form row**: the order the parts play, as `NAME [chip] [chip] …` — the form
  name as an inline prefix, then one chip per section occurrence. Drag chips to
  reorder, right-click to duplicate or remove, double-click to open in the
  Sequence page. When the form simply lists every section once in declaration
  order it is redundant with the Sections row and collapses; a **+ Show form**
  toggle at the end of the Sections row reveals it (e.g. to add repeated
  sections). Sections that repeat in the form carry a **×N** corner tag on the
  Sections row.
- **Channel list**: one row per hardware channel of the chip — channel number
  chip (in the channel's colour), hardware name + capability description, a
  **Default Instrument** dropdown (writes `channel N => inst X` — the one
  approved write path on this page), the role tag, and **pattern chips** for
  everything the channel plays across the whole song, in playback (form) order
  — repeated form entries contribute repeated chips, so the row is a
  per-channel timeline of the whole arrangement. Clicking a chip navigates:
  a sequence chip opens the Sequence page with the "Opened from Song" context
  bar, a pattern chip opens the Pattern page with that pattern selected in the
  step editor. Channels with no role and no instrument are greyed out.
- **Playback indication** (spec 139): while the song plays, the playing section
  button, the current form chip, and the sounding pattern chip on each channel
  row are highlighted. The sounding highlight is occurrence-exact — when a
  pattern is used several times, only the occurrence actually sounding lights
  up — and each sounding row shows the current instrument's name as a label by
  the chips (clears on stop). The indication follows playback, respecting the
  auto-follow setting and reduced motion (static accent instead of pulsing).
- **Classic songs** (no sections) show an empty-state notice with a **Create
  first section** button that scaffolds the section/form model without
  converting anything automatically.

## Pattern Grid

- Each channel is one lane; each placed pattern is a block. Blocks are coloured by the channel's fixed per-chip colour (same source as the mixer and visualizer).
- **Click** a block to select it and open it in the step editor; **double-click** to edit in the Pattern Tracker; **right-click** for the context menu (insert, swap, clone unique, play…).
- Drag a block to move it; drag onto the ruler to set the loop range; click the ruler to seek.
- **All-rest patterns** show as *silence* (dimmed with a hatch and their length) on blocks and in the bank drawer; sustain-only patterns are not silence. Silence blocks stay selectable.
- Selecting a block scrolls it into view (**auto-follow**, on by default; turn off in **Settings → General → Auto-follow Pattern Grid** or the **Follow** chip in the grid-tools row). Auto-follow never fights a manual scroll.

### Grid-tools row (spec 126)

Above the ruler, the grid-tools row presents:

- **Banks** toggle — opens/closes the bank drawer (same as the toolbar button and **Ctrl/Cmd+B**).
- **"Patterns within the selected sequence"** label — clarifies that the lanes edit patterns inside the current sequence.
- **Follow** chip — reflects and toggles the auto-follow setting (lit when on).
- **Zoom** chip — shows the current zoom mode (Auto / Fit / Manual) with the − / Auto / Fit / + steppers relocated from the bottom bar. **Ctrl/Cmd+scroll** wheel zoom is unchanged.

### "Opened from Song" context bar (spec 126)

When the Sequence page is opened from a Song page **sequence chip** (via the
workspace `openSequenceWithContext` API, spec 133 T015), a context bar above
the grid-tools row shows the Song section, role and sequence name ("Opened
from Song" tag + `section › role ›` trail + sequence name) with a **← Song**
return button that goes back to the Song page with the same section selected.
The bar is hidden during normal Sequence-page use.

## Playing selections (transport bar)

- **Play / Pause / Stop** work on the whole song, or on the current loop range if one is set.
- With a block selected in the grid, the step editor's transport row adds **This pattern** (play/loop just that pattern) and **Window** (play/loop the selected block's slice — all channels in that window). Looping re-reads your edits on every pass, even with Live off. The transport's own **Loop** applies to the whole song.

## Bank drawer

The **Banks** button opens the drawer with all `pat`s and `seq`s: usage counts (`Used ×N`), `Unused` and `silence` tags, pitch-contour mini-strips (a compact piano-roll preview — bar height shows each note's pitch relative to the pattern's own range, drum hits sit mid-height, rests are gaps), click-to-edit, and **drag a bank item onto a lane** to insert it. The **+** button appends to the selected lane. At narrow widths (below 1280px) the drawer overlays the workspace with a scrim and closes after a drop; at wider widths it is pinned. (Spec 126 T012 restyled the presentation per mockup 01; the class names are the shared contract for specs 131/133.)

## Step editor (Pattern Tracker)

- Steps are shown in rows of 16 by default; **Settings → General → Step editor → Step cells** switches to **One row** that scrolls sideways. Click a cell to select it; play it with **This pattern** / **Loop**.
- The editor follows the shared mockup vocabulary (spec 121, mockups 01/03): note cells fill with the channel colour, sustains show a tie bar, rests a centred `·`, every 4th cell carries beat emphasis, and a step-number **ruler** above each row replaces in-cell numbers. The header reads as a title line (channel chip + pattern name + `N steps · placement · linked ×N`) with a segmented *Alone | Together* scope control; each row has a label column (channel chip, pattern name, `editable`), and an **FX lane** under the editable row repeats note-effect bodies (`vib 3,6`) in warning-amber chips and the **INST lane** below it in success-green chips (both distinct from the channel-coloured note cells; a held entry shows a top-aligned tie line) — clicking a cell's FX/INS chip or the lane opens the corresponding dialog. In *Together*, repeat passes are hatched with a `↻` restart marker and long patterns simply wrap to the next 16-step page.
- **Edit scope**: *Alone* edits only the open pattern; *Together* shows the aligned song channels in the selected window (capped at 64 steps for display; the Window buttons still play the whole block).
- Every pattern edit that is shared (used ×N, tethered to a block) asks **Make unique for this block** or **Edit all ×N**.
- **Multi-select + bulk edit** (spec 134): **click** anchors a cell, **Shift+click** selects the contiguous range, **Ctrl/Cmd+click** toggles a cell, and **click-drag** selects the dragged range; **Escape** collapses the selection back to the anchor. Right-click the selection for **Set rest / Set note / Clear (sustain)**, or use the keyboard (**Delete/Backspace** = set rest, **letter** = set note, **`_`** = clear) — every selected cell changes in **one edit with one undo**, and a shared pattern asks once for the whole batch. With a mixed selection the knob bar shows an indeterminate state instead of one cell's value.

## Knob bar (groovebox controls)

Below the steps, the knob bar shows up to **four rotary knobs** per page with page tabs:

- **Note selection**: `NOTE` (pitch, length, pan — on Game Boy pan is the `gb:pan:L/C/R` hardware routing, on other chips the stereo `pan` effect), `VIB` (depth, rate), `ARP` (semitone offsets), `BEND` (semitones).
- **No note selected**: the `PATTERN` page (pattern length, persistent instrument).
- Instrument sound (duty, envelope, sweep, wave…) is **not** knobbed — assign or change the instrument from the step editor's **INST lane** (or the header's `inst … ↗` tag), which opens the Instrument Editor where those controls live.
- **Length** detents at whole steps and sweeps 1–64 across the full turn of the knob (values past 64 clamp to the top). Growing pushes later cells right. Shrinking follows the **Shrink** segmented option in the knob bar's footer row (same choice in Settings): **Rests** leaves the freed cells as rests, so the pattern keeps its length and stays aligned with the other channels; **Delete** removes them, so later cells shift left and the pattern gets shorter.
- Drag a knob vertically (Shift = fine), scroll, or use arrow keys / PageUp / PageDown. Enumerated parameters step through detents. **One completed drag = one undo.**
- The bar's head stacks the page tabs and a **Writes to this note (step 7, G5)** caption above the knobs — switching pages never shifts the knob row — and each knob shows its current value between label and target.
- Labels say what a knob writes: *this note* for note/effect knobs, *instrument ×N* for instrument knobs.
- A knob on a **shared named effect** asks *This note only* or *All ×N*.
- The bar sits **beside** the steps or **below** them; **Settings → General → Step editor → Knob bar** picks Auto (Auto docks it beside the steps when the step editor is at least 1100px wide — the 1920 mockup — and below on narrower ones — the 1024 mockup), Beside the steps or Below the steps. Either way only the step cells scroll, so growing a pattern never scrolls the knobs out of view.
- Instrument edits made in the Instrument Editor follow its Live setting: with Live on each valid change is written immediately; with Live off the change stays a draft until **Apply**.

## Overlays in Visual Mode

**Song Visualizer** (`Ctrl/Cmd+Shift+V`), **Help** (`Shift+F1`) and **Copilot** (`Alt+Shift+I`) open as a right-side overlay on top of Visual Mode instead of switching to Code; the overlay's **Close** button (or the same shortcut again) dismisses it. Switching to Code returns them to the side panel. Output and Problems still open in Code Mode. The fullscreen Visualizer (**F11**) works in both modes.

## Parse errors in Visual Mode (spec 135)

When the `.bax` text fails to parse, Visual Mode shows one consistent error state on every page: an **error chip in the app bar** (errors only — hard parse errors and validation failures both count) plus a **shared banner** naming the error's `line:col` and message. With several errors the banner shows `N of M` with prev/next arrows; each message is a link that jumps to Code mode at that error's location. The banner can be dismissed but reappears on the next failure, and **edits are paused until the text parses** — all Visual write-back stays blocked while the AST is stale. Code mode is unchanged: Monaco markers, the status-bar error button and the Problems panel own the error state there (the status-bar error button hides in Visual Mode, where the chip + banner take over).

## Shortcuts

| Shortcut | Action |
|---|---|
| `F4` | toggle Visual / Code mode |
| `Ctrl/Cmd+1…5` | Song / Sequence / Pattern / Instrument / Mix page |
| `Ctrl/Cmd+Shift+V` | Song Visualizer overlay |
| `Shift+F1` or `Alt+Shift+H` | Help overlay |
| `Alt+Shift+I` | Copilot overlay |
| `F11` / `Shift+F11` (Win/Linux) | fullscreen Visualizer |

See [Visual and Code studio modes](visual-text-studio-modes.md) for the mode rules and the mockups in `specs/global/mockups/` for the layout reference.
