import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import {
  createDesktopTrackerPanel,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/components/panels/DesktopTrackerPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SONG = [
  'chip gameboy',
  'inst lead type=pulse1',
  'inst bass type=pulse2',
  'pat lead_pat = C4 D4 E4 F4',
  'pat bass_pat = C3 D3',
  'channel 1 => inst lead seq lead_pat',
  'channel 2 => inst bass seq bass_pat',
  '',
].join('\n');

describe('step editor edit scope (T032)', () => {
  let container: HTMLDivElement;
  let panel: DesktopTrackerPanelHandle;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
    });
  });

  afterEach(async () => {
    await act(async () => panel.dispose());
    container.remove();
  });

  async function open(): Promise<void> {
    const ast = parse(SONG);
    await act(async () => {
      panel.setParseState(SONG, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: null, startStep: 0, endStep: 4 });
      panel.show();
    });
  }

  function button(text: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find((el) => el.textContent === text);
  }

  it('offers Alone, Ghosts and Together scopes', async () => {
    await open();
    expect(button('Alone')).toBeDefined();
    expect(button('Ghosts')).toBeDefined();
    expect(button('Together')).toBeDefined();
    // Alone by default: no matrix, no ghosts.
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
    expect(container.querySelector('.bb-tracker-panel__ghost')).toBeNull();
  });

  it('Together shows the multi-channel matrix', async () => {
    await open();
    await act(async () => button('Together')!.click());
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
  });

  it('Ghosts shows faint notes from other channels behind the selected pattern', async () => {
    await open();
    await act(async () => button('Ghosts')!.click());
    // No full matrix, but the single lane plus a faint ghost strip remain.
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
    const ghosts = container.querySelectorAll('.bb-tracker-panel__ghost');
    expect(ghosts.length).toBeGreaterThan(0);
    const tokens = Array.from(ghosts).map((el) => el.textContent);
    expect(tokens).toContain('C3'); // bass_pat note ghosting the lead lane
  });

  it('returns to Alone to hide context', async () => {
    await open();
    await act(async () => button('Ghosts')!.click());
    expect(container.querySelector('.bb-tracker-panel__ghost')).not.toBeNull();
    await act(async () => button('Alone')!.click());
    expect(container.querySelector('.bb-tracker-panel__ghost')).toBeNull();
  });

  it('setScope on the handle maps setAllChannels for compatibility', async () => {
    await open();
    await act(async () => panel.setAllChannels(true));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
    await act(async () => panel.setAllChannels(false));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
  });

  it('Ghosts render at the foot of the cell, after the cell button (117 mockup 03)', async () => {
    await open();
    await act(async () => button('Ghosts')!.click());
    const ghosts = container.querySelector('.bb-tracker-panel__ghosts');
    expect(ghosts).not.toBeNull();
    expect(ghosts!.previousElementSibling?.tagName).toBe('BUTTON');
    // Legend chip explains what ghosts are.
    expect(container.textContent).toContain('Ghosts: other channels at the same song steps');
  });

  it('Together wraps matrix columns in pages of 16 and marks pattern runs', async () => {
    const longSong = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 C4 C4 C4 C4 C4 C4 C4',
      'seq s = a*4',
      'channel 1 => inst lead seq s',
      '',
    ].join('\n');
    const ast = parse(longSong);
    await act(async () => {
      panel.setParseState(longSong, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'a', seqName: 's', startStep: 0, endStep: 32 });
      panel.show();
    });
    await act(async () => button('Together')!.click());

    const pages = container.querySelectorAll('.bb-tracker-slice__grid[data-step-page]');
    expect(pages).toHaveLength(2);
    // 16 step headers per page (plus the label cell).
    expect(pages[0].querySelectorAll('.bb-tracker-slice__step')).toHaveLength(16);
    expect(pages[1].querySelectorAll('.bb-tracker-slice__step')).toHaveLength(16);
    // a*4 = four 8-step passes: a run-start marker at steps 1, 9, 17, 25.
    const runStarts = container.querySelectorAll('.bb-tracker-slice__cell[data-run-start="true"]');
    expect(runStarts.length).toBe(4);
    // Second page header names its song-step range.
    expect(pages[1].querySelector('.bb-tracker-slice__label')?.textContent).toContain('17–32');
  });

  it('Together caps a long window at 64 steps with a notice (FR-011)', async () => {
    const longSong = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4 C4',
      'seq s = a*4',
      'channel 1 => inst lead seq s',
      '',
    ].join('\n');
    const ast = parse(longSong);
    await act(async () => {
      panel.setParseState(longSong, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'a', seqName: 's', startStep: 0, endStep: 128 });
      panel.show();
    });
    await act(async () => button('Together')!.click());

    // 128-step block capped to 64 display steps = 4 pages of 16.
    const pages = container.querySelectorAll('.bb-tracker-slice__grid[data-step-page]');
    expect(pages).toHaveLength(4);
    expect(container.textContent).toContain('Window capped at 64 steps');
  });
});
