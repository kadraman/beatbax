# Visual composition workspace (Desktop)

Desktop's **Visual Mode** (default; spec 116) is a composition-first workspace around the Pattern Grid and the step editor (specs 117 + 118). Code Mode stays one switch away (**F4**) and both modes edit the same `.bax` document with the same undo stack.

## Pages

The page switcher (left of the transport, or **Ctrl/Cmd+1…5**) offers:

| Page | What it is |
|---|---|
| Song | sections and forms: what every channel plays in each part |
| Sequence | the arrangement: channels × pattern/sequence blocks on a timeline |
| Pattern | the Pattern Grid (arrangement blocks) + the step editor below |
| Instrument | the instrument editor as a page (same draft and Live/Apply state as the Code-mode modal) |
| Mix | the channel mixer |

## Pattern Grid

- Each channel is one lane; each placed pattern is a block. Blocks are coloured by the channel's fixed per-chip colour (same source as the mixer and visualizer).
- **Click** a block to select it and open it in the step editor; **double-click** to edit in the Pattern Tracker; **right-click** for the context menu (insert, swap, clone unique, play…).
- Drag a block to move it; drag onto the ruler to set the loop range; click the ruler to seek.
- **All-rest patterns** show as *silence* (dimmed with a hatch and their length) on blocks and in the bank drawer; sustain-only patterns are not silence. Silence blocks stay selectable.
- Selecting a block scrolls it into view (**auto-follow**, on by default; turn off in **Settings → General → Auto-follow Pattern Grid**). Auto-follow never fights a manual scroll.

## Playing selections (transport bar)

- **Play / Pause / Stop** work on the whole song, or on the current loop range if one is set.
- With a block selected in the grid, the step editor's transport row adds **This pattern** (play/loop just that pattern) and **Window** (play/loop the selected block's slice — all channels in that window). Looping re-reads your edits on every pass, even with Live off. The transport's own **Loop** applies to the whole song.

## Bank drawer

The **Banks** button opens the drawer with all `pat`s and `seq`s: usage counts (`Used ×N`), `Unused` and `silence` tags, click-to-edit, and **drag a bank item onto a lane** to insert it. The **+** button appends to the selected lane.

## Step editor (Pattern Tracker)

- Steps are shown in pages of 16. Click a cell to select it; play it with **This pattern** / **Loop**.
- **Edit scope**: *Alone* edits only the open pattern; *Together* shows the aligned song channels in the selected window (capped at 64 steps for display; the Window buttons still play the whole block).
- Every pattern edit that is shared (used ×N, tethered to a block) asks **Make unique for this block** or **Edit all ×N**.

## Knob bar (groovebox controls)

Below the steps, the knob bar shows up to **four rotary knobs** per page with page tabs:

- **Note selection**: `NOTE` (pitch, length, pan — on Game Boy pan is the `gb:pan:L/C/R` hardware routing, on other chips the stereo `pan` effect), `VIB` (depth, rate), `ARP` (semitone offsets), `BEND` (semitones).
- **No note selected**: the `PATTERN` page (pattern length, persistent instrument).
- Instrument sound (duty, envelope, sweep, wave…) is **not** knobbed — the **Edit instrument →** action in the tab row opens the selected note's instrument in the Instrument Editor, where those controls live. Length grows by pushing later cells right; shrinking releases the extra cells to rests.
- Drag a knob vertically (Shift = fine), scroll, or use arrow keys / PageUp / PageDown. Enumerated parameters step through detents. **One completed drag = one undo.**
- Labels say what a knob writes: *this note* for note/effect knobs, *instrument ×N* for instrument knobs.
- A knob on a **shared named effect** asks *This note only* or *All ×N*.
- Instrument edits made in the Instrument Editor follow its Live setting: with Live on each valid change is written immediately; with Live off the change stays a draft until **Apply**.

## Overlays in Visual Mode

**Song Visualizer** (`Ctrl/Cmd+Shift+V`), **Help** (`Shift+F1`) and **Copilot** (`Alt+Shift+I`) open as a right-side overlay on top of Visual Mode instead of switching to Code; the overlay's **Close** button (or the same shortcut again) dismisses it. Switching to Code returns them to the side panel. Output and Problems still open in Code Mode. The fullscreen Visualizer (**F11**) works in both modes.

## Shortcuts

| Shortcut | Action |
|---|---|
| `F4` | toggle Visual / Code mode |
| `Ctrl/Cmd+Shift+G` / `Ctrl/Cmd+Shift+T` | show Pattern Grid / Pattern Tracker (switches to Visual) |
| `Ctrl/Cmd+1…5` | Song / Sequence / Pattern / Instrument / Mix page |
| `Ctrl/Cmd+Shift+V` | Song Visualizer overlay |
| `Shift+F1` or `Alt+Shift+H` | Help overlay |
| `Alt+Shift+I` | Copilot overlay |
| `F11` / `Shift+F11` (Win/Linux) | fullscreen Visualizer |

See [Visual and Code studio modes](visual-text-studio-modes.md) for the mode rules and the mockups in `specs/global/mockups/` for the layout reference.
