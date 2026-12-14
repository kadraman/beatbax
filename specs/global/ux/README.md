# Global UX standards — BeatBax Desktop

Living, cross-cutting UX contracts for `apps/desktop` (Electron + React +
TypeScript). These are **not** feature specs: they have no ship-and-archive
lifecycle. They are updated in place, sit at constitution authority level 2
(alongside [`../ui-vocabulary.md`](../ui-vocabulary.md), which remains the
authority for Visual Mode page/cell/knob *vocabulary* and the shared
[`../mockups/`](../mockups/) conformance reference). The one-time implementation
and migration work is tracked by feature
[`specs/complete/122-desktop-ux-design-system/`](../../complete/122-desktop-ux-design-system/).

| File | Invariants |
|------|------------|
| [ux-standard.md](ux-standard.md) | Current-state debt register, 12 UX principles, application-shell standard (window layout, breakpoints, minimums, notifications) |
| [design-system.md](design-system.md) | Semantic design tokens (light + dark), typography scale, spacing/radius/elevation/motion/z, design decisions |
| [component-guidelines.md](component-guidelines.md) | 17 component standards (purpose/usage/states/tokens/a11y) + WCAG 2.2 AA checklist + keyboard map |
| [theme-standard.md](theme-standard.md) | Theme architecture: single `data-theme` mechanism, token structure, ThemeProvider contract |
| [agent-rules.md](agent-rules.md) | Binding rules for AI agents implementing Desktop UI (folders, naming, state, forbidden patterns, PR checklist) |

Rules of the house: no hardcoded colours anywhere in renderer code (tokens only,
enforced by lint); channel colours come solely from
`@beatbax/ui-tokens/channel-meta.ts` (see `../ui-vocabulary.md`); changes to
these files require the same review as a constitution-adjacent change and a
note in the implementing feature spec.

The conformance mockups in [`../mockups/`](../mockups/) are **generated** from
these tokens (channel colours included) — see `../mockups/README.md`; any
token change regenerates them in the same PR.

Scope: Desktop only. CLI and web-lite are not governed here; aligning web-lite
with the token layer is a separate future feature spec.
