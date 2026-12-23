import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  clampPanelHeight,
  createDesktopTrackerPanel,
  PANEL_MIN_HEIGHT,
  readPanelHeight,
  writePanelHeight,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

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
    localStorage.removeItem('beatbax.tracker.height');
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

  it('persists one height shared by both edit scopes (121 T027)', () => {
    expect(readPanelHeight()).toBeNull();
    writePanelHeight(321);
    expect(readPanelHeight()).toBe(321);
    // A legacy per-scope key (pre-121) seeds the unified key until the first write.
    localStorage.removeItem('beatbax.tracker.height');
    localStorage.setItem('beatbax.tracker.height.alone', '250');
    expect(readPanelHeight()).toBe(250);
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
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT}px`);

    await act(async () => panel.dispose());
    container.remove();
  });
});

describe('height survives automatic scope flips (sequence view pattern selection)', () => {
  afterEach(() => {
    localStorage.removeItem('beatbax.tracker.height');
    localStorage.removeItem('beatbax.tracker.height.alone');
    localStorage.removeItem('beatbax.tracker.height.together');
  });

  const SONG_TWO_PATS = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat melody = C4 D4 E4 F4 G4 A4 B4 C5',
    'pat unused = C4 C4 C4 C4 C4 C4 C4 C4',
    'channel 1 => inst lead seq melody',
    '',
  ].join('\n');

  async function mountPanel(): Promise<{ container: HTMLElement; panel: DesktopTrackerPanelHandle; root: HTMLElement; handle: HTMLElement }> {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let panel: DesktopTrackerPanelHandle;
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
    });
    const ast = parse(SONG_TWO_PATS);
    await act(async () => {
      panel.setParseState(SONG_TWO_PATS, ast, ast as never);
      panel.show();
      panel.selectPattern('melody');
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody',
        seqName: null,
        startStep: 0,
        endStep: 8,
        channelItemIndex: 0,
        repeatIndex: 0,
      });
      panel.setScope('together');
    });
    const root = container.querySelector<HTMLElement>('[data-testid="desktop-tracker-panel"]')!;
    const handle = container.querySelector<HTMLElement>('[aria-label="Resize step editor height"]')!;
    return { container, panel: panel!, root, handle };
  }

  it('keeps the resized height when selecting an unplaced pattern flips the scope to alone', async () => {
    const { container, panel, root, handle } = await mountPanel();

    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    // 'unused' is not placed on any channel timeline, so canShowMatrix goes
    // false and the scope auto-flips to 'alone' — the height must carry over.
    await act(async () => {
      panel.selectPattern('unused');
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    await act(async () => panel.dispose());
    container.remove();
  });

  it('keeps the resized height when the block anchor is cleared (no window)', async () => {
    const { container, panel, root, handle } = await mountPanel();

    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);

    await act(async () => {
      panel.setBlockAnchor(null);
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    await act(async () => panel.dispose());
    container.remove();
  });

  it('pins the natural height on the first scope flip when nothing was dragged yet (121 T027)', async () => {
    const { container, panel, root } = await mountPanel();

    // mountPanel flips to 'together' once: with no stored height, that flip pins
    // the current natural height (jsdom measures 0 → clamps to the minimum)
    // instead of letting the scope's content resize the panel.
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT}px`);
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT);

    await act(async () => {
      panel.setScope('alone');
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT}px`);

    await act(async () => {
      panel.setScope('together');
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT}px`);

    await act(async () => panel.dispose());
    container.remove();
  });

  it('pins the pre-switch height when the first flip renders taller content (review finding)', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let panel: DesktopTrackerPanelHandle;
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
    });
    const ast = parse(SONG_TWO_PATS);
    await act(async () => {
      panel.setParseState(SONG_TWO_PATS, ast, ast as never);
      panel.show();
      panel.selectPattern('melody');
      panel.setBlockAnchor({
        channelId: 1,
        patName: 'melody',
        seqName: null,
        startStep: 0,
        endStep: 8,
        channelItemIndex: 0,
        repeatIndex: 0,
      });
    });
    const root = container.querySelector<HTMLElement>('[data-testid="desktop-tracker-panel"]')!;
    // Simulate real layout: the Alone view renders 200px tall.
    let mockedHeight = 200;
    const originalRect = root.getBoundingClientRect.bind(root);
    root.getBoundingClientRect = () => ({ ...originalRect(), height: mockedHeight }) as DOMRect;
    // A re-render records 200 as the last natural height.
    await act(async () => {
      panel.setSongStep(3);
    });
    expect(readPanelHeight()).toBeNull();
    expect(root.style.height).toBe('');

    // Flip to Together, whose matrix is naturally taller (400px)…
    mockedHeight = 400;
    await act(async () => {
      panel.setScope('together');
    });

    // …but the pinned height is the pre-switch 200, not the post-switch 400.
    expect(root.style.height).toBe('200px');
    expect(readPanelHeight()).toBe(200);

    await act(async () => {
      panel.setScope('alone');
    });
    expect(root.style.height).toBe('200px');

    await act(async () => panel.dispose());
    container.remove();
  });

  it('keeps the single stored height across scope flips (121 T027)', async () => {
    writePanelHeight(300);
    const { container, panel, root } = await mountPanel();

    // mountPanel ends in 'together': the one remembered height applies.
    expect(root.style.height).toBe('300px');

    await act(async () => {
      panel.setScope('alone');
    });
    expect(root.style.height).toBe('300px');

    await act(async () => {
      panel.setScope('together');
    });
    expect(root.style.height).toBe('300px');

    await act(async () => panel.dispose());
    container.remove();
  });
});

describe('resize gesture cleanup (review #290 finding 6)', () => {
  afterEach(() => {
    localStorage.removeItem('beatbax.tracker.height');
    localStorage.removeItem('beatbax.tracker.height.alone');
    localStorage.removeItem('beatbax.tracker.height.together');
  });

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
    expect(readPanelHeight()).toBeNull(); // cancelled gestures are not saved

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

  it('pins the mount host (#bb-tracker-panel-host) so the separator moves when the host is flex-sized', async () => {
    // In Visual mode the host is flex-sized (flex: 1 1 45% !important), so the
    // visible separator is the host's top edge — the drag must pin the host,
    // not only the panel root, or nothing visibly moves.
    const host = document.createElement('div');
    host.id = 'bb-tracker-panel-host';
    document.body.appendChild(host);
    const container = host;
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
    expect(host.classList.contains('bb-tracker-host--fixed')).toBe(false);
    expect(host.style.height).toBe('');

    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 21, 100));
      globalThis.dispatchEvent(pointerEvent('pointermove', 21, 60));
    });
    const expected = `${PANEL_MIN_HEIGHT + 40}px`;
    expect(root.style.height).toBe(expected);
    expect(host.classList.contains('bb-tracker-host--fixed')).toBe(true);
    expect(host.style.height).toBe(expected);

    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointerup', 21, 60));
    });
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 40);

    await act(async () => panel.dispose());
    host.remove();
  });

  it('a new drag still works after a previous gesture lost its pointerup (released outside the window)', async () => {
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

    // First gesture: pointerdown but the pointerup is never delivered (released
    // outside the window) — the gesture is left "stuck".
    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 11, 100));
      globalThis.dispatchEvent(pointerEvent('pointermove', 11, 80));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 20}px`);

    // Second gesture must not be blocked by the stuck ref: it resizes again,
    // starting from the current height (MIN+20) plus the new 60px drag delta.
    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 12, 200));
      globalThis.dispatchEvent(pointerEvent('pointermove', 12, 140));
    });
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 80}px`);
    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointerup', 12, 140));
    });

    await act(async () => panel.dispose());
    container.remove();
  });
});

describe('splitter only where there is a pane above (Pattern page)', () => {
  afterEach(() => {
    localStorage.removeItem('beatbax.tracker.height');
    localStorage.removeItem('beatbax.tracker.height.alone');
    localStorage.removeItem('beatbax.tracker.height.together');
  });

  it('hides the divider and releases the pinned height when disabled, restores on re-enable', async () => {
    const host = document.createElement('div');
    host.id = 'bb-tracker-panel-host';
    document.body.appendChild(host);
    let panel: DesktopTrackerPanelHandle;
    await act(async () => {
      panel = createDesktopTrackerPanel(host, { applySource: jest.fn() });
    });
    await act(async () => {
      panel.setParseState(SONG, parse(SONG));
      panel.show();
    });

    const root = host.querySelector<HTMLElement>('[data-testid="desktop-tracker-panel"]')!;
    const separator = () => host.querySelector<HTMLElement>('[aria-label="Resize step editor height"]');
    expect(separator()).not.toBeNull();

    // Drag/keyboard resize pins the host while the splitter is enabled.
    await act(async () => {
      separator()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    });
    const pinned = `${PANEL_MIN_HEIGHT + 20}px`;
    expect(root.style.height).toBe(pinned);
    expect(host.classList.contains('bb-tracker-host--fixed')).toBe(true);
    expect(host.style.height).toBe(pinned);
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    // Pattern page: no grid above — divider hidden, pinned height released,
    // but the remembered height is kept.
    await act(async () => {
      panel.setSplitterEnabled(false);
    });
    expect(separator()).toBeNull();
    expect(root.classList.contains('bb-tracker-panel--no-splitter')).toBe(true);
    expect(root.style.height).toBe('');
    expect(host.classList.contains('bb-tracker-host--fixed')).toBe(false);
    expect(host.style.height).toBe('');
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 20);

    // Back on the Sequence page: divider and pinned height come back.
    await act(async () => {
      panel.setSplitterEnabled(true);
    });
    expect(separator()).not.toBeNull();
    expect(root.classList.contains('bb-tracker-panel--no-splitter')).toBe(false);
    expect(root.style.height).toBe(pinned);
    expect(host.classList.contains('bb-tracker-host--fixed')).toBe(true);
    expect(host.style.height).toBe(pinned);

    await act(async () => panel.dispose());
    host.remove();
  });
});

describe('divider double-click hug mode (spec 127, PR 319 review fix)', () => {
  afterEach(() => {
    localStorage.removeItem('beatbax.tracker.height');
    localStorage.removeItem('beatbax.tracker.height.alone');
    localStorage.removeItem('beatbax.tracker.height.together');
    document.getElementById('bb-pattern-grid-host')?.remove();
  });

  function pointerEvent(type: string, pointerId: number, clientY = 0): Event {
    const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
    Object.defineProperty(ev, 'pointerId', { value: pointerId });
    return ev;
  }

  async function mountWithGridHost(): Promise<{
    container: HTMLElement;
    panel: DesktopTrackerPanelHandle;
    root: HTMLElement;
    handle: HTMLElement;
    gridHost: HTMLElement;
  }> {
    // The hug class lives on the workspace's pattern-grid host, found by id.
    const gridHost = document.createElement('div');
    gridHost.id = 'bb-pattern-grid-host';
    document.body.appendChild(gridHost);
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
    return { container, panel: panel!, root, handle, gridHost };
  }

  async function doubleClick(handle: HTMLElement): Promise<void> {
    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 1, 100));
      globalThis.dispatchEvent(pointerEvent('pointerup', 1, 100));
      handle.dispatchEvent(pointerEvent('pointerdown', 1, 100));
      globalThis.dispatchEvent(pointerEvent('pointerup', 1, 100));
      handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
  }

  it('successive double-clicks toggle hug mode and a click without dragging preserves it', async () => {
    const { container, panel, root, handle, gridHost } = await mountWithGridHost();
    const hugging = (): boolean => gridHost.classList.contains('bb-pattern-grid-host--hug');

    expect(hugging()).toBe(false);
    await doubleClick(handle);
    expect(hugging()).toBe(true);
    expect(root.style.height).toBe('');

    // A plain click — even with sub-threshold pointer jitter — must not exit
    // hug mode or pin a height.
    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 2, 100));
      globalThis.dispatchEvent(pointerEvent('pointermove', 2, 98));
      globalThis.dispatchEvent(pointerEvent('pointerup', 2, 98));
    });
    expect(hugging()).toBe(true);
    expect(root.style.height).toBe('');
    expect(readPanelHeight()).toBeNull();

    // The second double-click restores the default split. Before the fix the
    // pointer-downs stripped the hug class and the dblclick re-added it, so
    // hug mode could never be toggled off.
    await doubleClick(handle);
    expect(hugging()).toBe(false);
    expect(root.style.height).toBe('');
    expect(readPanelHeight()).toBeNull();

    await doubleClick(handle);
    expect(hugging()).toBe(true);

    await act(async () => panel.dispose());
    container.remove();
  });

  it('an actual resize drag exits hug mode and pins the height', async () => {
    const { container, panel, root, handle, gridHost } = await mountWithGridHost();
    await doubleClick(handle);
    expect(gridHost.classList.contains('bb-pattern-grid-host--hug')).toBe(true);

    await act(async () => {
      handle.dispatchEvent(pointerEvent('pointerdown', 3, 100));
      globalThis.dispatchEvent(pointerEvent('pointermove', 3, 60));
    });
    expect(gridHost.classList.contains('bb-pattern-grid-host--hug')).toBe(false);
    expect(root.style.height).toBe(`${PANEL_MIN_HEIGHT + 40}px`);

    await act(async () => {
      globalThis.dispatchEvent(pointerEvent('pointerup', 3, 60));
    });
    expect(readPanelHeight()).toBe(PANEL_MIN_HEIGHT + 40);

    await act(async () => panel.dispose());
    container.remove();
  });
});
