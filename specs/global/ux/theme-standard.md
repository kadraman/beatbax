# theme-standard.md — Light/dark theme architecture

Living global standard at `specs/global/ux/` — updated in place, never
archived. Implementation is tracked by feature 122
(`specs/complete/122-desktop-ux-design-system/`). Requirements (feature 122
FR-002): zero hardcoded colours, design-token driven, runtime switchable,
system-theme aware.

---

## 1. Architecture

Single source of truth, in order:

1. **`packages/ui-tokens/src/tokens.css`** — all `--bb-*` custom properties.
   Dark values on `:root` (i.e. `[data-theme="dark"]`), light values on
   `[data-theme="light"]`. Full semantic set per design-system.md §1. The
   Tailwind v4 bridge (`@theme { --color-bb-*: var(--bb-*) }` + the existing
   `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *))`)
   lets utilities like `bg-bb-surface-raised` / `dark:` variants resolve from the
   same tokens.
2. **`packages/ui-tokens/src/tokens.ts`** — typed token-name constants +
   `cssVar(name)` helper + the mandatory contrast-pair list used by the audit
   test. Components import names from here; they never write literal
   `--bb-…` strings.
3. **Theme application** — exactly one mechanism: the root element's
   `data-theme` attribute (`dark` | `light`) plus `style.colorScheme`
   (keeps native scrollbars/controls in-mode). The `.dark`/`.light` class
   toggling in today's `theme-manager.ts` is **retired** (Tailwind already
   keys off `[data-theme=dark]`); the class remains only as a migration
   alias until Phase 3 completes.
4. **Preference storage** — `settingTheme` nanostore atom
   (`'dark' | 'light' | 'system'`) is the only preference state; persistence
   goes through the storage util (`StorageKey.THEME`, explicit choice only;
   `'system'` = key absent, per current `settings.store.ts`).
5. **Monaco** — `beatbax-dark` / `beatbax-light` Monaco themes are
   *generated* from the same tokens (script in `apps/desktop/scripts/`) so the
   editor can never drift from the app theme.

```
OS (prefers-color-scheme) ─┐
                          ├─► ThemeProvider (React context) ─► data-theme + colorScheme on <html>
stored preference ──────┘            │                          └► Monaco theme, tokens.css, Tailwind
                                       └► settingTheme atom ─► Settings UI radio, toolbar toggle
```

## 2. Token structure (CSS variable layout)

```css
/* packages/ui-tokens/src/tokens.css */
:root { color-scheme: dark; --bb-color-surface-app: #1e1e1e; /* …full dark set… */ }
[data-theme="light"] { color-scheme: light; --bb-color-surface-app: #f0f0f0; /* …full light set… */ }
[data-theme="dark"] { /* explicit, mirrors :root for clarity */ }
[data-reduce-motion="true"] { --bb-duration-fast: 1ms; --bb-duration-normal: 1ms; --bb-duration-slow: 1ms; }
@media (prefers-reduced-motion: reduce) { :root { --bb-duration-fast: 1ms; … } }
@theme { --color-bb-surface-app: var(--bb-color-surface-app); /* …Tailwind bridge… */ }
```

Rules: every token defined in **both** themes (completeness is tested);
channel tokens (`--bb-ch1…8`) are theme-independent; no component may define
its own colour variables — component-scoped *aliases* like
`--bb-tracker-bg: var(--bb-color-surface-panel)` are allowed and must reference
semantic tokens only.

## 3. ThemeProvider requirements (renderer)

New provider at
`apps/desktop/src/renderer/src/design-system/theme/ThemeProvider.tsx` wrapping
the app root in `main.tsx`; it absorbs today's `ThemeManager`
(`lib/theme-manager.ts`), which is then deleted (single implementation, fixes D5).

```tsx
interface ThemeContextValue {
  theme: 'dark' | 'light';            // resolved
  preference: 'dark' | 'light' | 'system';
  setPreference: (p: 'dark' | 'light' | 'system') => void;  // persists, updates store
  toggle: () => void;               // dark <-> light explicit
}
```

Behaviour contract:

- On mount: read `settingTheme` atom; if `'system'` (or unset) resolve via
  `matchMedia('(prefers-color-scheme: dark)')`; apply `data-theme` +
  `colorScheme` on `document.documentElement`; sync Monaco.
- Subscribe to `matchMedia` changes: only follow OS changes while
  preference is `'system'`.
- `setPreference` writes the store atom and (unless `'system'`) persists via
  `storage` util; `'system'` removes the stored key. **No direct
  localStorage access, no EventBus event** (retire `theme:changed`; consumers
  subscribe to the atom via `useStoreValue`).
- Runtime switch applies to `data-theme` only — components must not hold
  colour state, so no re-render cascade is needed beyond the attribute change.
- Also stamps `data-reduce-motion` from a new `settingReduceMotion` atom
  (default: follow `prefers-reduced-motion`).

Sample skeleton:

```tsx
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const preference = useStoreValue(settingTheme);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => resolve(preference));
  useEffect(() => { /* matchMedia listener, active only when preference === 'system' */ }, [preference]);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    monaco.editor.setTheme(theme === 'dark' ? 'beatbax-dark' : 'beatbax-light');
    setTheme(theme);
  }, [theme]);
  const value = useMemo<ThemeContextValue>(() => ({
    theme, preference,
    setPreference: (p) => { settingTheme.set(p); if (p === 'system') storage.remove(StorageKey.THEME); else BeatBaxSettings.setTheme(p); },
    toggle: () => value.setPreference(theme === 'dark' ? 'light' : 'dark'),
  }), [theme, preference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export const useTheme = () => useContext(ThemeContext);
```

## 4. Sample component pattern (token-driven, theme-agnostic)

```css
/* design-system/components/Button.css */
.bb-btn {
  font: var(--bb-font-body-strong);
  border-radius: var(--bb-radius-md);
  border: 1px solid var(--bb-color-border);
  background: var(--bb-color-surface-input);
  color: var(--bb-color-text-primary);
  min-height: 28px; padding: var(--bb-space-2) var(--bb-space-4);
  transition: background var(--bb-duration-fast) var(--bb-ease-standard);
}
.bb-btn:hover { background: var(--bb-color-surface-hover); }
.bb-btn:focus-visible { outline: 2px solid var(--bb-color-focus-ring); outline-offset: 2px; }
.bb-btn--primary { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
.bb-btn--primary:hover { background: var(--bb-color-accent-strong-hover); }
.bb-btn:disabled { background: var(--bb-color-surface-disabled); color: var(--bb-color-text-disabled); cursor: default; }
```

```tsx
// design-system/components/Button.tsx
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}
export function Button({ variant = 'secondary', size = 'md', className, ...rest }: ButtonProps) {
  return <button className={cx('bb-btn', `bb-btn--${variant}`, `bb-btn--${size}`, className)} data-testid={rest['data-testid'] ?? 'bb-button'} {...rest} />;
}
```

## 5. Tests

- Unit (Jest): ThemeProvider resolves stored/system preference; `setPreference`
  persists and removes correctly; `data-theme` + `colorScheme` applied; Monaco
  called (mocked).
- Token audit script (`apps/desktop/scripts/audit-tokens.mjs`): parses
  `tokens.css`, asserts dark/light parity, scans renderer sources for
  `#[0-9a-fA-F]{3,8}` / `rgb(` / `hsl(` outside allowlist → non-zero exit
  (backs FR-001/SC-001).
- Contrast test: computes WCAG contrast for the mandatory pairs
  (text-primary/secondary on surface-app/panel/overlay, focus-ring vs surface,
  accent-strong vs text-on-accent, status colours on their subtle backgrounds)
  — must be ≥ 4.5:1 text / ≥ 3:1 non-text.
- E2E (Playwright): toggle theme via toolbar; assert `data-theme` flips and a
  computed style changes on shell + a panel + Monaco background.
