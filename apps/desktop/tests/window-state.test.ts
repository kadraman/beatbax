/**
 * Feature 122 (P2, T024): per-display window restore clamping logic.
 * electron + node:fs are mocked locally so the main-process module is
 * testable under jsdom.
 */
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const displays: Array<{ id: number; workArea: { x: number; y: number; width: number; height: number } }> = [];
let stateDir = '';

jest.mock('electron', () => ({
  app: { getPath: () => stateDir },
  screen: {
    getAllDisplays: () => displays,
    getDisplayMatching: (bounds: { x: number; y: number }) =>
      displays.find((d) => bounds.x >= d.workArea.x && bounds.x < d.workArea.x + d.workArea.width) ?? displays[0],
  },
}));

import { resolveInitialWindowOptions, loadWindowState } from '../src/main/window-state';

describe('feature 122: window-state per-display restore', () => {
  beforeEach(() => {
    stateDir = mkdtempSync(join(tmpdir(), 'bb-window-state-'));
    displays.length = 0;
    displays.push(
      { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
      { id: 2, workArea: { x: 1920, y: 0, width: 2560, height: 1400 } },
    );
  });

  afterEach(() => {
    rmSync(stateDir, { recursive: true, force: true });
  });

  function saveState(state: unknown): void {
    writeFileSync(join(stateDir, 'window-state.json'), JSON.stringify(state));
  }

  it('falls back to the default bounds without saved state', () => {
    expect(resolveInitialWindowOptions({ width: 1440, height: 960 })).toEqual({ width: 1440, height: 960 });
    expect(loadWindowState()).toBeNull();
  });

  it('restores onto the saved display, clamped to its work area', () => {
    saveState({ displayId: 2, maximized: false, bounds: { x: 5000, y: 1200, width: 99999, height: 99999 } });
    const opts = resolveInitialWindowOptions({ width: 1440, height: 960 });
    expect(opts.width).toBe(2560);
    expect(opts.height).toBe(1400);
    expect(opts.x).toBe(1920);
    expect(opts.y).toBe(0);
  });

  it('falls back when the saved display no longer exists', () => {
    saveState({ displayId: 99, maximized: false, bounds: { x: 0, y: 0, width: 1200, height: 800 } });
    expect(resolveInitialWindowOptions({ width: 1440, height: 960 })).toEqual({ width: 1440, height: 960 });
  });

  it('ignores corrupt state files', () => {
    writeFileSync(join(stateDir, 'window-state.json'), '{not json');
    expect(loadWindowState()).toBeNull();
  });
});
