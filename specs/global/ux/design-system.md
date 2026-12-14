# design-system.md — BeatBax Desktop Design System

Living global standard at `specs/global/ux/` — updated in place, never
archived. Implementation is tracked by feature 122
(`specs/complete/122-desktop-ux-design-system/`). Normative token and
typography specification for `apps/desktop`. All values are defined once in
`packages/ui-tokens/src/tokens.css`
(dark under `:root` / `[data-theme="dark"]`, light under `[data-theme="light"]`)
and mirrored as typed exports in `packages/ui-tokens/src/tokens.ts`. **Never
hardcode colours** (feature 122 FR-001); the ESLint rule `no-hardcoded-color` enforces it.

Token naming: `--bb-<category>-<role>[-<variant>]`. Categories: `color`, `space`,
`radius`, `elevation`, `font`, `duration`, `z`. Legacy names (`--bb-app-bg`,
`--bg-color`, …) become aliases during migration and are retired at the end of
Phase 3 (see the [migration roadmap](../../features/122-desktop-ux-design-system/EXECUTIVE_SUMMARY.md) in feature 122).

---

## 1. Colour tokens (Phase 4)

### 1.1 Surfaces

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--bb-color-surface-app` | `#1e1e1e` | `#f0f0f0` | window background (alias `--bb-app-bg`, `--bg-color`) |
| `--bb-color-surface-raised` | `#252526` | `#f3f3f3` | toolbar, title-bar menus, raised chrome (alias `--header-bg`, `--bb-toolbar-bg`) |
| `--bb-color-surface-panel` | `#1e1e1e` | `#f8f8f8` | panels, output pane (alias `--panel-bg`, `--bb-output-bg`) |
| `--bb-color-surface-sunken` | `#181818` | `#ffffff` | wells, code background (Monaco bg) |
| `--bb-color-surface-overlay` | `#2d2d30` | `#ffffff` | dropdowns, menus, dialogs (alias `--bb-toolbar-dropdown-bg`) |
| `--bb-color-surface-hover` | `#2a2d2e` | `#e4e4e4` | hover on chrome buttons |
| `--bb-color-surface-active` | `#37373d` | `#d8d8d8` | pressed/active chrome |
| `--bb-color-surface-input` | `#3c3c3c` | `#ffffff` | text inputs, selects (alias `--input-bg`) |
| `--bb-color-surface-disabled` | `#2a2a2a` | `#e0e0e0` | disabled surfaces |
| `--bb-color-surface-accent-subtle` | `#3d2d08` | `#f3e9cf` | selected-row wash, accent-tinted badges (alias `--bb-accent-bg`) |

### 1.2 Text

| Token | Dark | Light | Contrast vs surface |
|---|---|---|---|
| `--bb-color-text-primary` | `#d4d4d4` | `#333333` | ≥ 12:1 (alias `--bb-fg`, `--text-color`) |
| `--bb-color-text-secondary` | `#858585` | `#666666` | ≥ 4.5:1 (alias `--text-muted`, `--bb-toolbar-label-fg`, `--bb-toolbar-status-fg`) |
| `--bb-color-text-disabled` | `#5a5a5a` | `#9a9a9a` | decorative only, never for essential info |
| `--bb-color-text-inverse` | `#1e1e1e` | `#ffffff` | text on accent/strong fills |
| `--bb-color-text-on-accent` | `#1e1e1e` | `#ffffff` | text on `--bb-color-accent-strong` |
| `--bb-color-text-link` | `#75beff` | `#0366d6` | links (alias info) |

### 1.3 Accent (brand gold — kept from current tokens.css)

| Token | Dark | Light | Notes |
|---|---|---|---|
| `--bb-color-accent` | `#c8a227` | `#9a7110` | brand accent for text ≥ large / icons / borders. Light value chosen for ≥ 3:1 on `#f0f0f0`; for small text use `accent-strong` |
| `--bb-color-accent-hover` | `#e8b84b` | `#c8a227` | hover (alias `--bb-accent-hover`) |
| `--bb-color-accent-strong` | `#8a6500` | `#8a6500` | button fills (alias `--bb-accent-btn`) |
| `--bb-color-accent-strong-hover` | `#a87c00` | `#a87c00` | (alias `--bb-accent-btn-h`) |
| `--bb-color-accent-subtle` | `#3d2d08` | `#f3e9cf` | tinted backgrounds |
| `--bb-color-accent-glow` | `rgba(200,162,39,.28)` | `rgba(154,113,16,.28)` | focus glow / shadows (alias `--bb-accent-glow`) |

### 1.4 Status

| Token | Dark | Light | Alias |
|---|---|---|---|
| `--bb-color-status-danger` | `#f48771` | `#d73a49` | `--error-color` |
| `--bb-color-status-warning` | `#cca700` | `#9a6700` | `--warning-color` |
| `--bb-color-status-success` | `#89d185` | `#22863a` | `--success-color` |
| `--bb-color-status-info` | `#75beff` | `#0366d6` | `--info-color` |
| `--bb-color-status-danger-subtle` | `rgba(244,135,113,.15)` | `rgba(215,58,73,.10)` | error badges/backgrounds |
| `--bb-color-status-warning-subtle` | `rgba(204,167,0,.15)` | `rgba(154,103,0,.12)` | |
| `--bb-color-status-success-subtle` | `rgba(137,209,133,.15)` | `rgba(34,134,58,.10)` | |
| `--bb-color-status-info-subtle` | `rgba(117,190,255,.15)` | `rgba(3,102,214,.10)` | |

### 1.5 Borders, focus, selection, shadow

| Token | Dark | Light |
|---|---|---|
| `--bb-color-border-subtle` | `#333333` | `#dddddd` |
| `--bb-color-border` | `#444444` | `#cccccc` (alias `--border-color`) |
| `--bb-color-border-strong` | `#555555` | `#aaaaaa` |
| `--bb-color-focus-ring` | `#75beff` | `#0366d6` — **2 px solid, 2 px offset, never removed** |
| `--bb-color-selection-bg` | `#264f78` | `#add6ff` — grid/cell selection wash |
| `--bb-color-selection-outline` | `#ffffff` | `#1e1e1e` — 2 px cell outline per ui-vocabulary.md |
| `--bb-color-elevation` | `rgba(0,0,0,.5)` | `rgba(0,0,0,.12)` — shadow colour for elevation tokens |
| `--bb-color-scrim` | `rgba(0,0,0,.55)` | `rgba(0,0,0,.35)` — modal scrim |
| `--bb-color-splitter` | `#333333` | `#c8c8c8` (alias `--bb-splitter-color`) |

### 1.6 Channel identity (fixed, per-chip — DO NOT restyle)

Sourced **only** from `@beatbax/ui-tokens/channel-meta.ts` (FR-007; 118 FR-014;
`ui-vocabulary.md` §Channel identity). CSS mirrors: `--bb-ch1…ch8` =
`#569cd6, #9cdcfe, #4ec9b0, #ce9178, #dcdcaa, #c586c0, #6a9955, #f44747`;
per-chip mappings (GB/NES/SID/Genesis/SNES + deterministic fallback) live in
`channel-meta.ts`. Theme-independent — channel colours do not change between
light and dark. The generated conformance mockups in `../mockups/` MUST source
the same values (see `../mockups/README.md`); today their local palette has
drifted (debt D13) and regeneration fixes it.

---

## 2. Typography system (Phase 5)

Two families only (FR-010):

- `--bb-font-family-sans`: `Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (UI chrome, panels, dialogs)
- `--bb-font-family-mono`: `'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace` (code editor, tracker cells, step cells, numeric readouts, status-bar coordinates)

Scale (px / weight / line-height / usage):

| Token | Size | Weight | Line-height | Usage |
|---|---|---|---|---|
| `--bb-font-display` | 24 | 700 | 1.2 | empty states, fatal screen |
| `--bb-font-heading` | 18 | 600 | 1.3 | dialog titles, page titles |
| `--bb-font-subheading` | 15 | 600 | 1.35 | section headers, panel headers |
| `--bb-font-body` | 13 | 400 | 1.45 | default UI text |
| `--bb-font-body-strong` | 13 | 600 | 1.45 | labels, emphasized body |
| `--bb-font-body-sm` | 12 | 400 | 1.4 | dense UI, captions in toolbars |
| `--bb-font-caption` | 11 | 400 | 1.35 | captions, tags, badges, step numbers |
| `--bb-font-mono` | 12 | 400 | 1.4 | code/tracker/values (scales with editor zoom) |
| `--bb-font-mono-lg` | 14 | 400 | 1.4 | visualizer readouts |

Rules: letter-spacing `0.04em` on uppercase labels (`.bb-label` class);
numeric readouts always mono; no font-size outside this scale (component-local
exceptions: tracker cell glyphs, which follow the grid cell size — documented
in component-guidelines.md §Tables/Grids).

---

## 3. Spacing, radius, elevation, motion, z-index

- **Spacing** (4 px base): `--bb-space-0:0; -1:2px; -2:4px; -3:6px; -4:8px; -5:12px; -6:16px; -7:20px; -8:24px; -9:32px; -10:40px; -11:48px; -12:64px`
- **Radius**: `--bb-radius-sm:3px; -md:6px; -lg:8px; -pill:999px`
- **Elevation** (shadow colour = `--bb-color-elevation`):
  - `--bb-elevation-1`: `0 1px 2px var(--bb-color-elevation)` (dropdowns)
  - `--bb-elevation-2`: `0 4px 12px var(--bb-color-elevation)` (menus, toasts)
  - `--bb-elevation-3`: `0 8px 32px var(--bb-color-elevation)` (dialogs)
- **Motion**: `--bb-duration-fast:100ms; -normal:200ms; -slow:350ms`;
  `--bb-ease-standard:cubic-bezier(.2,0,0,1)`; `--bb-ease-emphasized:cubic-bezier(.05,.7,.1,1)`.
  Under `prefers-reduced-motion: reduce` **or** `[data-reduce-motion="true"]`:
  all durations → `1ms` (see theme-standard.md §Reduced motion).
- **Z-index scale**: `--bb-z-raised:10; -sticky:100; -dropdown:1000; -modal:2000; -overlay:9000; -toast:10000; -drag-overlay:11000`.
  `--bb-z-overlay` covers fullscreen visualizer and Visual Mode panel overlays;
  `--bb-z-toast` sits above everything except an active drag. The legacy ad-hoc
  values in `styles.css` (9100/9999/10000) migrate to this scale in phase P2.

---

## 4. Design decisions (Phase 11)

Each decision: why / benefit / tradeoff / alternatives / priority.

| # | Decision | Why | Benefit | Tradeoff | Alternatives considered | Priority |
|---|---|---|---|---|---|---|
| DEC-01 | Single token package (`@beatbax/ui-tokens`) as the only colour source | D1: 2,500 hardcoded literals make theming and agent implementation unreliable | One audit point; lint-enforceable; both clients can share | Migration touches every stylesheet | Per-app tokens; CSS-in-JS | P0 |
| DEC-02 | Semantic token names (`surface`/`text`/`accent`/`status`) over component names (`toolbar`/`tracker`) | Components come and go; semantics survive (D1, D9) | Light/dark completeness checkable; new components map mechanically | Slightly more verbose | Keep `--bb-toolbar-*` family | P0 |
| DEC-03 | Keep the gold accent `#c8a227` and dark-first defaults | Brand continuity; music-tool dark default is the established UX | No visual regression in default theme | Light theme accent needs a darker variant for contrast (done: `#9a7110`) | Full rebrand | P2 |
| DEC-04 | Channel colours stay per-chip, theme-independent, single source in `channel-meta.ts` | 118 FR-014 + ui-vocabulary.md made this canonical; FM-1 shares hues | No drift between panels/FM-1 | Light theme keeps saturated hues (checked readable on light surfaces) | Theme-aware channel colours | P0 (preserve) |
| DEC-05 | Breakpoints standardised to 1100 / 1440 only, none below 1024 | D3: ten ad-hoc breakpoints, several dead below min window | Predictable resize behaviour; matches 118 knob rule and ui-vocabulary review widths | Coarser adaptation between 1100–1440 | Keep per-component queries | P1 |
| DEC-06 | Two font families, fixed scale | Tracker/code need mono; chrome needs sans; ad-hoc sizes caused drift | Scale is lint-auditable | Less expressive type | Third (display) family | P1 |
| DEC-07 | 4 px spacing base, 3-step radius | Matches existing dominant values (4/6/8 px, radii 3–8) | Minimal visual change during migration | — | 8 px base | P1 |
| DEC-08 | **Base UI (`@base-ui-components/react`, MIT) is the headless primitive core** (+ `@floating-ui/react-dom`, MIT); **no styled framework** (no MUI/Chakra/Mantine/Ant/Headless-UI); brand/domain components stay custom. Decision 2026-12-13, evidence in feature 122 `research.md` | Hand-rolling focus traps/ARIA menus/sliders is our biggest WCAG risk; Base UI gives battle-tested behaviour (React 19, Tailwind v4 `data-slot`) while our tokens own all styling | Correct a11y behaviour out of the box; smaller bundles than Radix per component; typed APIs; fully token-styled | Library DOM changes can break CSS/tests → pin versions, per-primitive snapshot tests, upgrade PRs with axe re-run; CI license allowlist | Writing all primitives in-repo (original DEC-08) — rejected: a11y-correct dialog/menu/slider is hundreds of lines each and easy to get wrong; Radix wholesale — rejected in favour of Base UI (active maintenance, smaller per-component gzip); styled frameworks — rejected: they fight the token layer | P0 |
| DEC-09 | Toasts bottom-right above status bar, banners in-flow, blocking errors modal | Separates transient vs. persistent vs. blocking per Nielsen severity | Clear information hierarchy | — | All-modal; all-toast | P2 |
| DEC-10 | Strangler migration, no big-bang rewrite of the imperative shell | D2: big-bang risks regressions in a production IDE | Each phase ships independently; tests guard | Dual architecture persists during migration (time-boxed) | Big-bang | P0 |
| DEC-11 | Conformance mockups become generated artifacts (`specs/global/mockups/src/` + `generate.mjs`/`capture.mjs`/`check.mjs`), colours sourced from `ui-tokens` tokens + `channel-meta.ts` | D13: hand-maintained mockups drifted from canonical channel colours; static PNGs rot silently | Mockups always match the shipped token layer; drift fails CI via `check.mjs` (determinism, constitution VI) | Generator + page sources to maintain; capture needs Playwright | Keep static HTML, document palette manually | P1 |
