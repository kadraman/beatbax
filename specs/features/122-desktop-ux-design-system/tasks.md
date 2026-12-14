# Tasks: Desktop UX design system and UX standard

**Input**: [spec.md](spec.md), [plan.md](plan.md), and the five living standard
docs at [`specs/global/ux/`](../../global/ux/).

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase P0: Token foundation (blocks all)

- [ ] T001 [US1,US4] Extend `packages/ui-tokens/src/tokens.css` to the full semantic token set (surfaces/text/accent/status/borders/focus/selection + space/radius/elevation/font/duration/z) for `[data-theme="dark"]` and `[data-theme="light"]`, per design-system.md §1–§3; keep `--bb-ch1…8`; keep `@custom-variant` + `@theme` bridge — `packages/ui-tokens/src/tokens.css`
- [ ] T002 [US1,US4] [P] Add `packages/ui-tokens/src/tokens.ts`: typed token-name constants, `cssVar(name)`, contrast-pair list; re-export from `packages/ui-tokens/src/index.ts`
- [ ] T003 [US1] [P] Add `apps/desktop/scripts/audit-tokens.mjs`: dark/light parity check + hardcoded-colour scan of renderer sources with allowlist file `apps/desktop/scripts/color-allowlist.json` (owner+expiry per entry); wire into `apps/desktop/package.json` scripts
- [ ] T004 [US1] [P] Add contrast unit test over design-system.md mandatory pairs (WCAG ≥4.5:1 text / ≥3:1 non-text) — `packages/ui-tokens/tests/contrast.test.ts` (or desktop tests dir per existing layout)
- [ ] T005 [US4] Add ESLint `no-hardcoded-color` rule to `apps/desktop` config banning `#hex`/`rgb(`/`hsl(` in ts/tsx/css outside `tokens.css` + allowlist

**Checkpoint**: SC-001/SC-002 green with allowlist seeded from current violations.

## Phase P1: Theme consolidation

- [x] T010 [US2] Create `apps/desktop/src/renderer/src/design-system/theme/ThemeProvider.tsx` + `useTheme.ts` per theme-standard.md §3; wrap root in `main.tsx`
- [x] T011 [US2] Add `settingReduceMotion` atom to `packages/app-core/src/stores/settings.store.ts`; stamp `data-reduce-motion` in provider; CSS reduced-motion blocks in tokens.css
- [x] T012 [US2] Add `apps/desktop/scripts/generate-monaco-themes.mjs` generating `beatbax-dark`/`beatbax-light` from tokens; call from build
- [x] T013 [US2] Delete `lib/theme-manager.ts`; grep-audit and migrate all `theme:changed` consumers to `useStoreValue(settingTheme)`; update `App.tsx`/`desktop-workspace.ts` wiring
- [x] T014 [US2] Unit tests for ThemeProvider (resolve/persist/system-follow/data-theme/Monaco mock) — `apps/desktop/tests/theme-provider.test.ts(x)`; Playwright theme-toggle e2e — `apps/desktop/tests/e2e/theme-switch.spec.ts`

**Checkpoint**: SC-003 green; D5 closed.

## Phase P2: Shell standard

- [x] T020 [US5] Create `layouts/DesktopShellLayout.tsx` implementing the 4-row grid (title 32 px / toolbar / workspace / status) per ux-standard.md §3; wire hosts in `App.tsx`/`DesktopWorkspaceShell.tsx`
- [x] T021 [US5] Standardise breakpoints: keep only 1100/1440 in `styles.css`; delete sub-1024 media queries; document `--bb-bp-compact/--bb-bp-wide`
- [x] T022 [US3,US5] Splitters: `role="separator"`, `aria-orientation`, `aria-valuenow`, arrow-key resize — `components/shell/layout.ts`
- [x] T023 [US3] Status bar `role="status" aria-live="polite"`; toast region bottom-right (above status bar) + `Toast` primitive + toasts for export/save/plugin events — `components/shell/status-bar.ts`, `design-system/components/Toast.tsx`
- [x] T024 [US5] Main-process per-display window restore + clamp to workArea — `apps/desktop/src/main/index.ts` (`attachWindowStateEvents`)
- [x] T025 [US3] `forced-colors` block in base styles; fix all 23 `outline: none` in `styles.css` (replace with focus ring)

**Checkpoint**: SC-004 axe + keyboard walkthrough pass at 1024/1280/1920 both themes; D3/D4/D8/D10/D11 closed.

## Phase P3: Primitives + component library

- [x] T029 [US1,US4] [P] Add decided deps per research.md §6: `@base-ui-components/react` (Base UI) + `@floating-ui/react-dom` (Radix only via spec amendment for a missing primitive) to `apps/desktop/package.json`, pinned; add `apps/desktop/scripts/check-licenses.mjs` CI allowlist (MIT/Apache-2.0/BSD) wired into the test path
- [x] T030 [US1,US3,US4] [P] Scaffold `design-system/`: `utils/cx.ts`, `icons.tsx` (typed registry from `utils/icons.ts` paths), `a11y/` helpers (focus trap, roving tabindex)
- [x] T031 [US1,US3] [P] Primitives Button, IconButton, Tooltip, Progress — `design-system/components/`
- [x] T032 [US1,US3] [P] Primitives Dialog, Menu, Tabs, Toast — `design-system/components/`
- [x] T033 [US1,US3] [P] Primitives Form fields (input/number/select/checkbox/radio/slider), List, Tree, Card, Panel — `design-system/components/`
- [x] T034 [US3,US4] Co-located Jest test per primitive (roles, states, keyboard) — `design-system/components/*.test.tsx`; for library-backed primitives (Dialog/Menu/Tabs/Tooltip/Toast/forms/Slider/Popover) the adapter test asserts ARIA wiring + token-only styling, with library DOM snapshot-pinned
- [x] T035 [US3] axe-core e2e on shell + one dialog + one toast — `apps/desktop/tests/e2e/accessibility.spec.ts`

**Checkpoint**: every component-guidelines.md §1 component has a primitive, docs, tests.

## Phase P4: Incremental migration (strangler — one surface per PR)

- [x] T040 [US1,US4] Migrate toolbar to `features/toolbar/DesktopToolbar.tsx` on primitives; delete old path
- [x] T041 [US1] Transport bar → `features/transport/` (incl. `rotary-knob` colour tokens)
- [x] T042 [US1] Page switcher + bank drawer → `features/`
- [x] T043 [US1] Panels one by one (Pattern grid, Song page, Mixer, Visualizer, Instrument editor, Tracker, Copilot, Settings) → `features/<name>/`; channel colours via `channel-meta.ts` only (FR-007)
- [x] T044 [US1] Retire emptied legacy files; shrink `styles.css` to zero; remove allowlist entries as fixed
- [x] T045 [US2] Verify both themes + runtime switch on every migrated surface (snapshot per surface)

**Checkpoint**: no new files under legacy `components/`/`lib/`; SC-005 full test suite green.

## Phase P4b: Mockup regeneration (FR-015)

- [x] T046 Scaffold `specs/global/mockups/src/`: move page definitions out of the six HTML files into `src/pages/*.mjs`, shared template/helpers from `vocab.js` into `src/template.mjs`, and write `src/mockup-theme.css` importing `packages/ui-tokens/src/tokens.css` with channel colours from `@beatbax/ui-tokens/channel-meta.ts` (fixes drift D13)
- [x] T047 Add `specs/global/mockups/generate.mjs` — deterministically emits `NN-*.html`, `index.html`, `vocab.css` (stable ordering, no timestamps)
- [x] T048 [P] Add `specs/global/mockups/capture.mjs` — Playwright PNG captures into `png/` at 1024 and 1920 px, `[data-theme="dark"]` and `[data-theme="light"]`
- [x] T049 [P] Add `specs/global/mockups/check.mjs` (regenerate to temp + byte-diff) and wire `mockups:check` into the test path; regenerate all mockup outputs; update `specs/global/mockups/README.md` workflow notes

**Checkpoint**: SC-007 green — `mockups:check` byte-identical, both themes, canonical channel colours.

## Phase P4c: Seamless shell — app bar, mix rail, mode routing (FR-016)

- [x] T055 Build `features/app-bar/` AppBar + transport-strip primitives per component-guidelines.md §1.16 (transport strip present in Visual AND Code mode); migrate toolbar+transport actions into it; delete `components/workspace/DesktopToolbar.tsx` + `DesktopTransportBar.tsx`
- [x] T056 Migrate `DesktopChannelMixer.tsx` → `features/mix-rail/` bottom strip per §1.17 (channel colours from `channel-meta.ts`, `role="meter"`, M/S, collapse/expand, auto-collapse when step editor tall); update Panels menu entry
- [x] T057 Mode routing: Help/Copilot/Visualizer dock as right-pane tabs in Code mode, overlay in Visual mode (rehost via `bb-panel-overlay-host`, no duplication) — ux-standard.md §3.1a
- [x] T058 [P] Playwright e2e: transport strip visible + functional in both modes; mix rail collapse/expand; dock-vs-overlay routing — `apps/desktop/tests/e2e/seamless-shell.spec.ts`

**Checkpoint**: SC-008 green; D14 closed; mockups still conformance-true after regen.

## Phase P5: Polish

- [x] T050 [US4] Dogfood: build one new demo component strictly per agent-rules.md; verify SC-006
- [x] T051 Open separate web-lite alignment spec (FR-014; D12) — do not implement here
- [x] T052 Update `specs/STATUS.md`; user-facing docs under `docs/ui/` if behavior changed
- [ ] T053 Move this folder to `specs/complete/122-desktop-ux-design-system/` and update STATUS.md when shipped
