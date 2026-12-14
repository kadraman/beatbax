/**
 * Typed access to the BeatBax design tokens (specs/global/ux/design-system.md,
 * feature 122). CSS values live in `./tokens.css`; this module gives components
 * compile-time token names, a `cssVar()` helper, and the mandatory WCAG
 * contrast pairs checked by `apps/desktop/tests/token-contrast.test.ts`.
 *
 * Rule: never write a literal colour in component code — use `cssVar(...)` or
 * the Tailwind `bb-*` utilities. Enforced by `no-hardcoded-color` (ESLint) and
 * `scripts/audit-tokens.mjs`.
 */

export const COLOR_TOKENS = [
  'surface-app', 'surface-raised', 'surface-panel', 'surface-sunken',
  'surface-overlay', 'surface-hover', 'surface-active', 'surface-input',
  'surface-disabled', 'surface-accent-subtle',
  'text-primary', 'text-secondary', 'text-disabled', 'text-inverse',
  'text-on-accent', 'text-link',
  'accent', 'accent-hover', 'accent-strong', 'accent-strong-hover',
  'accent-subtle', 'accent-glow',
  'status-danger', 'status-warning', 'status-success', 'status-info',
  'status-danger-subtle', 'status-warning-subtle', 'status-success-subtle',
  'status-info-subtle',
  'border-subtle', 'border', 'border-strong', 'focus-ring',
  'selection-bg', 'selection-outline', 'elevation', 'scrim', 'splitter',
] as const;

export type ColorToken = `bb-color-${(typeof COLOR_TOKENS)[number]}`;

export const SPACE_TOKENS = [
  'bb-space-0', 'bb-space-1', 'bb-space-2', 'bb-space-3', 'bb-space-4',
  'bb-space-5', 'bb-space-6', 'bb-space-7', 'bb-space-8', 'bb-space-9',
  'bb-space-10', 'bb-space-11', 'bb-space-12',
] as const;

export const RADIUS_TOKENS = ['bb-radius-sm', 'bb-radius-md', 'bb-radius-lg', 'bb-radius-pill'] as const;

export const Z_TOKENS = [
  'bb-z-raised', 'bb-z-sticky', 'bb-z-dropdown', 'bb-z-modal',
  'bb-z-overlay', 'bb-z-toast', 'bb-z-drag-overlay',
] as const;

/** Resolve a token name to its CSS custom-property reference. */
export function cssVar(name: string): string {
  return `var(--${name})`;
}

/** Channel identity colours — canonical source is `channel-meta.ts` (FR-007). */
export const CHANNEL_TOKEN_NAMES = [
  'bb-ch1', 'bb-ch2', 'bb-ch3', 'bb-ch4', 'bb-ch5', 'bb-ch6', 'bb-ch7', 'bb-ch8',
] as const;

export interface ContrastPair {
  /** Token names compared as foreground/background. */
  fg: string;
  bg: string;
  /** Minimum ratio: 4.5 for text, 3 for non-text (focus ring, borders, icons). */
  minRatio: number;
  note: string;
}

/**
 * Mandatory WCAG contrast pairs (design-system.md §1). The test computes
 * ratios from `tokens.css` for both themes and fails below `minRatio`.
 */
export const CONTRAST_PAIRS: ContrastPair[] = [
  { fg: 'bb-color-text-primary', bg: 'bb-color-surface-app', minRatio: 4.5, note: 'primary text on app bg' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-surface-panel', minRatio: 4.5, note: 'primary text on panels' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-surface-overlay', minRatio: 4.5, note: 'primary text on dialogs/menus' },
  { fg: 'bb-color-text-secondary', bg: 'bb-color-surface-app', minRatio: 4.5, note: 'secondary text on app bg' },
  { fg: 'bb-color-text-secondary', bg: 'bb-color-surface-raised', minRatio: 4.5, note: 'secondary text on chrome' },
  { fg: 'bb-color-focus-ring', bg: 'bb-color-surface-app', minRatio: 3, note: 'focus ring vs app bg (non-text)' },
  { fg: 'bb-color-focus-ring', bg: 'bb-color-surface-overlay', minRatio: 3, note: 'focus ring vs overlay (non-text)' },
  { fg: 'bb-color-text-on-accent', bg: 'bb-color-accent-strong', minRatio: 4.5, note: 'primary button label' },
  { fg: 'bb-color-accent', bg: 'bb-color-surface-app', minRatio: 3, note: 'accent as icon/large text (3:1)' },
  // Status colours are used for badge icon/border (non-text, 3:1); badge
  // *text* is text-primary on the subtle wash (4.5:1). Status colour alone on
  // the dark surface is ~4.1:1, so it is never small text.
  { fg: 'bb-color-status-danger', bg: 'bb-color-status-danger-subtle', minRatio: 3, note: 'error badge icon/border' },
  { fg: 'bb-color-status-warning', bg: 'bb-color-status-warning-subtle', minRatio: 3, note: 'warning badge icon/border' },
  { fg: 'bb-color-status-success', bg: 'bb-color-status-success-subtle', minRatio: 3, note: 'success badge icon/border' },
  { fg: 'bb-color-status-info', bg: 'bb-color-status-info-subtle', minRatio: 3, note: 'info badge icon/border' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-status-danger-subtle', minRatio: 4.5, note: 'error badge text' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-status-warning-subtle', minRatio: 4.5, note: 'warning badge text' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-status-success-subtle', minRatio: 4.5, note: 'success badge text' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-status-info-subtle', minRatio: 4.5, note: 'info badge text' },
  { fg: 'bb-color-text-primary', bg: 'bb-color-selection-bg', minRatio: 4.5, note: 'selected row text' },
];
