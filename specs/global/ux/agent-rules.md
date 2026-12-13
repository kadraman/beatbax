# agent-rules.md — Binding implementation contract for AI coding agents

Living global standard at `specs/global/ux/` — updated in place, never archived.
If you are an AI agent implementing or changing Desktop UI, this document is
binding (constitution §IX; feature 122 FR-006/FR-012, which tracks the
implementation work in `specs/features/122-desktop-ux-design-system/`).
Violations are PR-rejectable. When in doubt, follow the rule and note the doubt
in the PR description — do not ask mid-task for things this document answers.

## 1. Required architecture (Phase 9)

```
apps/desktop/src/renderer/src/
├── design-system/                  # NEW UI primitives live here — nothing else
│   ├── tokens.ts                   # re-export @beatbax/ui-tokens + cssVar() helper
│   ├── theme/
│   │   ├── ThemeProvider.tsx       # absorbs lib/theme-manager.ts (theme-standard.md)
│   │   └── useTheme.ts
│   ├── components/                 # one component per file, co-located CSS + test
│   │   ├── Button.tsx / Button.css / Button.test.tsx
│   │   ├── IconButton.tsx … Dialog.tsx … Tabs.tsx … Menu.tsx … Toast.tsx …
│   ├── icons.tsx                   # typed React SVG icon registry (Heroicons v2 paths)
│   ├── a11y/                       # focus-trap, roving-tabindex, focus-ring helpers
│   └── utils/cx.ts                 # className combiner
├── features/                       # feature compositions (song/, pattern/, mix/, copilot/, settings/)
├── layouts/
│   └── DesktopShellLayout.tsx      # the 4-row shell (title/toolbar/workspace/status)
├── components/                     # LEGACY — frozen: no new files; migrate out per roadmap
├── lib/                            # LEGACY imperative modules — bugfix only, no new modules
├── hooks/  utils/  assets/          # existing
└── App.tsx, main.tsx
```

Rules:

- **All new UI is React + TypeScript** under `design-system/` or `features/`.
  No new imperative vanilla-DOM modules; no new `innerHTML` rendering of
  markup/icons in new code.
- Migrate legacy pieces **incrementally** (strangler): when a task touches a
  legacy file, move the touched UI into a React component and delete the old
  code path in the same PR. Never leave two live implementations of one
  control.
- `packages/app-core` stays platform-agnostic; desktop-only code never lands
  there except behind the client-profile gate.

## 2. Naming standards

- Components: `PascalCase.tsx` (`Button.tsx`), one per file; props interface
  `ButtonProps` exported; default export not required.
- Hooks: `useThing.ts` camelCase. Stores: `*.store.ts` with named action
  functions. Utils: kebab-case. Tests: `Component.test.tsx` co-located.
- CSS classes: `bb-<component>__<element>--<modifier>` (BEM-ish, `bb-` prefix).
- CSS custom properties: `--bb-<category>-<role>[-<variant>]` only; defined in
  `packages/ui-tokens/src/tokens.css` (shared) or as aliases referencing
  shared tokens (component CSS).
- `data-testid="bb-<component>[-<instance>]"` on every interactive root.

## 3. State standards

- Cross-component state: nanostores atoms + **named store actions only**
  (constitution VIII). No new EventBus event types; subscribe to existing
  stores via `useStoreValue`.
- Component-local `useState` only for purely local ephemera (hover, open).
- Persistence only via `storage` / `StorageKey` from
  `@beatbax/app-core/utils/local-storage` — never `localStorage` directly.
- Theme via `useTheme()` only.

## 4. Styling standards

- **No hardcoded colours** — no `#hex`, `rgb()`, `hsl()`, named colours in tsx/ts
  or component CSS. ESLint `no-hardcoded-color` (added to `apps/desktop`) fails
  the build otherwise. Only `packages/ui-tokens/src/tokens.css` and the
  allowlist file may contain literals.
- Use token variables (`var(--bb-…)`) in component CSS; Tailwind utilities
  only with `bb-*` theme colours (`bg-bb-surface-raised`), never arbitrary
  values (`bg-[#123456]` is banned).
- Spacing/radius/shadows/durations from the design-system.md scales only.
- Focus: `:focus-visible { outline: 2px solid var(--bb-color-focus-ring); outline-offset: 2px; }`
  — **`outline: none` is banned** unless immediately replaced by an equivalent
  custom ring in the same rule block.
- Animations use `--bb-duration-*`/`--bb-ease-*` and must be inert under
  `[data-reduce-motion="true"]` / `prefers-reduced-motion`.

## 5. Accessibility standards (WCAG 2.2 AA — every component, no exceptions)

- Follow component-guidelines.md §2.2 checklist; use the `design-system/a11y/`
  helpers (focus trap, roving tabindex).
- Every interactive element: keyboard operable, visible focus ring, accessible
  name, ≥ 24×24 px target (dense grids excepted, with keyboard path + caret).
- Dialogs: `role="dialog" aria-modal="true"`, focus trap, Esc, focus restore.
- Menus/tabs/lists: full ARIA pattern + arrow-key navigation.
- Status changes announced via `role="status"`/`aria-live` (status bar, toasts),
  errors via `role="alert"`.
- Icon-only controls: `aria-label`. Colour never the sole signal.

## 6. Component standards

- Build from `design-system/components/` primitives; extend a primitive
  instead of copying it. If a needed primitive is missing, add it there with
  docs + tests first.
- Each component ships: purpose comment, props interface, all states
  (default/hover/focus-visible/active/disabled/loading), tokens, aria,
  co-located test (render + keyboard + roles).

## 7. Forbidden patterns (lint or review rejects)

1. Hardcoded colour literals outside token files/allowlist.
2. `innerHTML` with icon/markup strings in new code (use `<Icon>`).
3. `outline: none` without replacement focus ring.
4. New imperative DOM-building modules under `components/`/`lib/`.
5. Direct `localStorage` / new EventBus events.
6. `any` types in new public props; implicit any.
7. Importing a UI library **directly** in feature code, or adding any package
   outside the allowlist. Allowed (decided 2026-12-13, DEC-08): exactly
   `@base-ui-components/react` (Base UI) and `@floating-ui/react-dom`,
   imported **only** through `design-system/components/` adapters. A single
   `@radix-ui/*` package may be added only via spec amendment if Base UI lacks
   a needed primitive. Styled frameworks (MUI/Chakra/Mantine/Ant/Headless
   UI/shadcn registry) are banned. CI runs a license allowlist
   (MIT/Apache-2.0/BSD only).
8. Changing CLI, web-ui, engine, AST/ISM/scheduler behaviour from a Desktop UI
   task (feature 122 FR-014; constitution III/V).
9. Editing `specs/global/mockups/` or `ui-vocabulary.md` visuals without a
   feature spec that owns them (117/118/120/121 do).

## 8. PR checklist for any Desktop UI change

- [ ] Code under `design-system/`/`features/` (or legacy file being migrated out)
- [ ] Zero hardcoded colours (`npm run lint -w @beatbax/desktop` clean)
- [ ] Tokens used for all spacing/radius/font/duration
- [ ] A11y checklist items relevant to the change pass; axe e2e clean if shell touched
- [ ] Co-located Jest test added/updated; `npm test` green; desktop e2e green
      when shell/panels touched
- [ ] Both themes verified (manual or snapshot); `data-theme` runtime switch works
- [ ] Keyboard-only walkthrough of the changed surface done
- [ ] feature spec FR references updated if behaviour changed; user docs under
      `docs/` updated if user-visible
- [ ] Linked to the feature spec folder (`specs/features/NNN-…/spec.md`)
