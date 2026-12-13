/**
 * window-state.ts — feature 122 (P2, T024): per-display window restore.
 *
 * Persists window bounds + display id to a JSON file in userData; on launch,
 * restores the window onto the same display when it still exists, clamped into
 * that display's workArea (ux-standard.md §3.3). Falls back to centred-on-primary.
 */
import { app, screen, BrowserWindow, Rectangle, Display } from 'electron';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

interface PersistedWindowState {
  bounds: Rectangle;
  displayId: number;
  maximized: boolean;
}

function stateFilePath(): string {
  return join(app.getPath('userData'), 'window-state.json');
}

export function loadWindowState(): PersistedWindowState | null {
  try {
    const raw = readFileSync(stateFilePath(), 'utf-8');
    const parsed = JSON.parse(raw) as PersistedWindowState;
    if (
      parsed &&
      typeof parsed.displayId === 'number' &&
      parsed.bounds &&
      typeof parsed.bounds.x === 'number' &&
      typeof parsed.bounds.width === 'number' &&
      parsed.bounds.width > 0 &&
      parsed.bounds.height > 0
    ) {
      return parsed;
    }
  } catch {
    // missing/corrupt — ignore
  }
  return null;
}

export function saveWindowState(win: BrowserWindow): void {
  try {
    if (win.isMaximized() || win.isMinimized()) return; // persist normal bounds only
    const bounds = win.getNormalBounds();
    const display = screen.getDisplayMatching(bounds);
    const state: PersistedWindowState = { bounds, displayId: display.id, maximized: false };
    mkdirSync(app.getPath('userData'), { recursive: true });
    writeFileSync(stateFilePath(), JSON.stringify(state, null, 2));
  } catch {
    // best-effort persistence
  }
}

function clampToDisplay(bounds: Rectangle, display: Display): Rectangle {
  const area = display.workArea;
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.width - width);
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - height);
  return { x, y, width, height };
}

/** Compute the bounds to pass to `new BrowserWindow` honoring the saved state. */
export function resolveInitialWindowOptions(
  fallback: { width: number; height: number },
): { width: number; height: number; x?: number; y?: number } {
  const saved = loadWindowState();
  if (!saved) return fallback;
  const display = screen.getAllDisplays().find((d) => d.id === saved.displayId);
  if (!display) return fallback; // display gone — centre on primary
  const bounds = clampToDisplay(saved.bounds, display);
  return { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y };
}

/** Attach move/resize listeners that persist normal bounds. Returns detach fn. */
export function attachWindowStatePersistence(win: BrowserWindow): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (!win.isDestroyed()) saveWindowState(win);
    }, 500);
  };
  win.on('move', schedule);
  win.on('resize', schedule);
  return () => {
    if (timer) clearTimeout(timer);
    win.removeListener('move', schedule);
    win.removeListener('resize', schedule);
  };
}
