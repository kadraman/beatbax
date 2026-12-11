import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  clampPanelHeight,
  createDesktopTrackerPanel,
  PANEL_MIN_HEIGHT,
  readPanelHeight,
  writePanelHeight,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/components/panels/DesktopTrackerPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1',
  'pat melody = C4 D4 E4 F4 G4 A4 B4 C5',
  'channel 1 => inst lead seq melody',
  '',
].join('\n');

describe('step editor height resize (T030)', () => {
  afterEach(() => {
    localStorage.removeItem('beatbax.tracker.height.alone');
    localStorage.removeItem('beatbax.tracker.height.together');
  });

  it('clamps panel height to the spec bounds', () => {
    expect(clampPanelHeight(50, 600)).toBe(PANEL_MIN_HEIGHT);
    expect(clampPanelHeight(1000, 600)).toBe(600);
    expect(clampPanelHeight(320, 600)).toBe(320);
    // A max below the minimum still yields the minimum.
    expect(clampPanelHeight(50, 100)).toBe(PANEL_MIN_HEIGHT);
    expect(clampPanelHeight(1000, 100)).toBe(PANEL_MIN_HEIGHT);
  });

  it('persists height per edit scope', () => {
    expect(readPanelHeight('alone')).toBeNull();
    writePanelHeight('alone', 321);
    writePanelHeight('together', 200);
    expect(readPanelHeight('alone')).toBe(321);
    expect(readPanelHeight('together')).toBe(200);
    localStorage.removeItem('beatbax.tracker.height.alone');
    expect(readPanelHeight('alone')).toBeNull();
    expect(readPanelHeight('together')).toBe(200);
  });

  it('resizes from the keyboard via the handle', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let panel: DesktopTrackerPanelHandle;
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
    });
    await act(async () => {
      panel.setParseState(SONG, parse(SONG));
      panel.show();
    });

    const root = container.querySelector<HTMLElement>('[data-testid="desktop-tracker-panel"]')!;
    const handle = container.querySelector<HTMLElement>('[aria-label="Resize step editor height"]')!;
    expect(handle).not.toBeNull();
    expect(root.style.height).toBe('');

    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    expect(readPanelHeight('alone')).toBe(PANEL_MIN_HEIGHT + 20);

    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT}px`);

    await act(async () => panel.dispose());
    container.remove();
  });
});

describe('resize gesture cleanup (review #290 finding 6)', () => {
  function pointerEvent(type: string, pointerId: number, clientY = 0): Event {
    const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
    Object.defineProperty(ev, 'pointerId', { value: pointerId });
    return ev;
  }

  it('ignores unrelated pointers and cleans up listeners on pointercancel and unmount', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let panel: DesktopTrackerPanelHandle;
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
    });
    await act(async () => {
      panel.setParseState(SONG, parse(SONG));
      panel.show();
    });

    const root = container.querySelector<HTMLElement>('[data-testid="desktop-tracker-panel"]')!;
    const handle = container.querySelector<HTMLElement>('[aria-label="Resize step editor height"]')!;

    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 7, 100));
    });
    // Tracked pointer moves the panel.
    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointermove', 7, 80));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    // Unrelated pointer neither resizes nor ends the gesture.
    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointermove', 99, 0));
      globalThis.dispatchEvent(pointerEvent('pointerup', 99, 0));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);

    // Cancel ends the gesture without persisting and removes all listeners.
    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointercancel', 7, 80));
    });
    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointermove', 7, 0));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    expect(readPanelHeight('alone')).toBeNull(); // cancelled gestures are not saved

    // A second gesture can still start; unmounting mid-drag removes its listeners.
    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 8, 100));
      globalThis.dispatchEvent(pointerEvent('pointermove', 8, 60));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 60}px`);
    await act(async () => {
      panel.dispose();
      globalThis.dispatchEvent(pointerEvent('pointermove', 8, 0));
      globalThis.dispatchEvent(pointerEvent('pointerup', 8, 0));
    });
    container.remove();
  });
});
