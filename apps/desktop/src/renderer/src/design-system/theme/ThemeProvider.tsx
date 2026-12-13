/**
 * ThemeProvider — React binding for the single theme mechanism in
 * @beatbax/app-core/stores/theme.store (feature 122, theme-standard.md).
 *
 * The store owns preference + resolution + DOM stamping (data-theme,
 * color-scheme, data-reduce-motion) and persistence; this provider only exposes
 * it to React components. Monaco sync lives in monaco-setup.ts
 * (syncMonacoThemeWithAppTheme).
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import {
  activeTheme,
  setThemePreference,
  themePreference,
  toggleTheme,
  type Theme,
  type ThemePreference,
} from '@beatbax/app-core/stores/theme.store';

import { useStoreValue } from '../../hooks/useStoreValue';

export interface ThemeContextValue {
  /** Resolved active theme. */
  theme: Theme;
  /** User preference ('system' follows the OS). */
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const theme = useStoreValue(activeTheme);
  const preference = useStoreValue(themePreference);
  const value = useMemo<ThemeContextValue>(
    () => ({ theme, preference, setPreference: setThemePreference, toggle: toggleTheme }),
    [theme, preference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
