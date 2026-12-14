# EXECUTIVE_SUMMARY.md — Final deliverable (Phase 12)

Feature spec **122** — `specs/complete/122-desktop-ux-design-system/`. The
normative standards this feature implements live at
[`specs/global/ux/`](../../global/ux/) (living documents, not archived with this
feature).

## 1. Executive summary

BeatBax Desktop has a solid product shape — Visual/Code modes, a five-page
composition workspace, a real shell (custom title bar, toolbar, resizable
panes, status bar), a working light/dark switch, and a canonical channel-colour
source — but its UI is built on **~2,500 hardcoded colour literals**, a hybrid
imperative-shell + React-island architecture with no target structure, ten ad-hoc
breakpoints, partial ARIA (411 attributes) with 23 unguarded `outline: none`, and
zero reduced-motion support. Feature 122 converts the accumulated conventions
into five binding documents — [ux-standard.md](../../global/ux/ux-standard.md),
[design-system.md](../../global/ux/design-system.md), [component-guidelines.md](../../global/ux/component-guidelines.md),
[theme-standard.md](../../global/ux/theme-standard.md), [agent-rules.md](../../global/ux/agent-rules.md) — so
that screens stay consistent, WCAG 2.2 AA is the default, themes switch
reliably, and AI agents can implement UI without design judgement calls.
CLI and web-lite are untouched (FR-014); web-lite alignment is a separate future
spec.

## 2. Current-state assessment

See ux-standard.md §1 for the full evidence tables. Headline: visual system =
tokens.css (`--bb-*`) + legacy aliases + 2,429 hex in `styles.css`; UX =
page-based Visual Mode + tabbed Code Mode, single window 1440×960 (min
1024×700), custom frameless chrome off-macOS; technical = React 19 root +
imperative workspace + React islands via `mountReactRoot`, Tailwind v4 +
one 13k-line stylesheet, nanostores, contextIsolated sandboxed preload, native
menu on macOS + renderer menu bar elsewhere. Debt register D1–D12 in
ux-standard.md §1.4.

## 3. Target UX architecture

- 12 principles (ux-standard.md §2): desktop productivity first, consistency
  over inventiveness, recognition over recall, progressive disclosure,
  contextual actions, predictable navigation, minimal cognitive load,
  token-driven, accessible by default, one document/two modes, deterministic
  feedback, agent-implementable.
- Shell standard (ux-standard.md §3): 4-row grid; 32 px title bar; **one 46 px
  app bar** carrying the cut-down transport strip in both Visual and Code
  modes; workspace with bank drawer / pages / step editor + knob bar and a
  collapsible bottom **mix rail**; `aria-live` status bar; min 1024×700;
  breakpoints **1100 / 1440
  only**; per-display window restore; toasts bottom-right, banners in-flow,
  blocking errors modal.

## 4. Design system

design-system.md: full semantic token tables for light + dark (surfaces, text,
accent, status, borders/focus/selection, channel identity preserved from
`channel-meta.ts`); typography (2 families, 8-step scale); spacing (4 px base),
radius, elevation, motion, z-index; decisions DEC-01…DEC-10 with
why/benefit/tradeoff/alternatives/priority.

## 5. Component library specification

component-guidelines.md §1: 17 component classes (Button, IconButton, Dialog,
Forms, Table, List, Tree, Sidebar/Drawer, Tabs, Card, Panel, Menu, Tooltip,
Toast, Progress + App bar/transport strip + Mix rail) each with purpose, usage,
states, tokens, a11y. Built as token-styled adapters under
`design-system/components/` over the allowlisted headless library (Base UI, decided 2026-12-13, per research.md) for a11y-heavy behaviour;
brand/domain components custom (DEC-08, FR-017). No styled framework; CI
license allowlist.

## 6. Accessibility framework

component-guidelines.md §2: WCAG 2.2 AA checklist (contrast pairs, 2 px focus
ring never removed, 24×24 targets, focus trap/restore, ARIA patterns,
aria-live announcements, reduced motion, forced-colors, keyboard map). axe-core
in e2e + keyboard walkthrough at 1024/1280/1920 in both themes.

## 7. Theme architecture

theme-standard.md: single mechanism — `data-theme` + `color-scheme`; full token
set per theme in `ui-tokens/tokens.css`; typed `tokens.ts`; React `ThemeProvider`
absorbing `ThemeManager` (retires the 5-channel state, D5); `'system'` follows
OS live; Monaco themes generated from the same tokens; runtime-switchable with no
component colour state; token-audit + contrast tests.

## 8. Agent implementation rules

agent-rules.md: folder structure (`design-system/`, `features/`, `layouts/`),
naming, nanostores-only state, styling bans (hardcoded colours, `innerHTML`
icons, `outline:none`), a11y requirements, forbidden patterns, PR checklist.
Enforced by the `no-hardcoded-color` ESLint rule + token-audit script.

## 9. Migration roadmap

Strangler pattern, no big-bang (DEC-10). Detailed tasks in
[tasks.md](tasks.md).

| Phase | Content | Exit criterion | Priority |
|---|---|---|---|
| P0 Token foundation | Full semantic token set in `ui-tokens` (both themes), `tokens.ts`, audit script, contrast test, `no-hardcoded-color` lint | SC-001, SC-002 green on current code with allowlist | P0 |
| P1 Theme consolidation | `ThemeProvider` replaces `ThemeManager`; retire class/EventBus channels; Monaco generated themes; reduce-motion setting | SC-003 green; D5 closed | P0 |
| P2 Shell standardisation | 4-row shell as `DesktopShellLayout`; breakpoints 1100/1440 only; delete sub-1024 media queries; splitter aria; status bar `aria-live`; toast region; multi-monitor restore in main | SC-004 axe+keyboard pass; D3/D8/D10 closed | P1 |
| P3 Primitives + a11y | Button/IconButton/Dialog/Menu/Tabs/Tooltip/Toast/Form primitives in `design-system/components/` with tests; a11y helpers (focus trap, roving tabindex); fix 23 `outline:none`; forced-colors block; reduced-motion | Component tests green; D4/D6/D11 closed | P1 |
| P4 Incremental migration | Move toolbar → transport → page switcher → panels (one per PR, strangler) from `components/`+`lib/` into `features/`; retire legacy files as they empty; channel colours untouched | Zero new files in legacy dirs; styles.css shrinks to zero | P2 |
| P4b Mockup regeneration (FR-015) | Turn `specs/global/mockups/` into generated artifacts: `src/` page sources + theme adapter importing `ui-tokens` (channel colours from `channel-meta.ts`), `generate.mjs`/`capture.mjs`/`check.mjs`, regenerate HTML + PNGs (1024/1920, both themes), wire `mockups:check` into tests | SC-007: byte-identical `mockups:check`; drift D13 closed | P1 |
| P4c Seamless shell (FR-016) | Merge toolbar + transport bar into one app bar with the cut-down transport strip (both modes); mixer → collapsible bottom mix rail; Help/Copilot dock in Code mode, overlay in Visual | SC-008: e2e asserts transport in both modes, mix-rail collapse, dock/overlay routing; D14 closed | P1 |
| P5 Web-lite alignment (separate spec) | New spec to adopt the token layer in `apps/web-ui` (1,646 hex there today); no behaviour change | Its own spec folder; out of scope here | P3 |

## 10. Technical risk assessment

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Token migration misses a hardcoded colour → visual regression in a corner screen | Medium | Medium | Audit script + allowlist with owner+expiry per entry; visual e2e snapshots at 1024/1280/1920 both themes before/after each phase |
| Light theme contrast failures (gold accent on light bg) | Medium | Medium | Contrast test on mandatory pairs (theme-standard.md §5); darker light-accent `#9a7110` + `accent-strong` for small text (DEC-03) |
| Hybrid architecture makes a migration PR touch imperative + React code | Medium | Medium | Strangler rule: one surface per PR; `mountReactRoot` handles kept until shell lands in P2 |
| Retiring EventBus `theme:changed` breaks a listener | Low | Medium | grep-audit all `theme:changed` consumers in P1 before deleting; atom covers them |
| macOS native menu vs renderer menu drift during primitive work | Medium | Low | Shared item source (`shared/electron-api.ts` MenuAction + shortcuts registry) already exists; add a test that both menus render the same labels |
| `forced-colors`/high-contrast untested on real Windows HC themes | Medium | Low | Add a Playwright forced-colors emulation pass in P3 |
| Agent non-compliance with agent-rules.md | Medium | High | Lint rules (colours, outline) + PR checklist + review gate (FR-012); dogfood SC-006 |
| Unvetted or wrongly-licensed dependency enters via a UI library | Medium | High | Hard allowlist (Base UI + Floating UI only; a single Radix package only via spec amendment), CI `check-licenses.mjs` (MIT/Apache-2.0/BSD), pinned versions, per-primitive snapshot tests on upgrade (research.md §4) |
| Scope creep into web-lite/CLI | Low | High | FR-014 + constitution VIII; web-lite gets its own spec (Phase P5) |
| Generated mockups drift again after 122 (hand edits, token change without regen) | Medium | Medium | `mockups:check` in the test path fails on drift; generated-file headers say DO NOT EDIT; FR-015 requires same-PR regen |
| Performance: CSS-variable indirection vs literals | Negligible | Low | Custom properties on `:root` are fast; no per-frame reads; measure in e2e budget |
