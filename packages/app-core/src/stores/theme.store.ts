/**
 * theme.store — single source of truth for UI theme (feature 122,
 * specs/global/ux/theme-standard.md).
 *
 * One mechanism: `themePreference` ('dark' | 'light' | 'system') persisted via
 * StorageKey.THEME (explicit choice only; absent = follow OS). `activeTheme` is
 * the resolved theme. Subscribing stamps `data-theme` + `color-scheme` (and the
 * legacy `.dark`/`.light` class during the Tailwind migration) on <html>, plus
 * `data-reduce-motion` from settingReduceMotion / prefers-reduced-motion.
 *
 * Replaces the desktop ThemeManager (deleted in feature 122 P1): no EventBus
 * event, no direct localStorage outside this module.
 */

import { atom } from 'nanostores';

import { BeatBaxSettings, storage, StorageKey } from '../utils/local-storage.js';
import { settingReduceMotion, settingTheme } from './settings.store.js';

export type Theme = 'dark' | 'light';
export type ThemePreference = Theme | 'system';

function detectSystemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark'; // safe default for a music tool
  }
}

function resolveTheme(preference: ThemePreference): Theme {
  return preference === 'system' ? detectSystemTheme() : preference;
}

function loadPreference(): ThemePreference {
  return storage.has(StorageKey.THEME) ? (storage.get(StorageKey.THEME) as Theme) : 'system';
}

/** The user's chosen preference; 'system' = follow the OS colour scheme. */
export const themePreference = atom<ThemePreference>(loadPreference());

/** The currently resolved (active) theme. */
export const activeTheme = atom<Theme>(resolveTheme(themePreference.get()));

function applyDom(theme: Theme): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  // Legacy Tailwind class kept during migration (tokens.css @custom-variant
  // keys off [data-theme=dark]; the class is removed when P4 retires it).
  if (theme === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.add('light');
    root.classList.remove('dark');
  }
}

function applyReduceMotion(): void {
  const pref = settingReduceMotion.get();
  let reduce = pref === 'on';
  if (pref === 'system') {
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      reduce = false;
    }
  }
  document.documentElement.setAttribute('data-reduce-motion', reduce ? 'true' : 'false');
}

// Stamp the DOM on every change (module level, as before feature 122).
activeTheme.subscribe((t) => {
  applyDom(t);
});
settingReduceMotion.subscribe(() => {
  applyReduceMotion();
});
applyDom(activeTheme.get());
applyReduceMotion();

let initialized = false;

/**
 * Wire preference → resolution and OS listeners. DOM stamping itself happens in
 * the module-level subscriptions above, so calling initTheme() is only needed to
 * start following the OS colour scheme. Idempotent.
 */
export function initTheme(): void {
  if (initialized) return;
  initialized = true;

  themePreference.subscribe((p) => {
    activeTheme.set(resolveTheme(p));
  });

  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', (e) => {
      if (themePreference.get() === 'system') {
        activeTheme.set(e.matches ? 'dark' : 'light');
      }
    });
    const rmq = window.matchMedia('(prefers-reduced-motion: reduce)');
    rmq.addEventListener('change', () => {
      if (settingReduceMotion.get() === 'system') applyReduceMotion();
    });
  } catch {
    // non-browser context (tests without matchMedia) — atoms still work
  }
}

/** Set the preference; persists explicit choices, removes the key for 'system'. */
export function setThemePreference(preference: ThemePreference): void {
  themePreference.set(preference);
  // Keep the Settings → Theme radio (settingTheme) in sync; web-lite reads it too.
  settingTheme.set(preference);
  if (preference === 'system') {
    storage.remove(StorageKey.THEME);
  } else {
    BeatBaxSettings.setTheme(preference);
  }
  activeTheme.set(resolveTheme(preference));
}

/** Toggle between dark and light (explicit choice). */
export function toggleTheme(): void {
  setThemePreference(activeTheme.get() === 'dark' ? 'light' : 'dark');
}
