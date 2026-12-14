---
id: 123
title: web-lite UX alignment with the global UX standard
status: draft
area: web
issue: TBD
related: [122]
---

# 123 — web-lite UX alignment

## Why a separate spec

Feature 122 created the living UX standard at `specs/global/ux/` (ux-standard.md,
design-system.md, component-guidelines.md, theme-standard.md, agent-rules.md)
and implemented it in **Desktop only**. FR-014/D12 deliberately excluded the
web-lite app (`apps/web-ui`) and the CLI from that migration: their UX must not
change as a side effect of the Desktop work. This spec is the follow-up that
aligns web-lite deliberately, on its own schedule.

## Scope

- `apps/web-ui` only. CLI is out of scope (terminal UX conventions are separate).
- Adopt the semantic token layer (`@beatbax/ui-tokens/tokens.css`, light+dark)
  so web-lite stops carrying its own palette; runtime/system theme awareness
  per `theme-standard.md` where the web platform allows.
- Adopt the component primitives where they fit a browser-only app (Base UI
  adapters from the Desktop design system, or a shared package if web-lite
  needs them outside Electron).
- Navigation/information architecture alignment with `ux-standard.md` only
  where it does not break existing web-lite workflows (web-lite is a lighter
  player/editor; the Desktop app-shell standard — title bar, app bar, mix
  rail — is Desktop-specific and does NOT apply).
- Mockups: web-lite screens may be added under `specs/global/mockups/src/pages/`
  and regenerated with the same generator (FR-015) if visual changes are made.

## Non-goals

- No changes to CLI.
- No Desktop shell furniture (title bar, transport strip, mix rail) in web-lite.
- No BeatBax language changes.

## Open questions

- Should the design-system primitives move to a shared package (e.g.
  `packages/ui-components`) so both Desktop and web-lite import them, or does
  web-lite keep its own lighter set with the same token contract?
- Does web-lite need dark mode, or does it follow `prefers-color-scheme` only?

## Success criteria

- Web-lite renders with zero hardcoded colours outside a time-boxed allowlist.
- Both themes pass the WCAG 2.2 AA contrast checks from `theme-standard.md`.
- No regression in web-lite's existing jest/playwright tests.
