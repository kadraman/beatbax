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

## Narrow windows

The window minimum is 1024 × 700 px. The app bar never overflows or paints over
its fixed chrome (mode switch, transport strip) at any width:

- The **toolbar** collapses first via its density cascade — `full` → `compact`
  (labels hidden) → `tight` (labels hidden, export folded into one menu) →
  `minimal` (also status line and separators hidden). At `minimal` the toolbar
  slot clips instead of spilling onto the mode switch.
- The **transport strip** then sheds buttons by container query on the app-bar
  width: ≤ 1360 px hides Apply/Live, ≤ 1240 px hides Loop, ≤ 1140 px hides
  Pause. **Play, Stop, the BPM readout and the BPM nudge buttons always stay**.
- The **Visual | Code** switch always stays visible.

**Banks is Visual-only**: the drawer closes when switching to Code mode, its
toolbar button is hidden in Code mode, and Ctrl/Cmd+B in Code mode does not
open it (the status bar says it is available in Visual mode).
