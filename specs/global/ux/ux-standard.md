# ux-standard.md — BeatBax Desktop UX Standard

Living global standard at `specs/global/ux/` — updated in place, never archived.
Implementation is tracked by feature 122
(`specs/complete/122-desktop-ux-design-system/`); this document is the
authority the implementation follows. Authority for Desktop UX alongside
`specs/constitution.md` and [`ui-vocabulary.md`](../ui-vocabulary.md). Scope:
`apps/desktop` (Electron + React renderer). CLI and web-lite are out of scope
(feature 122 FR-014).

---

## 1. Current-state analysis (Phase 1)

Evidence gathered from the source tree on 2026-12-13.

### 1.1 Visual patterns

| Aspect | Current state | Evidence |
|---|---|---|
| Colour | Two token namespaces: shared `--bb-*` in `packages/ui-tokens/src/tokens.css` (dark `:root` + `[data-theme="light"]` override) and legacy `--bg-color`/`--text-color`/`--border-color`/`--error-color`…; **2,429 hardcoded hex literals** in `apps/desktop/src/renderer/src/styles.css` (13,101 lines) and **72 more** in TS/TSX (`rotary-knob.ts`, `error-boundary.ts`, `DesktopTrackerDialogs.tsx`, `layout.ts`, `DesktopTrackerPanel.tsx`, …) | `styles.css`; `grep -c '#hex'` |
| Channel identity | Canonical per-chip palettes in `packages/ui-tokens/src/channel-meta.ts` (`--bb-ch1…ch8` in tokens.css); VS-Code-derived hues (`#569cd6`, `#9cdcfe`, `#4ec9b0`, `#ce9178`, …). Mockups use a *separate* mockup-only palette in `specs/global/mockups/vocab.css` | `ui-vocabulary.md` §Channel identity; 118 FR-014 |
| Typography | Ad hoc: `Inter, system-ui…` sans on `:root`; `SFMono-Regular, Consolas…` for `code`; sizes hardcoded per component; mockups use 12 px Cascadia Mono | `styles.css` head |
| Spacing / radius / elevation | No tokens; literal px everywhere; radii 3–8 px ad hoc; shadows ad hoc | `styles.css` |
| Grid / layout | Shell is a 4-row CSS grid; workspace is a 3-pane resizable split (`components/shell/layout.ts`, persisted to `localStorage["beatbax-layout-sizes"]`); 10 ad-hoc `max-width` breakpoints (549…1440 px), several below the 1024 px window minimum | `styles.css` `.desktop-shell`; `main/index.ts` `minWidth: 1024` |
| Icons | Heroicons v2 outline as inline SVG **strings** injected via `innerHTML` (`utils/icons.ts`) | `utils/icons.ts` |
| Theme | `data-theme` attr + `.dark`/`.light` class + `color-scheme` + Monaco theme + localStorage + nanostores atom + EventBus — five channels; `settingTheme` models `'system'` but the manager never persists it | `lib/theme-manager.ts`; `app-core/stores/settings.store.ts` |

### 1.2 UX patterns

- **Navigation**: Visual Mode pages (Song/Sequence/Pattern/Instrument/Mix) via
  `DesktopPageSwitcher` + bank drawer (`Ctrl/Cmd+B`); Code Mode = Monaco with
  bottom/right tab panes; one document at a time; editing mode toggle in toolbar.
- **Window management**: single `BrowserWindow` 1440×960, min 1024×700;
  frameless (`frame: false`) on Windows/Linux with a custom 32 px title bar
  (`DesktopTitleBar.tsx`, `-webkit-app-region: drag`); macOS
  `titleBarStyle: 'hiddenInset'` + traffic lights at (12, 11). Window state
  events are attached (`attachWindowStateEvents`).
- **Menus**: native Electron menu on macOS (`src/main/menu.ts`); in-renderer
  menu bar elsewhere (`components/shell/menu-bar.ts`, 1,388 lines) hosted in the
  title bar; document title lives in the status bar on desktop.
- **State handling**: nanostores atoms in `app-core/stores/*`; parse/playback/
  document state centralised; auto-save with dirty flag; file-watcher reload
  banner with dismiss.
- **Error handling**: `ErrorBoundary` + `FatalErrorScreen`; Problems panel via
  clickable error/warning counts in the status bar; diagnostics log forwarding
  to the main process.
- **Data presentation**: tracker grid, pattern grid (pages of 16), song page
  arrangement, channel mixer, visualizer — all Visual-Mode panels are React
  islands mounted by factories; output/help/settings are imperative DOM.

### 1.3 Technical patterns

- **Component architecture**: hybrid. `App.tsx` (React root) → grid shell with
  host divs → `DesktopWorkspaceShell` mounts `createDesktopWorkspace` (imperative)
  into hosts; panels/toolbars are React components mounted via
  `mountReactRoot` from factory functions exposing imperative handles
  (`useImperativeHandle`). HMR-safe root bookkeeping in `utils/react-root.ts`.
- **Styling**: Tailwind v4 (`@import "tailwindcss"` + `@theme` aliases in
  tokens.css + `@custom-variant dark` on `[data-theme=dark]`) **plus** one giant
  hand-written `styles.css` (~13k lines) holding most real styles; a few Tailwind
  utilities in tsx `className`s.
- **State management**: nanostores (`atom`, named actions) in app-core; renderer
  subscribes via `useStoreValue`; EventBus still used for some cross-cutting
  events (`theme:changed`, …).
- **Electron integration**: `contextIsolation: true`, `sandbox: true`,
  `nodeIntegration: false`, `backgroundThrottling: false`; typed preload bridge
  (`src/shared/electron-api.ts`); IPC handlers in `main/ipc-handlers.ts`; native
  file dialogs, file watcher, MIDI permission handlers in main.

### 1.4 Identified issues (debt register)

| # | Issue | Severity | Where |
|---|---|---|---|
| D1 | 2,429 hardcoded hex in `styles.css`, 72 in TS/TSX; dual token namespaces; light theme partial | High | renderer styles |
| D2 | Hybrid imperative shell + React islands; no target structure for new UI; HMR fragility | High | `DesktopWorkspaceShell`, `react-root.ts` |
| D3 | 10 ad-hoc breakpoints; rules below the 1024 px window minimum are dead code | Medium | `styles.css` |
| D4 | 23 `outline: none` (some without replacement focus indicator); only 19 `:focus-visible` rules; 0 `prefers-reduced-motion` | High (a11y) | `styles.css` |
| D5 | Theme state written through 5 channels; `'system'` not persisted consistently | Medium | `theme-manager.ts`, `settings.store.ts` |
| D6 | Icons via `innerHTML` string injection | Medium (a11y + safety) | `utils/icons.ts` |
| D7 | Two menu implementations (native + renderer) to keep in sync | Medium | `main/menu.ts`, `shell/menu-bar.ts` |
| D8 | No multi-monitor restore rule (window may reopen off-screen after display change) | Medium | `main/index.ts` |
| D9 | No spacing/radius/elevation/motion/z tokens | Medium | everywhere |
| D10 | Status bar not an `aria-live` region; toasts/banners lack a standard | Low | `shell/status-bar.ts` |
| D11 | No forced-colors / high-contrast handling | Medium (a11y) | renderer styles |
| D12 | web-lite `styles.css` (6,877 lines, 1,646 hex) diverges — out of scope here, separate spec | Low (deferred) | `apps/web-ui` |
| D13 | Conformance mockups are hand-maintained and have drifted: `mockups/vocab.css` channel palette (`#ff5e62…`) ≠ canonical `channel-meta.ts` (`#569cd6…`); static PNGs rot silently | High | `specs/global/mockups/` |
| D14 | Legacy chrome is split across separate panels — `DesktopToolbar` + `DesktopTransportBar` as two rows, `DesktopChannelMixer` as a right-pane panel — while the mockups show a two-row app bar (toolbar row + transport row) and a bottom mix rail | High | `components/workspace/`, `components/panels/DesktopChannelMixer.tsx` |

---

## 2. UX principles (Phase 2)

Twelve governing principles for every Desktop screen and component. Each is
testable; violations require a written exception in the feature spec.

1. **Desktop productivity first.** The app is a tool, not a page: keyboard
   operability, dense information, and zero modal-overuse beat marketing
   polish. Every action reachable by keyboard has a visible shortcut
   (ui-vocabulary.md §Desktop Visual shortcuts stays authoritative).
2. **Consistency over inventiveness.** Reuse the existing pattern before
   inventing one; if a new pattern is genuinely needed, it is added to this
   standard (design-system.md / component-guidelines.md) in the same PR.
3. **Recognition over recall.** Persistent chrome (page switcher, transport,
   status bar) shows where you are and what state the song is in; nothing
   important lives only in memory or only in a tooltip.
4. **Progressive disclosure.** Default view shows the essential; detail
   (envelopes, FX, diagnostics, Copilot) lives one click/keypress away in
   drawers, overlays, or detail pages — never in a wall of controls.
5. **Contextual actions.** Actions appear next to their target (context menus,
   panel headers, knob bar captions "Writes to …"), not in a distant global
   menu.
6. **Predictable navigation.** Shell regions never move; pages keep their order
   (Song → Sequence → Pattern → Instrument → Mix); focus returns to the invoker
   after dialogs/menus; the back/forward semantics are stable.
7. **Minimal cognitive load.** One primary task per screen region; status uses
   plain language ("Saved", "3 errors"); destructive actions are labelled and
   undoable where the engine supports it.
8. **Token-driven, never hardcoded.** Any colour/spacing/radius/font/duration
   comes from a `--bb-*` token (FR-001). If a value is not expressible with
   tokens, the token set is extended first.
9. **Accessible by default.** WCAG 2.2 AA is the floor, not a phase: focus
   rings, contrast, target size, reduced motion, and screen-reader names are
   part of "done" for every component (FR-005).
10. **One document, two modes.** Visual and Code modes edit the same `.bax`;
    neither mode may hide affordances the other needs (116); mode switching is
    instant and lossless.
11. **Deterministic feedback.** Parse/play/save/export state is always visible
    in the status bar (`aria-live="polite"`); errors are actionable (click →
    Problems), never silent.
12. **Agent-implementable.** Every rule in this standard is written so an AI
    agent can follow it without human design judgement: tokens are tabular,
    components have state tables, and agent-rules.md lists forbidden patterns.

---

## 3. Application shell standard (Phase 3)

### 3.1 Window layout (normative) — the seamless shell

Target state per the generated conformance mockups
(`../mockups/png/01-sequence-page-1920.png`): legacy separate panels
(toolbar, transport bar, mixer) merge into a **two-row app bar** plus a
**bottom mix rail**, in both editing modes:

> The diagram describes the shipped feature 122 shell. The redesigned mockups
> follow draft [125](../../features/125-transport-strip-redesign/spec.md) for
> the cut-down transport and draft
> [130](../../features/130-mix-page-mockup-conformance/spec.md) to remove the
> rail, put Master Output on Mix, and keep Mute/Solo available through the
> app-bar Channels control in both modes.

```
┌────────────────────────────────────────────────────────────────────┐
│ Title bar (32 px)                          [menus][drag][min max x]│  row 1 — .desktop-title-bar
├────────────────────────────────────────────────────────────────────┤
│ Toolbar row (42 px): logo · file · file/edit/export actions ·     │  row 2 — .bb-app-bar__row--toolbar
│   spacer · [Visualizer][Help][Copilot][Settings]                  │
├────────────────────────────────────────────────────────────────────┤
│ Transport row (40 px): [Visual|Code] pages 1–5 · spacer ·         │  row 3 — .bb-app-bar__row--transport
│   [▶/⏸ ⏹ ↻] BPM 148 · chip · Live                            │
├────────────────────────────────────────────────────────────────────┤
│ Workspace  1fr                                   │  row 4 — .desktop-workspace-host
│   Visual: [bank drawer] [page panel + step editor + knob bar]     │
│   Code:   [editor ⇅ output tabs] [| right pane tabs: … Help Copilot]│
│   ┌────────────────────────────────────────────────────────────┐   │
│   │ MIX rail: ch1…chN meters + M/S   (collapsible strip)      │   │  bottom of row 4
│   └────────────────────────────────────────────────────────────┘   │
├────────────────────────────────────────────────────────────────────┤
│ Status bar (24–28 px, aria-live)      .desktop-status-bar-host      │  row 5
└────────────────────────────────────────────────────────────────────┘
```

- **Row 1 — title bar**: 32 px, drag region (`-webkit-app-region: drag`),
  `no-drag` on menus and window controls. Windows/Linux: `frame: false`, window
  controls (minimize / maximize-restore / close) at the right, 32×32 hit
  targets ≥ 24 px icons. macOS: `titleBarStyle: 'hiddenInset'`, traffic lights
  at (12, 11), title bar reserves 80 px left padding.
- **Row 2 — toolbar row (42 px)**: the app toolbar alone, full window width —
  brand, document name, file/edit/export/verify actions, panel toggles
  (Visualizer / Help / Copilot) at the right. It collapses by its density
  cascade (full → compact → tight → minimal: labels, then export fold, then
  status line and separators) and never overflows the row.
- **Row 3 — transport row (40 px)**: left, the **Visual|Code** segmented
  switch and the page switcher (Song/Sequence/Pattern/Instrument/Mix, kept
  visible but disabled/greyed in Code mode — removing them made the mode
  switch jarring); then the **cut-down transport strip** filling the rest of
  the row — persistent Play/Pause, Stop, Loop, BPM button, chip label, and Live
  toggle. Rewind, Apply, and a compact bar:beat readout are shown at wide
  widths; the readout hides first, then Rewind and Apply as space tightens. At
  1024 px the six persistent controls remain visible; below the supported
  layout, Play/Pause, Stop, and BPM are the minimum. Playback time stays in the
  status bar. The strip is identical in Visual and Code mode; hide it with
  View → Transport Bar (the row then keeps just the mode switch). This replaces
  the legacy separate `DesktopToolbar` + `DesktopTransportBar` rows (debt D14).
- **Row 3 — workspace**: three-pane resizable layout (editor/output/right)
  in Code mode; page-based in Visual mode (bank drawer + page panel + step
  editor + knob bar). Splitters are 4 px, keyboard operable (`role="separator"`,
  `aria-orientation`, `aria-valuenow`), sizes persisted. The **mix rail** sits
  at the bottom of the workspace as one collapsible strip of channel meters with
  M/S per channel (the legacy `DesktopChannelMixer` panel, cut down); it
  auto-collapses to a thin strip when vertical space is tight (e.g. tall step
  editor, as in the mockup caption "mixer collapsed while step editor is tall")
  and expands on click/keyboard. In Code mode the right pane hosts the docked
  tabs (Output/Problems/Tracker/… **Help** **Copilot** …).
- **Row 4 — status bar**: document name/path + save state, Ln/Col, parse
  status, error/warning counts (click → Problems), BPM/chip, playback time,
  panel menu. Entire bar is `role="status"` `aria-live="polite"`.

### 3.1a Panel routing by mode (Help / Copilot / Visualizer)

- **Code mode**: Help and Copilot are **docked right-pane tabs** — persistent,
  resizable, side-by-side with the editor, so they aid "writing" `.bax`
  with no overlay intrusion. Visualizer is dockable too (or fullscreen via F11).
- **Visual mode**: Help / Copilot / Visualizer open as **overlays** on the
  workspace overlay host (existing `bb-panel-overlay-host` behaviour, 118) —
  Visual pages need the full canvas, so assistance surfaces float and close
  back to the page.
- The routing rule is: dock in Code, overlay in Visual; the same panel
  component is rehosted, never duplicated (see `desktop-workspace.ts` T045
  overlay host). The Panels menu and status-bar panel menu list the same set in
  both modes.

### 3.2 Resizing, breakpoints, minimums

- **Minimum window**: 1024×700 (unchanged; `main/index.ts`). No media query
  below 1024 px may exist (D3).
- **Standard breakpoints** (window width, replacing the ad-hoc set):

  | Token | Width | Behaviour |
  |---|---|---|
  | `--bb-bp-compact` | < 1100 px | Bank drawer overlays instead of docking; toolbar icon-only; right pane auto-collapses to its expand strip; knob bar placement switches (already CSS-driven from 1100 px per 118) |
  | default | 1100–1439 px | Full docked layout |
  | `--bb-bp-wide` | ≥ 1440 px | Full layout; wider default pane ratios; no centering cap (desktop app uses full width) |

- The transport row keeps the existing `data-fit-level` compaction (pri-1…pri-5)
  plus the 1149/1199/1279 px media queries in `styles.css`; the toolbar row uses
  its density cascade. Shell layout switches at 1100/1440.
- **Resizing**: all panes are fluid (`minmax(0, 1fr)`); no horizontal page
  scroll at any width ≥ 1024; the tracker/pattern grid scroll internally.
- **Zoom**: Monaco font zoom (8–32, per 108) plus `Ctrl/Cmd+wheel` zoom of the
  whole renderer is supported; layout must survive 200% zoom without loss of
  function (WCAG 1.4.4/1.4.10 analog for desktop).

### 3.3 Multi-monitor support

- The main process MUST persist window bounds + display id on move/resize
  (`attachWindowStateEvents` extended) and, on launch, restore the window to
  the same display when it is still present, clamped into that display's
  `workArea`; otherwise centre on the primary display.
- New windows (future multi-document) open centred on the display containing the
  active window.
- `screen` APIs are main-process only; the renderer asks via IPC if ever needed.

### 3.4 Notifications and banners

- **Toasts**: bottom-right, above the status bar, max 3 stacked, auto-dismiss 5 s,
  pause on hover/focus, `role="status"`/`aria-live="polite"` region, dismiss
  button per toast, reduced-motion compliant. Used for: export done/failed,
  save state, plugin install, copilot budget notices.
- **Banners**: in-flow, above the workspace (e.g. file-reload banner): persistent
  until dismissed, with a primary action; never auto-dismiss.
- **Blocking errors**: modal dialog per component-guidelines.md §Dialog;
  fatal renderer errors → `FatalErrorScreen` (unchanged).
