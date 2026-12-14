---
title: "Desktop UX design system and UX standard"
id: 122
slug: "desktop-ux-design-system"
status: planned
authors:
  - "Mistral Vibe (UX architect pass)"
created: 2026-12-13
updated: 2026-12-13
issue: "https://github.com/kadraman/beatbax/issues/292"
area: desktop
related:
  - "specs/constitution.md"
  - "specs/global/architecture.md"
  - "specs/global/ui-vocabulary.md"
  - "specs/global/mockups/"
  - "specs/global/ux/"
  - "specs/complete/116-visual-text-studio-modes/spec.md"
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/complete/118-visual-groovebox-controls/spec.md"
  - "specs/features/120-pattern-view-relevance/spec.md"
  - "specs/features/121-step-editor-mockup-conformance/spec.md"
  - "packages/ui-tokens/"
---

# Feature Specification: Desktop UX design system and UX standard

> **Status: draft.** The normative UX/design-system documents are **living
> global standards** at [`specs/global/ux/`](../../global/ux/) — they are updated
> in place and never archived. This feature spec tracks only the one-time
> **implementation and migration work** that adopts those standards. It changes
> **how the Desktop client is built and styled**, not what the `.bax` language
> does. CLI and web-lite behavior are out of scope (see Non-goals); a separate
> future spec may align web-lite with these conventions.

## Summary

Define and land a Desktop-first UX standard for BeatBax Desktop (React 19 +
TypeScript + Electron, Windows/macOS/Linux): governing UX principles, an
application-shell standard, a design-token-driven design system (colour,
typography, spacing, radius, elevation, motion, z-index), component standards,
a WCAG 2.2 AA accessibility standard, a light/dark theme architecture with zero
hardcoded colours, and a binding agent-implementation contract. The five
normative documents are living standards at [`specs/global/ux/`](../../global/ux/);
this spec implements them:

| Document | Role |
|---|---|
| [ux-standard.md](../../global/ux/ux-standard.md) | Current-state analysis, UX principles, application-shell standard |
| [design-system.md](../../global/ux/design-system.md) | Colour tokens (light + dark), typography, spacing/radius/elevation/motion/z tokens, design decisions |
| [component-guidelines.md](../../global/ux/component-guidelines.md) | Component standards (buttons → progress) + WCAG 2.2 AA checklist |
| [theme-standard.md](../../global/ux/theme-standard.md) | Light/dark theme architecture, ThemeProvider contract, CSS variable structure, sample implementation |
| [agent-rules.md](../../global/ux/agent-rules.md) | Binding implementation contract for AI coding agents (folder structure, naming, state, a11y, forbidden patterns) |
| [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) | Executive summary, current-state assessment, migration roadmap, technical risk assessment |

## Problem

The Desktop renderer has grown organically across specs 053–121 and now carries
measurable design debt:

- **Colour is hardcoded everywhere.** `apps/desktop/src/renderer/src/styles.css`
  (13,101 lines) contains **2,429 hardcoded hex literals**; another **72** sit
  in TS/TSX sources (`rotary-knob.ts`, `error-boundary.ts`, `DesktopTrackerDialogs.tsx`,
  `layout.ts`, …). Two parallel token namespaces coexist (`--bb-*` from
  `packages/ui-tokens/src/tokens.css` and legacy `--bg-color` / `--text-color` /
  `--border-color` / `--error-color` …), and component-scoped tokens
  (`--bb-tracker-*`) are defined locally in `styles.css` instead of the shared
  token package. Light mode is a partial override block, not a complete theme.
- **Architecture is hybrid and hard for agents to reason about.** `App.tsx`
  renders a 4-row CSS grid shell; `DesktopWorkspaceShell` mounts an imperative
  vanilla-JS workspace (`createDesktopWorkspace`) into host divs, and React
  "islands" (`DesktopToolbar`, `DesktopPatternGrid`, …) are mounted via
  `mountReactRoot` from factory functions returning imperative handles
  (`useImperativeHandle`). HMR fragility is documented in `utils/react-root.ts`.
- **Breakpoints are ad hoc.** Ten different `max-width` media queries
  (549/599/719/820/1023/1100/1149/1199/1279/1440 px) exist in `styles.css`,
  several below the window minimum of 1024 px (`apps/desktop/src/main/index.ts`),
  i.e. dead rules inherited from the web client.
- **Accessibility is partial.** 411 `aria-*` attributes and 98 `role=` exist,
  but `styles.css` has **23 `outline: none`** (several without a replacement
  focus indicator), only 19 `:focus-visible` rules, **zero**
  `prefers-reduced-motion` handling anywhere in the clients, and only 16
  `tabIndex` usages for a fully keyboard-driven tracker/grid UI.
- **Theme switching is quadruply redundant.** `lib/theme-manager.ts` sets
  `data-theme`, a `.dark`/`.light` class, `color-scheme`, the Monaco theme,
  `localStorage`, a nanostores atom (`settingTheme`, which also models
  `'system'` that the manager itself never persists), and an EventBus event —
  five channels for one bit of state.
- **Two menu implementations** must be kept in sync: the native Electron menu
  (`src/main/menu.ts`, macOS) and the in-renderer menu bar
  (`components/shell/menu-bar.ts`, 1,388 lines, Windows/Linux frameless
  title bar).
- **The conformance mockups have drifted from the app.** `specs/global/mockups/`
  are hand-maintained HTML whose `vocab.css` channel palette (`#ff5e62…`)
  differs from the canonical `@beatbax/ui-tokens/channel-meta.ts` Game Boy
  colours (`#569cd6…`) that 118 FR-014 made the single source, and the PNG
  captures can silently rot — yet 117 SC-005 / 121 treat these mockups as the
  conformance reference.

None of this blocks users today, but it makes every new screen slower to build,
inconsistent, and risky for AI-agent implementation: an agent cannot tell which
colour, spacing, or focus rule is authoritative.

## User scenarios

### User Story 1 — Designer/developer picks up any screen (Priority: P1)

**Why this priority**: without a single visual authority every feature spec
(120, 121, …) re-litigates colour and spacing.

**Independent test**: given any screen, a reviewer can name the token behind
every colour/spacing/radius in devtools.

**Acceptance scenarios**:

1. **Given** a Desktop screen, **When** its styles are inspected, **Then** every
   colour resolves to a `--bb-*` custom property defined in
   `packages/ui-tokens/src/tokens.css` (or an allowlisted channel colour from
   `@beatbax/ui-tokens/channel-meta`).
2. **Given** `styles.css` and all renderer sources, **When** the token-audit
   lint runs, **Then** zero hardcoded colour literals remain outside the token
   files and an explicit allowlist.

### User Story 2 — User switches theme at runtime (Priority: P1)

**Independent test**: toggle dark/light/system from toolbar, menu, and Settings;
all surfaces including Monaco update without reload.

**Acceptance scenarios**:

1. **Given** any theme, **When** the user switches theme, **Then** every
   surface (shell, panels, dialogs, tracker, grid, Monaco) updates via CSS
   variables only — no component re-renders with hardcoded values.
2. **Given** no explicit choice, **When** the OS theme changes, **Then** the
   app follows it live.

### User Story 3 — Keyboard-only and screen-reader user operates the shell (Priority: P1)

**Independent test**: complete the shell checklist in
[component-guidelines.md](../../global/ux/component-guidelines.md) §Accessibility using only a
keyboard; run the same pass with NVDA/VoiceOver.

**Acceptance scenarios**:

1. **Given** any focusable control, **When** it receives keyboard focus, **Then**
   a 2 px focus ring in `--bb-color-focus-ring` with 2 px offset is visible
   (no `outline: none` without replacement).
2. **Given** a modal dialog, **When** it opens, **Then** focus is trapped,
   Esc closes, and focus returns to the invoker.
3. **Given** `prefers-reduced-motion: reduce` or the in-app reduce-motion
   setting, **When** any animation runs, **Then** it is disabled or instantaneous.

### User Story 4 — AI coding agent implements a new panel (Priority: P1)

**Why this priority**: the SDD framework is only as good as its agent
implementability.

**Independent test**: an agent implements a new settings section following only
[agent-rules.md](../../global/ux/agent-rules.md) and passes lint + tests + the a11y checklist.

**Acceptance scenarios**:

1. **Given** agent-rules.md, **When** an agent adds a component, **Then** it lands
   in the required folder, uses tokens, exposes typed props, includes aria
   attributes and a colocated test, and the colour-lint passes.
2. **Given** the rule set, **When** an agent needs a colour, **Then** it
   resolves it from the token table in design-system.md without asking.

### User Story 5 — Window management feels native on every OS (Priority: P2)

**Acceptance scenarios**:

1. **Given** a 1024×700 minimum window on Windows/Linux, **When** the user
   drags the custom title bar, **Then** the window moves; controls minimize,
   maximize/restore, close.
2. **Given** a multi-monitor setup, **When** the app restarts, **Then** the
   window reappears on the display it was closed on, clamped to the work area.
3. **Given** widths of 1024, 1280, and 1920 px (per `ui-vocabulary.md`
   verification), **When** the window is resized, **Then** layout switches only
   at the standard breakpoints (1100 / 1440 px).

### Edge cases

- Window smaller than minimum on a high-DPI scaled display: Electron enforces
  `minWidth/minHeight` in DIP; the standard forbids media queries below 1024 px.
- Theme switch while a drag (knob, splitter) is in progress: state is theme-agnostic
  (values, not colours), so nothing to do; verify visually.
- `prefers-contrast: more` / Windows High Contrast (`forced-colors`): borders and
  focus rings must remain visible; add `forced-colors` adjustments to the
  elevation/border tokens.
- Very long file paths in the status bar: ellipsis with full path in tooltip and
  `title`, never truncated silently for screen readers (use `aria-label`).

## Requirements

### Functional requirements

- **FR-001**: The Desktop renderer MUST source every colour, spacing, radius,
  shadow, z-index, font, and duration from design tokens defined in
  `packages/ui-tokens` (`tokens.css` + a typed `tokens.ts`). Hardcoded colour
  literals are forbidden outside token files and an explicit allowlist,
  enforced by an ESLint rule (`no-hardcoded-color`) in `apps/desktop`.
- **FR-002**: Light and dark themes MUST each define the complete semantic token
  set listed in [design-system.md](../../global/ux/design-system.md). Runtime switching,
  system-following, persistence, and Monaco synchronisation MUST follow
  [theme-standard.md](../../global/ux/theme-standard.md) with a single source of truth
  (`data-theme` on the root element + `color-scheme`).
- **FR-003**: The application shell MUST follow the layout standard in
  [ux-standard.md](../../global/ux/ux-standard.md) §Application shell: title bar (32 px) →
  toolbar → workspace → status bar; window minimum 1024×700; standard breakpoints
  at 1100 px and 1440 px only; per-display window restore in the main process.
- **FR-004**: The 17 component classes in
  [component-guidelines.md](../../global/ux/component-guidelines.md) MUST each have a written
  purpose, usage rule, interaction/visual states, token mapping, and accessibility
  requirements; new UI MUST be built from these primitives.
- **FR-005**: The Desktop client MUST meet the WCAG 2.2 AA checklist in
  component-guidelines.md §Accessibility, including visible focus (2 px ring),
  keyboard operability, focus trap/restore in dialogs, `aria-live` status
  announcements, 4.5:1 text contrast (3:1 UI components and large text), 24×24 px
  minimum target size, and reduced-motion support.
- **FR-006**: New UI MUST be React components under
  `apps/desktop/src/renderer/src/design-system/` and `…/features/`, per the
  folder/naming/state rules in [agent-rules.md](../../global/ux/agent-rules.md). New imperative
  vanilla-DOM modules MUST NOT be added; the existing imperative shell is
  migrated incrementally (strangler pattern), never in a big bang.
- **FR-007**: Channel identity colours MUST remain sourced solely from
  `@beatbax/ui-tokens/channel-meta.ts` (preserves 118 FR-014 and
  `ui-vocabulary.md`); the design system MUST NOT introduce a second channel
  palette.
- **FR-008**: Icons in new code MUST be typed React SVG components from a single
  icon registry (Heroicons v2 outline, as in `utils/icons.ts`), not `innerHTML`
  string injection.
- **FR-009**: The status bar MUST be an `aria-live="polite"` region announcing
  playback/parse/save/export state changes, and toasts MUST use an
  `aria-live` toast region per ux-standard.md §Notifications.
- **FR-010**: Typography MUST use the scale in design-system.md (two families:
  UI sans — Inter/system stack; mono — SFMono/Consolas stack — for code, tracker
  cells, and numeric readouts); no font sizes outside the scale.
- **FR-011**: Every new/changed component MUST have a colocated Jest test
  (rendering, states, keyboard interaction) and appear in the e2e smoke path
  where it affects the shell (`tests/e2e/`).
- **FR-012**: AI agents implementing any Desktop UI MUST follow
  [agent-rules.md](../../global/ux/agent-rules.md) verbatim; PRs that violate it (hardcoded
  colours, missing aria, imperative modules, direct `localStorage` outside the
  storage util, new EventBus events) MUST be rejected by review.
- **FR-013**: The five standard documents at
  [`specs/global/ux/`](../../global/ux/) are the authority for Desktop UX;
  conflicts resolve in favour of these living documents over ad-hoc code
  precedent (they encode the precedent deliberately), and changes to them
  follow the global-standards review noted in [`specs/global/ux/README.md`](../../global/ux/README.md).
- **FR-014**: web-lite (`apps/web-ui`) and CLI MUST NOT be changed by this spec;
  a separate future spec MAY align web-lite with the token layer.
- **FR-015**: The conformance mockups in `specs/global/mockups/` MUST become
  **generated artifacts**: page sources under `mockups/src/`, a
  `generate.mjs` producing the `NN-*.html`/`index.html`/`vocab.css` outputs
  deterministically, a `capture.mjs` producing `png/` captures (1024 and 1920 px,
  both `data-theme` variants) via Playwright, and a `check.mjs` that
  regenerates to a temp dir and fails on drift (wired into the test path as
  `mockups:check`). All mockup colours MUST come from
  `packages/ui-tokens` (`tokens.css` + `channel-meta.ts`) through a mockup theme
  adapter — fixing the current drift where `vocab.css` channel hues
  (`#ff5e62…`) differ from the canonical Game Boy palette (`#569cd6…`, debt
  D13). Generated files MUST NOT be hand-edited; any token/standard change
  that affects visuals MUST regenerate the mockups in the same PR. The
  regeneration rules live in [`specs/global/mockups/README.md`](../../global/mockups/README.md).
- **FR-016**: The legacy separate chrome panels MUST migrate into the seamless
  shell of [`ux-standard.md`](../../global/ux/ux-standard.md) §3.1, matching the
  conformance mockups: the `DesktopToolbar` + `DesktopTransportBar` rows merge
  into one **app bar** whose right side carries the **cut-down transport
  strip** (stop/play/loop, BPM, chip, Live, panel toggles) in **both** Visual and
  Code mode; the `DesktopChannelMixer` right-pane panel becomes the collapsible
  bottom **mix rail** of the workspace. In **Code mode**, Help and Copilot
  MUST be docked right-pane tabs (persistent, beside the editor — assistance
  while writing `.bax` with no overlay intrusion); in **Visual mode** they
  remain workspace overlays. Panel routing is dock-in-Code / overlay-in-Visual
  (ux-standard.md §3.1a); the same panel components are rehosted, never
  duplicated.
- **FR-017**: Behaviour/a11y-heavy primitives (Dialog, Menu, Tabs, Tooltip,
  Toast, Select, Checkbox/Radio/Switch, Slider, Popover/Combobox) MUST be built
  as thin adapters over **Base UI (`@base-ui-components/react`)** — the
  decided headless core per [research.md](research.md) §6 — plus
  `@floating-ui/react-dom` for positioning. A single Radix package may be added
  only for a primitive Base UI lacks, via spec amendment. Components MUST
  import the library only via `design-system/components/` adapters, style
  exclusively with `--bb-*` tokens, and pin versions. A CI license allowlist
  (`scripts/check-licenses.mjs`) MUST fail on any dependency outside
  MIT/Apache-2.0/BSD. Brand- and domain-specific components (Button,
  IconButton, text inputs, app bar/transport strip, mix rail, bank tree,
  step cells, tracker grid, knob, visualizer) remain custom.

### Non-goals

- No CLI changes; no engine/AST/ISM/scheduler changes; no plugin changes.
- No changes to `apps/web-ui` in this spec (recommendation only, FR-014).
- No visual redesign of the Visual Mode pages (Song/Sequence/Pattern/Instrument/Mix)
  beyond token conformance — 117/118/120/121 own those visuals; mockups in
  `specs/global/mockups/` remain the conformance reference.
- No FM-1 firmware changes (owned by the FM-1 repository per ui-vocabulary.md).
- No multi-window/multi-document UI in this spec; the shell standard is
  specified so it can be extended later.
- No **styled** component framework (MUI/Chakra/Mantine/Ant/Headless UI/shadcn
  registry) — they conflict with the token-driven design system (FR-001).
  Headless a11y primitives from the allowlisted library are allowed and
  encouraged per [research.md](research.md) (FR-017).

## Success criteria

- **SC-001**: `npm run lint -w @beatbax/desktop` passes with the
  `no-hardcoded-color` rule enabled and zero violations outside the allowlist.
- **SC-002**: A token-audit script (added under `apps/desktop/scripts/`) reports
  0 hardcoded colours in renderer sources and 100% token coverage for both
  themes (every dark token has a light counterpart).
- **SC-003**: Theme switch (toolbar, menu, Settings, OS-level) updates all
  surfaces without reload; covered by Jest tests of ThemeProvider and one
  Playwright e2e.
- **SC-004**: The WCAG 2.2 AA checklist in component-guidelines.md passes on the
  shell (title bar, toolbar, workspace, status bar, one modal, one toast) via
  keyboard-only walkthrough + axe-core run in e2e.
- **SC-005**: All existing tests pass (`npm test` at repo root; desktop jest +
  playwright e2e) — no regression from migration phases.
- **SC-006**: A new demo component built strictly per agent-rules.md by an agent
  passes lint, tests, and the checklist without human design input (dogfood).
- **SC-007**: `mockups:check` passes byte-identical (deterministic regeneration),
  the six mockups + index + `vocab.css` are regenerated from `mockups/src/`, PNG
  captures exist for 1024/1920 px in both themes, and mockup channel colours
  equal `channel-meta.ts` values (drift D13 closed).
- **SC-008**: The seamless shell ships: one app bar with the transport strip
  visible in both modes (Playwright e2e asserts the strip is present and
  functional in Visual and Code), the mix rail renders as a workspace-bottom
  strip with collapse/expand, and in Code mode Help + Copilot open as docked
  right-pane tabs while in Visual mode they open as overlays. Legacy
  `DesktopTransportBar` / `DesktopChannelMixer` files are deleted (D14 closed).

## Assumptions

- Tailwind v4 stays (constitution VIII names Tailwind); its `dark:` variant is
  already bound to `[data-theme=dark]` via `@custom-variant` in `tokens.css`, so
  the class-based toggle can be retired safely.
- Nanostores remains the state layer; new UI state lives in named store actions
  in `packages/app-core/src/stores/` or feature-local atoms, never in
  component-local `useState` for cross-component state.
- Monaco remains the code editor; its theming is driven by the same token set
  via a generated Monaco theme (see theme-standard.md).
- The custom frameless title bar stays on Windows/Linux (it hosts the in-app
  menu bar); macOS keeps `hiddenInset`.

## Open questions (with recommendations — maintainer decision required)

- **Single menu implementation on macOS?** Recommendation: **yes, partially.**
  Unify the app menus (File/Edit/View/…) on the in-renderer menu bar on all
  platforms (today macOS shows both the native menu from `main/menu.ts` and the
  renderer menu bar in the title bar — the drift behind D7). Keep a *minimal*
  native macOS menu for the app menu (About/Quit/Hide) and Edit **roles**
  (copy/paste/undo/select-all), because those need native menu items for
  Cmd+C/V to reach inputs. Tracked as its own follow-up spec, not in 122.
- **Accent hue?** Recommendation: **keep gold `#c8a227`** (dark) / `#9a7110`
  (light). It is already the shipped brand in `tokens.css` and close to the
  mockup accent; any future rebrand is a one-token change, which is the
  point of the token layer. No change in 122.
- **Toast placement?** Recommendation: **bottom-right, above the status bar**
  (VS Code convention), not top-right under the toolbar. The top-right of the
  workspace is owned by Visual Mode overlay headers (`bb-panel-overlay` close
  button) and the fullscreen visualizer; bottom-right is free in both editing
  modes. ux-standard.md §3.4 updated accordingly.
