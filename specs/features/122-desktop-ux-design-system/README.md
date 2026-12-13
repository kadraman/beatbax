# 122 — Adopt the Desktop UX design system (implementation)

The normative UX/design-system documents are **living global standards** at
[`specs/global/ux/`](../../global/ux/) — they are not owned by this feature and
are updated in place. This feature tracks only the one-time work that adopts
them in code.

This folder:

- [spec.md](spec.md) — WHAT/WHY: requirements FR-001…FR-014, user stories, success criteria
- [plan.md](plan.md) — HOW: phases, constitution check, project structure
- [tasks.md](tasks.md) — ordered checkable tasks (P0 tokens → P5 polish)
- [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) — executive summary, current state, migration roadmap, risk assessment
- [research.md](research.md) — OSS component-library investigation (licenses, weight, a11y; Base UI vs Radix recommendation) behind DEC-08 / FR-017

The standards this feature implements:

- [ux-standard.md](../../global/ux/ux-standard.md) — current-state analysis (debt register D1–D12), 12 UX principles, application-shell standard
- [design-system.md](../../global/ux/design-system.md) — colour tokens (light + dark), typography, spacing/radius/elevation/motion/z, design decisions DEC-01…DEC-10
- [component-guidelines.md](../../global/ux/component-guidelines.md) — 17 component standards + WCAG 2.2 AA checklist
- [theme-standard.md](../../global/ux/theme-standard.md) — theme architecture, ThemeProvider contract, token/CSS structure, sample code
- [agent-rules.md](../../global/ux/agent-rules.md) — binding rules for AI agents (folders, naming, state, a11y, forbidden patterns, PR checklist)

Related: [specs/global/ui-vocabulary.md](../../global/ui-vocabulary.md),
[specs/global/mockups/](../../global/mockups/) (Visual Mode conformance
reference), [specs/global/architecture.md](../../global/architecture.md).
CLI and web-lite are out of scope (FR-014).
