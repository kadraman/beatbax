# Desktop app shell

The BeatBax Desktop window is a single seamless shell:

- **Title bar** — menu bar (left) and window controls (right).
- **App bar (46 px)** — the toolbar on the left; on the right the **Visual |
  Code** mode switch and a cut-down **transport strip** (play / pause / stop /
  apply / live / loop, BPM readout and beat LED), as in the shared mockups.
  The strip is present in **both Visual and Code mode**; hide it with
  **View → Transport Bar**.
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
