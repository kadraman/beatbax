# Research: open-source UI component libraries for BeatBax Desktop

Input to feature 122, decision DEC-08 (design-system.md). Question: which
OSS UX/UI components can we reuse instead of writing every primitive from
scratch, while staying lightweight and license-compatible?

Research date: 2026-12-13. Sources: npm/package metadata and vendor docs
via web search (see §5).

## 1. Constraints (from the repo)

| Constraint | Source | Consequence |
|---|---|---|
| Project license is **MIT** (`LICENSE`, all `package.json` say MIT) | repo root | Compatible deps: MIT, Apache-2.0, BSD-2/3-Clause. Avoid GPL/LGPL/AGPL and commercial/“source-available” licenses. Apache-2.0 deps need NOTICE attribution. |
| React 19 (`react ^19.2.1`), Vite, Tailwind v4, nanostores | constitution VIII; `apps/desktop/package.json` | Library must support React 19 (incl. concurrent features) and be style-agnostic or Tailwind-v4-native. |
| Token-driven styling (`--bb-*`), zero hardcoded colours (FR-001) | design-system.md | Library must be **headless/unstyled** (or easily themed via CSS vars/data attributes). Styled frameworks fight the token layer. |
| Renderer is a **sandboxed Electron** page (`sandbox: true`, `contextIsolation`, CSP `connect-src 'self'`) | `main/index.ts` | Pure-DOM JS only — no Node APIs, no network. All candidates below qualify. |
| WCAG 2.2 AA is the floor (FR-005) | component-guidelines.md §2 | Library must implement ARIA patterns correctly (dialog focus trap, menu roving focus, slider ARIA, etc.). Hand-rolling these is our biggest correctness risk today. |
| Agent-implementable (FR-012) | agent-rules.md | Stable, typed, documented APIs; no magic. |
| Bundle size matters but Electron tolerates more than web | — | Target: headless primitives, tree-shakeable, per-component imports. A few dozen kB gzip total is fine; hundreds is not. |

## 2. Candidates evaluated

| Library | License | React 19 | Style model | Weight | Verdict |
|---|---|---|---|---|---|
| **Base UI** (`@base-ui-components/react`) | **MIT** | Yes (17–19) | Headless; emits semantic DOM + `data-*`/`data-slot` attrs; Tailwind v4-native; actively maintained (MUI team), v1 stable 2026, default primitive layer for new shadcn/ui | Dialog ≈ 6.4 kB gzip; tree-shakeable per part | **Recommended core** |
| **Radix Primitives** (`@radix-ui/*`) | **MIT** | Yes (16.8–19) | Headless per-package primitives | Dialog ≈ 9.2 kB gzip; ~3–13 kB per component; maintenance slowed post-WorkOS | Strong alternative; larger ecosystem (shadcn), slightly heavier per component |
| **Ark UI** (`@ark-ui/react`) | MIT | Yes | Headless, but built on **zag.js/xstate** state machines | +~15 kB runtime for the state layer | Capable, but the extra runtime is unjustified when Base UI/Radix cover the same patterns |
| **React Aria Components** (Adobe) | Apache-2.0 (compatible, needs NOTICE) | Yes | Headless hooks/components; strongest WCAG conformance (Adobe a11y team) | Heavier; legacy Emotion styling path | Excellent a11y, heavier + attribution overhead; keep as reference for ARIA patterns |
| **Kobalte** | MIT | **SolidJS only** | — | — | Not applicable (we are React) |
| **Zag.js** (standalone) | MIT | via adapters | State machines only | small | Optional underpinning if we ever need a custom primitive (e.g. rotary knob drag) |
| **Floating UI** (`@floating-ui/react-dom`) | **MIT** | Yes | Positioning engine only (no components) | ~few kB gzip | **Adopt** for menus/popovers/tooltips/dialogs anchoring — positioning + collision is fiddly to hand-roll |
| **cmdk** | **MIT** | Yes | Unstyled command palette | ~5 kB gzip | Optional; only if we add a command palette (not currently specced) — skip for now |
| **react-hotkeys-hook** | MIT | Yes | Hook | tiny | Not needed — `app-core/shortcuts` registry already owns shortcuts |
| **MUI / Chakra / Mantine / Ant Design / Headless UI (Tailwind Labs)** | MIT | yes | **Styled** frameworks | 100 kB–1 MB+ | Rejected: opinionated styling conflicts with the token-driven design system and FR-001; Headless UI is Tailwind-specific styled primitives, same problem |
| Heroicons (already vendored as `utils/icons.ts`) | MIT | n/a | inline SVG | 0 | Keep; icons are already solved |

## 3. Recommendation

**Adopt a small, headless core — Base UI as primary, Radix Primitives as the
approved alternative — plus Floating UI for positioning. No styled framework.
Everything brand/domain-specific stays custom.**

Mapping to our 17 component standards (component-guidelines.md §1):

| Our component | Build | Why |
|---|---|---|
| Dialog/Modal | **Base UI Dialog** wrapped in `design-system/components/Dialog.tsx` styled from tokens | Focus trap/Esc/restore are exactly what we must not hand-roll (WCAG) |
| Menu (bar, context, dropdown) | **Base UI Menubar/Menu** + Floating UI positioning | Roving focus, submenus, accelerators display stay ours |
| Tabs | **Base UI Tabs** | Roving tabindex built in |
| Tooltip | **Base UI Tooltip** + Floating UI | — |
| Toast/Notification | **Base UI Toast** (or Radix Toast) | `aria-live` region semantics built in |
| Forms: select, checkbox, radio, switch, slider | **Base UI** equivalents | ARIA wiring built in |
| Slider / rotary knob | **Base UI Slider** for the linear case; **custom rotary knob** (pointer-drag gesture, one-drag-one-undo per 118) possibly over a zag machine | Domain gesture, keep custom |
| Popover/combobox (search in bank drawer) | **Base UI Popover/Combobox** + Floating UI | — |
| Button / IconButton | **custom** (trivial, brand-critical: accent tokens) | 30 lines, fully token-driven |
| Text/number inputs | **custom** (label + invalid states per checklist) | trivial |
| App bar + transport strip, Mix rail, bank drawer/tree, step cells, tracker grid, visualizer, panels/cards/lists layout | **custom** | Domain-specific (music) or layout chrome; styled from tokens |

Rules that follow (updates to agent-rules.md / DEC-08):

1. `design-system/components/*` are **thin adapters** over the allowlisted
   library: they import tokens via CSS classes only, never inline styles or
   hardcoded colours, and re-export typed props.
2. Allowlisted packages: `@base-ui-components/react` (or `@radix-ui/*` if the
   maintainer prefers Radix — pick **one**, not both), `@floating-ui/react-dom`.
   Anything else needs a spec amendment + license check.
3. License audit: add `license-checker`-style script to CI (`scripts/check-licenses.mjs`)
   asserting every dependency is in an allowlist (MIT/Apache-2.0/BSD); fails on
   GPL/LGPL/AGPL/unknown.
4. Pin exact-ish versions (`^` with lockfile), since primitives' DOM output
   affects our CSS selectors; snapshot tests per primitive catch regressions.
5. Do NOT adopt shadcn/ui as a registry dependency — we copy the *pattern*
   (adapter components), not the CLI/registry dependency chain.

## 4. Risks

| Risk | Mitigation |
|---|---|
| Library DOM/ARIA changes break our CSS or tests | Pin versions; per-primitive Jest + e2e snapshots; upgrade in its own PR with axe re-run |
| Two sources of truth (library behaviour vs our checklist) | Our checklist (component-guidelines.md §2) remains normative; library satisfies it, we verify, we don't relax it |
| License drift of a transitive dep | CI license allowlist script (above) |
| Bundle creep | Per-component imports only; `vite-bundle-visualizer`-style check in desktop build; tree-shaking verified in build output |
| Agent confusion about what to import | agent-rules.md allowlist + adapter rule: components import from `design-system/components`, never from the library directly |
| React 19 concurrent edge cases | Base UI and Radix both support React 19; run the desktop e2e suite on upgrade |

## 5. Sources (2026-12 web research)

- Radix Primitives: MIT, React 16.8–19, per-package tree-shaking, ~3.1–13.3 kB gzip per component — pkgsearch.dev/radix-ui; radix-ui/primitives GitHub (maintained by WorkOS).
- Base UI vs Radix 2026: both MIT; Base UI React 17–19, Tailwind v4 `data-slot`, actively maintained, default for new shadcn/ui since mid-2026; dialog ≈6.4 kB gzip vs Radix ≈9.2 kB — shadcndeck.com, we.inc, adminlte.io comparisons.
- Ark UI: MIT but adds zag.js/xstate runtime ~15 kB — bundlephobia-style comparisons.
- React Aria Components: Apache-2.0, Adobe, strict WCAG 2.1/2.2 AA — adobe/react-spectrum.
- Kobalte: MIT but SolidJS-only — kobaltedev/kobalte.
- Zag.js MIT, Floating UI MIT, cmdk MIT, react-hotkeys-hook MIT — respective GitHub LICENSE files.

## 6. Decision (maintainer, 2026-12-13)

**Base UI (`@base-ui-components/react`) is the single headless core**, with
`@floating-ui/react-dom` for positioning. DECIDED — not pending. Radix
Primitives is *not* adopted wholesale; a single Radix package may be added
only for a specific primitive Base UI lacks (e.g. Hover Card, Context Menu),
via a spec amendment + license allowlist update. Everything else per §3.

## 7. Mockup coverage gap — follow-up specs needed (2026-12-13, post-P4c review)

New mockups 07–12 in `specs/global/mockups/` cover the screens that had no
visual reference. They are mockups only — no implementation. Assessment of
whether each needs its own feature spec:

| Mockup | Screen | Existing coverage | New spec needed? |
| --- | --- | --- | --- |
| 07-code-editor-copilot | Code mode: editor + Copilot dock + Problems/Output | 116 (modes), 115 (copilot midi config) cover behaviour; **no visual/UX conformance spec** for the dock layout, Copilot chat affordances, Problems/Output pane | **Yes** — "code-mode dock conformance" (right-pane tabs, bottom pane, Copilot chat UX per component-guidelines §1.x) |
| 08-settings | Settings window | 118 shipped settings UI; **no conformance spec** for nav + token-driven form controls per mockup 08 | **Yes** — settings modal restyle to primitives (Form fields, RadioGroup) per agent-rules |
| 09-import-wizard | Import MIDI wizard | 114 (desktop-midi-import-wizard, complete) shipped the wizard; **no token/primitive conformance pass** | Fold into the 08 settings-style conformance spec, or its own if behaviour changes — **likely yes (visual only)** |
| 10-new-song-wizard | New Song wizard | shipped pre-122; same conformance gap as 09 | Same as 09 |
| 11-instrument-page | Visual Instrument page | 117/118 shipped; knob bar covered by 06; **no page-level mockup conformance spec** | **Yes** — instrument page conformance (list + waveform/envelope editors + knob bar) |
| 12-mixer-page | Visual Mix page | 118 shipped mixer; P4c made it the bottom rail; mockup 12 is the page-level (full) view | Extend 118 follow-up or new "mix page conformance" spec — **yes** |

Also still unmocked: fullscreen Visualizer overlay, Help panel content, keyboard
shortcuts modal, About dialog, toast stack, empty states. Recommend one more
mockup batch (13–17) before those surfaces are restyled.

Recommendation: open these as draft feature specs (next ids from STATUS.md)
rather than folding into 122, which is now implementation-complete except ship.
