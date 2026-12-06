# Visual and Code studio modes

Desktop (spec **116**) offers two exclusive editing modes on the same `.bax` document:

- **Visual Mode** (default) — a single composition column: transport, Pattern Grid, Pattern Tracker, and the channel mixer. Monaco stays mounted but hidden, so undo and writeback continue to work.
- **Code Mode** — the Monaco `.bax` editor with Problems / Output and the side panel (Visualizer, Help, Copilot), as in previous Desktop releases.

Switch modes from **View → Visual Mode / Code Mode**, the **Visual | Code** switch in the centre of the title bar (it stays there when the toolbar is hidden), **F4** to toggle between them, or **Ctrl+Alt+1** / **Ctrl+Alt+2** to pick one directly. F4 works the same on every keyboard layout and also from the code editor (on macOS, press Fn+F4 if the function keys control the system). Choose the mode Desktop starts in from **Settings → General → Editing mode** (the last mode you used is remembered).

## What is available in each mode

| Surface | Visual | Code |
|---|---|---|
| Pattern Grid | Yes (can be hidden from View) | No |
| Pattern Tracker | Yes | No |
| Monaco source editor | No (still mounted) | Yes |
| Problems / Output | No (status-bar counts open it in Code) | Yes |
| Side panel: Visualizer, Help, Copilot | No | Yes |
| Wrap / Fold toolbar buttons | No | Yes |
| Find / Replace / Command Palette | Switches to Code | Yes |
| Channel mixer | Yes (visibility remembered per mode) | Yes |
| Fullscreen Visualizer | Yes | Yes |
| Toolbar, transport, status bar, Instrument Editor | Yes | Yes |

Opening a Code-only panel from Visual Mode (Help, `Shift+F1`, Copilot, the Visualizer tab, Output, Problems, or the status-bar error / warning counts) switches to Code Mode first.

Cross-links between the modes:

- In Code Mode, a `pat` line's CodeLens **Edit** switches to Visual Mode, selects the pattern's first block on the Pattern Grid (as if you clicked it), and opens that block in the Tracker, ready to play and audition. The Pattern Grid / Tracker shortcuts (`Ctrl/Cmd+Shift+G`, `Ctrl/Cmd+Shift+T`) also switch to Visual Mode.
- In Visual Mode, the grid's **Go to code** button switches to Code Mode at that source line.

## Fullscreen Visualizer

Press **F11**, click the toolbar **Visualizer** button, or choose **View → Fullscreen Visualizer**, in either mode. The first press fills the BeatBax window, the second goes OS fullscreen, and a third (or **Esc**) exits. On Windows and Linux, plain window fullscreen (View → Toggle Full Screen) moves to **Shift+F11**.

## Retired feature flags

The Pattern Grid (Experimental) and Song Visualizer (Beta) opt-ins are no longer in **Settings → Features** on Desktop; both are always available because Visual Mode and Fullscreen Visualizer depend on them. Web-lite is unchanged.

Groovebox chrome and FM-1 shared UI vocabulary are deferred (later slices of [#287](https://github.com/kadraman/beatbax/issues/287)).
