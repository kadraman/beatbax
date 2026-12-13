# Implementation Plan: Desktop UX design system and UX standard

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-13 | **Branch**: `feat/122-desktop-ux-design-system`

## Summary

Land the 122 standard as code: extend `@beatbax/ui-tokens` into the single
semantic token source (both themes), consolidate theme switching into one React
`ThemeProvider`, standardise the shell (breakpoints 1100/1440, min 1024×700,
aria-live status bar, toast region, per-display restore), build the
`design-system/components/` primitive set with tests, and migrate the existing
imperative shell/panels incrementally (strangler). CLI and web-lite untouched.

## Technical context

- **Packages / surfaces**: `packages/ui-tokens` (tokens.css, tokens.ts),
  `packages/app-core` (stores: settings/theme; shortcuts registry — read-only
  for this feature), `apps/desktop` (renderer + main + eslint config + scripts),
  tests under `apps/desktop/tests` + `tests/e2e`.
- **Language**: TypeScript (strict), ESM. Renderer: React 19, Tailwind v4,
  nanostores. Main: Electron.
- **Testing**: Jest (`npm -w @beatbax/desktop run test`), Playwright e2e
  (`test:e2e`), token-audit + contrast scripts (new), repo `npm test`.
- **Client profile**: `desktop-full` only. web-lite and CLI unchanged (FR-014).
- **Performance / constraints**: no new runtime deps (DEC-08); CSS custom
  properties on `:root`; theme switch must not cascade re-renders; keep e2e
  budget. Visual conformance for Visual Mode pages stays with
  `specs/global/mockups/` (117 SC-005, 121).

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — UI-only spec; no
  engine/AST/ISM/scheduler/expansion changes.
- [x] AST / ISM / scheduler / expansion impact identified: **none** (N/A).
- [x] Plugins remain isolated; core does not gain plugin dependencies — tokens
  package gains no deps; app-core changes limited to new UI atoms (settings),
  no plugin imports.
- [x] Determinism and compatibility preserved — no behavior change to parse /
  expand / schedule / export; migration is visual/structural with tests.
- [x] Tests planned for new behavior — see tasks.md (unit + audit + contrast +
  e2e per phase).

**Exceptions**: none.

## Project structure

New/changed:

- `packages/ui-tokens/src/tokens.css` — full semantic set, both themes (extended)
- `packages/ui-tokens/src/tokens.ts` — typed token names + `cssVar()` + contrast pairs (new)
- `packages/ui-tokens/src/index.ts` — re-exports
- `packages/app-core/src/stores/settings.store.ts` — add `settingReduceMotion` atom
- `apps/desktop/src/renderer/src/design-system/` — tokens.ts, theme/
  (ThemeProvider.tsx, useTheme.ts), components/ (primitives + css + tests),
  icons.tsx, a11y/, utils/cx.ts (new tree)
- `apps/desktop/src/renderer/src/layouts/DesktopShellLayout.tsx` (new)
- `apps/desktop/src/renderer/src/features/` — migrated panels, one per PR (new tree)
- `apps/desktop/src/renderer/src/main.tsx` — wrap root in ThemeProvider
- `apps/desktop/src/renderer/src/lib/theme-manager.ts` — deleted in P1 (replaced)
- `apps/desktop/src/main/index.ts` — per-display window restore/clamping
- `apps/desktop/scripts/audit-tokens.mjs`, `scripts/generate-monaco-themes.mjs` (new)
- `apps/desktop/.eslintrc*` — `no-hardcoded-color` rule + allowlist file
- `apps/desktop/tests/` — unit tests; `tests/e2e/` — theme + a11y (axe) specs
- `specs/global/mockups/src/` — page sources + template + mockup-theme adapter (new);
  `specs/global/mockups/generate.mjs`, `capture.mjs`, `check.mjs` (new);
  generated `NN-*.html`, `index.html`, `vocab.css`, `png/` regenerated (FR-015);
  `mockups:check` wired into the test path
- Legacy `components/`, `lib/`, `styles.css` — shrink over P4; no new files

## Implementation

### Phase P0 — Token foundation (blocks everything)
Extend tokens.css to the design-system.md tables (both themes), add tokens.ts,
audit script, contrast test, ESLint rule with an allowlist seeded from current
violations (owner + expiry per entry). No component changes yet.

### Phase P1 — Theme consolidation
ThemeProvider + useTheme per theme-standard.md; wrap in main.tsx; delete
ThemeManager; Monaco themes generated from tokens; `settingReduceMotion` +
`[data-reduce-motion]`; retire `theme:changed` after grep-audit; tests + e2e.

### Phase P2 — Shell standard
DesktopShellLayout implementing ux-standard.md §3; breakpoints 1100/1440;
delete sub-1024 media queries; splitter `role="separator"` keyboard resize;
status bar `role="status"`; toast region + Toast primitive; main-process
per-display restore; title bar unchanged visually.

### Phase P3 — Primitives + a11y
Add Base UI (`@base-ui-components/react`, decided 2026-12-13, per research.md) + `@floating-ui/react-dom`;
fallback) + `@floating-ui/react-dom`; add `scripts/check-licenses.mjs` CI
allowlist (MIT/Apache-2.0/BSD); build the 17 primitives in
`design-system/components/` as token-styled adapters over the library where
it covers the component (FR-017), custom where brand/domain-specific;
co-located CSS/tests; a11y helpers; fix all 23 `outline: none`; forced-colors
block; axe e2e.

### Phase P4 — Incremental migration
One surface per PR (toolbar → transport → page switcher → bank drawer →
panels → settings), moving code into `features/`, deleting emptied legacy
files; `styles.css` shrinks phase by phase; channel colours never touched
(FR-007). Each PR: lint + jest + e2e green, both themes, keyboard pass.

### Phase P4c — Seamless shell (FR-016)
Merge `DesktopToolbar` + `DesktopTransportBar` into
`features/app-bar/` (one 46 px app bar; cut-down transport strip on the right,
present in both modes); turn `DesktopChannelMixer` into the workspace-bottom
mix rail (`features/mix-rail/`, collapsible, auto-collapse when the step
editor is tall); route Help/Copilot/Visualizer dock-in-Code / overlay-in-Visual
via the existing overlay host; e2e asserts the transport strip in both modes.

### Phase P4b — Mockup regeneration (FR-015)
Scaffold `specs/global/mockups/src/` (page definitions from today's inline
scripts, shared template from `vocab.js`, `mockup-theme.css` adapter importing
`@beatbax/ui-tokens/tokens.css` with channel colours from `channel-meta.ts`);
`generate.mjs` emits the six `NN-*.html` + `index.html` + `vocab.css`
deterministically; `capture.mjs` (Playwright) regenerates `png/` at 1024/1920
px in both themes; `check.mjs` diffs regeneration and is wired into the test
path. Regenerate all outputs and fix the channel-palette drift (D13). Runs
after P0 (needs the token layer) and before/with P4 so 120/121 conformance
reviews compare against token-accurate mockups.

### Phase P5 — Polish / separate specs
STATUS.md updates; web-lite alignment spec opened separately (FR-014);
move folder to `specs/complete/` on ship.

## Risks

See EXECUTIVE_SUMMARY.md §10 — top risks: missed literals (audit+snapshots),
light-theme contrast (contrast test), menu drift (shared item source test),
agent non-compliance (lint + review gate).
