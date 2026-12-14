# Desktop app shell

The BeatBax Desktop window is a single seamless shell:

- **Title bar** — menu bar (left) and window controls (right).
- **Toolbar row (42 px)** — the app toolbar, full window width: brand, file,
  file/edit/export/verify actions, and the panel toggles (Visualizer / Help /
  Copilot) on the right.
- **Transport row (40 px)** — the **Visual | Code** mode switch and page
  switcher on the left, then the **full transport bar** (record / rewind /
  play / pause / stop / apply / live / loop, BPM readout **with « » nudge**,
  BAR:BT / STEP / LOOP / TIME readouts, volume), as in the shared mockups.
  Present in **both Visual and Code mode**; hide the transport with
  **View → Transport Bar** (the row keeps the mode switch).
- **Workspace** — the current page (Visual pages or the code editor).
- **Mix rail** — the channel mixer docks as a full-width strip at the
  **bottom** of the workspace. It **collapses automatically while the step
  editor (tracker) is tall** in Visual mode and expands again in Code mode;
  use the chevron in the mixer header to collapse/expand it manually, or
  **Ctrl/Cmd+Shift+M**. Switch between bottom-rail and editor-column placement
  with the expand/collapse-layout button in the mixer header.
- **Status bar** — document, parse and playback status along the bottom edge.

In **Code mode**, Help, Copilot and the Song Visualizer dock as tabs in the
right pane. In **Visual mode** the same panels open as overlays on top of the
composition view (no duplicated panels); close them with the overlay's Close
button or the same shortcut/menu item that opened them.

Theme (dark/light) follows **Settings → General → Theme** or your OS setting,
and switches at runtime without a reload.

## Narrow windows

The window minimum is 1024 × 700 px. Each chrome row collapses independently on
its own width, and neither row ever overflows the window:

- The **toolbar row** collapses via its density cascade — `full` → `compact`
  (labels hidden) → `tight` (labels hidden, export folded into one menu) →
  `minimal` (also status line and separators hidden; the row clips as a last
  resort).
- The **transport row** collapses via the transport's `data-fit-level` system
  (pri-1 BAR:BT/STEP readouts → pri-2 LOOP → pri-3 BPM nudge → pri-4 TIME/
  Rewind → pri-5 Pause/Apply/Live/volume). **Play, Stop and the BPM readout
  always stay**.
- The **Visual | Code** switch always stays visible.

**Banks is Visual-only**: in Code mode the whole bank drawer host — rail tab
included — is hidden, the toolbar button is hidden, the drawer closes on
switching to Code, and Ctrl/Cmd+B is a silent no-op.
