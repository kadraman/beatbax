# component-guidelines.md — Component standards + accessibility checklist

Living global standard at `specs/global/ux/` — updated in place, never
archived. Implementation is tracked by feature 122
(`specs/complete/122-desktop-ux-design-system/`). Normative for all
new/changed Desktop UI. Component primitives live in
`apps/desktop/src/renderer/src/design-system/components/` (see
[agent-rules.md](agent-rules.md)). Every component: typed props interface,
`data-testid`, colocated Jest test, documented states below. Tokens referenced
are defined in [design-system.md](design-system.md).

State vocabulary used below — every interactive component MUST implement:
**default, hover, focus-visible, active/pressed, disabled, loading** (where
applicable), plus **selected** and **danger** where applicable.

---

## 1. Component standards (Phase 6)

### 1.1 Button
- **Purpose**: primary/secondary/danger/ghost actions in chrome and dialogs.
- **Variants**: `primary` (accent-strong fill, text-on-accent), `secondary`
  (surface-input fill, border), `ghost` (transparent, hover surface), `danger`
  (status-danger). Sizes: `sm` (24 px), `md` (28 px), `lg` (32 px) — height is
  the minimum target size (WCAG 2.5.8).
- **Tokens**: colors §1.2/§1.3/§1.4, `--bb-radius-md`, `--bb-space-*` padding,
  `--bb-font-body`/`-body-sm`.
- **A11y**: native `<button>`; `aria-pressed` for toggle buttons; loading →
  `aria-busy="true"` + disabled + spinner; focus ring per §2; Enter/Space
  activate; icon-only buttons need `aria-label` (min 24×24 target).
- **Existing**: toolbar buttons in `DesktopToolbar.tsx`; migrate to primitive.

### 1.2 IconButton
- Button with only an icon from the registry (`<Icon name="play" />`, 16/20 px).
  Requires `aria-label`; tooltip on hover/focus (§1.15).

### 1.3 Dialog / Modal
- **Purpose**: blocking decisions (confirm overwrite, fatal errors, new-song
  wizard, settings, MIDI import, about, shortcuts).
- **Anatomy**: scrim (`--bb-color-scrim`) + centered panel
  (`surface-overlay`, `--bb-elevation-3`, `--bb-radius-lg`, max-width 560 px,
  max-height 80vh, internal scroll). Title (`--bb-font-heading`), body, footer
  with right-aligned actions (primary last).
- **A11y**: `role="dialog"` `aria-modal="true"` `aria-labelledby`;
  **focus trap**, **Esc closes**, **focus returns to invoker** on close;
  labelled; no nested dialogs except wizard steps (wizard = one dialog with
  steps, `aria-live` step announcements).
- **Existing**: `shell/modals.ts`, `new-song-wizard.ts`, `MidiImportDialog.tsx`,
  `DesktopSettingsModal.tsx`, `shell/about-modal.ts`.

### 1.4 Forms
- Fields: text input, number, select, checkbox, radio group, slider, rotary
  knob. All: visible `<label>` (or `aria-label`), `surface-input` bg, `border`,
  focus ring; invalid → `aria-invalid="true"` + `status-danger` border +
  message (`role="alert"`); disabled state distinct (not just grey text).
- Slider/knob: `role="slider"` with `aria-valuemin/max/now`, arrow-key steps,
  PageUp/Down ×10, Home/End; one drag = one undo (118 knob contract).
- **Existing**: `components/settings/*.tsx`, `rotary-knob.ts`,
  `DesktopKnobBar.tsx`.

### 1.5 Table
- For data grids (problems list, plugin list, MIDI import results). Header row
  `role="row"` in `role="table"` (or native `<table>`); sortable headers are
  buttons with `aria-sort`; rows focusable; keyboard: arrows move cell focus.

### 1.6 List
- `role="listbox"`/`role="list"` as appropriate; options `role="option"` with
  `aria-selected`; roving tabindex; typeahead optional. Used by: bank drawer,
  pattern picker, example-song menu, instrument picker.

### 1.7 Tree
- Bank drawer / arrangement trees: `role="tree"`, `treeitem` with
  `aria-expanded`, `aria-level`; arrows expand/collapse/move; Enter activates.
- **Existing**: `DesktopBankDrawer.tsx`.

### 1.8 Sidebar / Drawer
- Left bank drawer (Visual Mode): docked ≥ 1100 px, overlay < 1100 px
  (`--bb-bp-compact`); `Ctrl/Cmd+B` toggles; overlay variant is a modal drawer
  (scrim + focus trap), docked variant is a persistent region
  (`aria-label="Pattern bank"`); width resizable, persisted.

### 1.9 Tabs
- Bottom (output/problems/help) and right-pane tabs: `role="tablist"`/`tab`/
  `tabpanel`, `aria-selected`, `aria-controls`, arrow-key navigation, roving
  tabindex, close button on tabs where applicable (`aria-label="Close X tab"`).
- **Existing**: `shell/tabs.ts`, `DesktopPageSwitcher.tsx` (page switcher uses
  the same semantics with `Ctrl/Cmd+1..5`).

### 1.10 Card
- Grouped content block (MIDI import arrangement cards, example songs):
  `surface-panel`, `border`, `--bb-radius-lg`, padding `--bb-space-6`; optional
  header with title + actions; never used for primary navigation.

### 1.11 Panel
- A titled workspace region (tracker, mixer, visualizer, copilot): header with
  title (`--bb-font-subheading`) + actions; body scrolls independently; collapse
  keeps a 24 px strip. Panels are toggled from the Panels menu / View menu
  (single source: `panels-menu.ts` state).

### 1.12 Menu
- Menu bar (in title bar) + context menus + dropdowns share one primitive:
  trigger button (`aria-haspopup="menu"` `aria-expanded`), panel
  `role="menu"` at `--bb-z-dropdown` with `surface-overlay` +
  `--bb-elevation-2`; items `role="menuitem"`/`menuitemcheckbox`/`menuitemradio`
  with `aria-checked`; submenu on hover/focus (Arrow keys); Esc closes and
  returns focus; accelerators shown right-aligned and platform-formatted
  (`formatCommandShortcut`).
- **Existing**: `shell/menu-bar.ts` (renderer), `main/menu.ts` (native, macOS) —
  both must render identical item sets from the shared
  `app-core/shortcuts` registry + `shared/electron-api.ts` MenuAction union.

### 1.13 Tooltip
- Hover/focus delay 500 ms (`--bb-duration-slow`), `role="tooltip"`,
  `aria-describedby` on the trigger; never contains essential information
  (recognition over recall, principle 3); disabled in reduced-motion? No —
  tooltips are static, keep them.

### 1.14 Notification (toast)
- Per ux-standard.md §3.4: bottom-right stack, above the status bar, `role="status"` region
  `aria-live="polite"`, severity icon (info/success/warning/danger), message,
  optional action button, dismiss button; auto-dismiss 5 s, pause on
  hover/focus; max 3 visible, older ones queue.

### 1.15 Progress indicators
- Linear bar: `role="progressbar"` with `aria-valuenow/min/max` (indeterminate →
  omit valuenow); spinner: `role="status"` + `aria-label="Loading"`, animation
  disabled under reduced motion; meter (channel levels): `role="meter"` with
  `aria-valuenow` — decorative animation only, values also exposed as text for
  screen readers where essential.

### 1.16 App bar + cut-down transport strip (seamless chrome)
- The app bar is identical in Visual and Code mode (ux-standard.md §3.1).
  Its transport row keeps the Visual/Code switch and page switcher (1–5) beside
  the transport strip. The toolbar row contains brand, document name,
  file/edit actions, and Visualizer / Help / Copilot toggles.
- Persistent transport controls: state-reflecting Play/Pause, Stop, Loop
  (`aria-pressed`), BPM (button opening the tempo editor), and Live
  toggle. At wide widths, Rewind, Apply, and a compact bar:beat readout are
  also visible. The readout hides first as the row compacts, followed by Rewind
  and Apply; at the supported 1024 px compact width, the five persistent controls
  remain visible. At narrower widths, Play/Pause, Stop, and BPM are the minimum
  controls that remain. Playback time and chip identity stay in the status bar,
  not the transport. See [mockup 13](../mockups/13-transport-strip.html).
- The transport row is **never collapsed away** in Visual or Code mode. All
  transport actions retain their existing shortcuts and accessible names.
- **Migration source**: legacy `DesktopToolbar.tsx` + `DesktopTransportBar.tsx`
  merge into `features/app-bar/`; `--bb-transport-*` tokens map to
  `--bb-color-surface-raised`/`--bb-color-border`.

### 1.17 Mix rail
> Feature 130 retires this shipped rail in the redesigned shell. The target
> puts Master Output on the Mix page and exposes Mute/Solo through the shared
> Channels control in Visual and Code. See [mockup 12](../mockups/12-mixer-page.html).

- The channel mixer as a **bottom strip of the workspace** (ux-standard.md
  §3.1), not a right-pane panel: one row of per-channel strips (channel colour
  from `channel-meta.ts`, level `role="meter"`, M/S toggle buttons, label),
  horizontally scrollable when narrow. Collapsed state = thin strip (24 px)
  showing channel dots + peak; click/Enter expands. Auto-collapses when the
  workspace is vertically tight (tall step editor), per the mockup.
- **Migration source**: legacy `DesktopChannelMixer.tsx` right-pane panel →
  `features/mix-rail/`; the Panels menu entry moves from "right pane" to the
  rail toggle.

---

## 2. Accessibility standard — WCAG 2.2 AA checklist (Phase 7)

Target: **WCAG 2.2 Level AA** for the Desktop shell and all components.
Automated: axe-core run in Playwright e2e on the shell + one dialog + one toast
(SC-004). Manual: keyboard-only walkthrough at 1024/1280/1920 widths and both
themes (per ui-vocabulary.md §Verification).

### 2.1 Checklist

- [ ] **1.1.1** Colour is never the only carrier of meaning (silence hatch,
  channel hue + label, error icon + text). Channel cells always pair colour with
  a token/glyph (ui-vocabulary.md).
- [ ] **1.3.1 / 4.1.2** Semantic roles + names on all custom components (§1);
  every icon-only control has an accessible name.
- [ ] **1.4.3** Text contrast ≥ 4.5:1 (primary/secondary text vs its surface),
  verified by the token-audit script over the token pairs in design-system.md.
- [ ] **1.4.4 / 1.4.10** UI functional at 200% zoom / 1024 px width without
  two-dimensional scrolling of the shell.
- [ ] **1.4.11** Non-text contrast ≥ 3:1: focus ring, borders of inputs, icons,
  splitter, playhead vs adjacent colours.
- [ ] **1.4.12** No loss of content with user stylesheet spacing overrides
  (avoid fixed heights on text containers).
- [ ] **1.4.13** Hover content (tooltips/menus) dismissible (Esc), hoverable,
  persistent (no auto-dismiss while hovered).
- [ ] **2.1.1** Every action keyboard-operable; no keyboard traps outside modal
  focus trap (which is escapable via Esc).
- [ ] **2.1.2** No timing-dependent keyboard requirements (knob drags, drags of
  blocks all have keyboard equivalents: arrows + Enter per ui-vocabulary.md).
- [ ] **2.4.3** Focus order follows visual order; shell regions in DOM order
  title→toolbar→workspace→status.
- [ ] **2.4.6** Dialog titles and panel headers describe purpose.
- [ ] **2.4.7** Focus visible: **2 px solid `--bb-color-focus-ring`, 2 px
  offset, on every focusable element**; `outline: none` without a replacement
  ring is a lint error (fixes D4's 23 occurrences).
- [ ] **2.4.11** Focus indicator contrast ≥ 3:1 against adjacent colours (WCAG
  2.2 new).
- [ ] **2.5.8** Pointer targets ≥ 24×24 px except inline text links and
  grid-cell-sized controls (tracker cells are exempt as a dense data grid but
  must have a keyboard path and visible caret).
- [ ] **2.4.11/3.2.x** Consistent help (F1 / Help panel) and consistent
  navigation (shell regions fixed).
- [ ] **3.2.6** Consistent components across screens (this document).
- [ ] **3.3.1/3.3.2** Form errors identified in text + `aria-invalid` +
  `role="alert"`; labels always present.
- [ ] **4.1.3** Status messages announced: status bar
  `role="status" aria-live="polite"`; toasts `aria-live="polite"`; errors
  `role="alert"`.
- [ ] **2.2.1/2.5.7** Auto-dismissing toasts pausable (hover/focus) — no strict
  timing.
- [ ] **2.3.1** No flashing content (≤ 3 flashes/s).
- [ ] **2.3.3 (AAA, adopted)** `prefers-reduced-motion: reduce` **and**
  in-app reduce-motion setting (`[data-reduce-motion="true"]`) disable all
  non-essential animation (fixes D4: currently zero handling).
- [ ] **1.4.10-adjacent (desktop)** `forced-colors: active` (Windows High
  Contrast): borders, focus rings, and selected states remain visible — add a
  `forced-colors` block to the base stylesheet (fixes D11).
- [ ] Drag regions (`-webkit-app-region: drag`) never contain interactive
  elements; window controls are `no-drag` with ≥ 24 px targets.

### 2.2 Keyboard navigation map (shell)

| Region | Keys |
|---|---|
| Global | ui-vocabulary.md §Desktop Visual shortcuts + `app-core/shortcuts` registry (single source); F1 help; F12 toggle Code/Visual |
| Title bar / menus | Left/Right open menus, Up/Down move, Enter activate, Esc close, accelerators as labelled |
| Toolbar | Tab through groups; roving tabindex within groups; Enter/Space activate |
| Splitters | Focusable `role="separator"`, Arrow keys resize (Shift = larger step) |
| Tabs | Left/Right (or Up/Down) move, Home/End, Delete closes closable tab |
| Modals | Trap, Esc close, focus restore |
| Tracker / pattern grid | Existing cell navigation (arrows, Shift range, Ctrl set) + visible caret; playhead never replaces selection (ui-vocabulary.md) |
| Status bar | Tab-focusable Problems counts and panel menu; Enter opens |
