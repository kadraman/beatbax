/**
 * Feature 122 (P1, T010/T011): the single theme mechanism in
 * @beatbax/app-core/stores/theme.store — preference resolution, persistence,
 * DOM stamping (data-theme / color-scheme / data-reduce-motion), toggle.
 */
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import {
  activeTheme,
  initTheme,
  setThemePreference,
  themePreference,
  toggleTheme,
} from '@beatbax/app-core/stores/theme.store';
import { settingReduceMotion } from '@beatbax/app-core/stores/settings.store';

beforeEach(() => {
  localStorage.clear();
  // Force a known stamp (nanostores does not notify on same-value set).
  activeTheme.set('dark');
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-reduce-motion');
  document.documentElement.style.colorScheme = '';
  document.documentElement.classList.remove('dark', 'light');
  // jsdom lacks matchMedia; provide a controllable stub
  (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({
    matches: q.includes('dark') ? false : q.includes('reduce') ? false : false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});

describe('feature 122: theme.store single mechanism', () => {
  it('resolves system preference from the OS when no explicit choice is stored', () => {
    expect(themePreference.get()).toBe('system');
    expect(['dark', 'light']).toContain(activeTheme.get());
  });

  it('setThemePreference persists explicit choices and stamps data-theme', () => {
    initTheme();
    setThemePreference('light');
    expect(themePreference.get()).toBe('light');
    expect(activeTheme.get()).toBe('light');
    expect(storage.get(StorageKey.THEME)).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });

  it("setThemePreference('system') removes the stored key and follows the OS", () => {
    initTheme();
    setThemePreference('dark');
    expect(storage.has(StorageKey.THEME)).toBe(true);
    setThemePreference('system');
    expect(storage.has(StorageKey.THEME)).toBe(false);
    expect(themePreference.get()).toBe('system');
  });

  it('toggleTheme flips the resolved theme and persists it', () => {
    initTheme();
    const before = activeTheme.get();
    toggleTheme();
    expect(activeTheme.get()).toBe(before === 'dark' ? 'light' : 'dark');
    expect(storage.get(StorageKey.THEME)).toBe(activeTheme.get());
  });

  it('stamps data-reduce-motion from the reduce-motion preference', () => {
    // stamping happens in module-level subscribers: setting the atom re-stamps
    settingReduceMotion.set('on');
    expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    settingReduceMotion.set('off');
    expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('false');
    settingReduceMotion.set('system');
  });
});
