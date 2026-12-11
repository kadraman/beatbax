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
});
