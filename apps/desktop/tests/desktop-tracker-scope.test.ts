import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import {
  createDesktopTrackerPanel,
  type DesktopTrackerPanelHandle,
} from '../src/renderer/src/features/tracker/DesktopTrackerPanel';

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

  it('offers Alone and Together scopes (Ghosts removed — Desktop-only, spec 120 decision)', async () => {
    await open();
    expect(button('Alone')).toBeDefined();
    expect(button('Together')).toBeDefined();
    expect(button('Ghosts')).toBeUndefined();
    // Alone by default: no matrix.
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
  });

  it('Together shows the multi-channel matrix', async () => {
    await open();
    await act(async () => button('Together')!.click());
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
  });

  it('returns to Alone to hide the matrix', async () => {
    await open();
    await act(async () => button('Together')!.click());
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
    await act(async () => button('Alone')!.click());
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
  });

  it('setScope on the handle maps setAllChannels for compatibility', async () => {
    await open();
    await act(async () => panel.setAllChannels(true));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).not.toBeNull();
    await act(async () => panel.setAllChannels(false));
    expect(container.querySelector('[aria-label="All Channels step matrix"]')).toBeNull();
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

  it('spec 121 T031/T032: repeat passes are hatched with restart markers, other rows desaturated', async () => {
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

    // Passes 2–4 of the 8-step pattern are hatched repeat passes (24 of 32 cells).
    expect(container.querySelectorAll('.bb-stepcell--repeat')).toHaveLength(24);
    // ↻ restart marker where each repeat pass after the first starts (steps 9, 17, 25).
    expect(container.querySelectorAll('.bb-stepcell__restart')).toHaveLength(3);
    // No row is selected yet, so every matrix cell renders desaturated read-only.
    expect(container.querySelectorAll('.bb-tracker-slice__cell.bb-stepcell--readonly')).toHaveLength(32);
    // The pre-121 run-start data hook is preserved.
    expect(container.querySelectorAll('.bb-tracker-slice__cell[data-run-start="true"]')).toHaveLength(4);
    // Cells carry the FR-014 channel colour as --bb-channel.
    const cell = container.querySelector<HTMLElement>('.bb-tracker-slice__cell');
    expect(cell?.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
  });

  it('spec 121 QA round: no continues marker; matrix cells size to the zoom track', async () => {
    const longSong = [
      'chip gameboy',
      'inst lead type=pulse1',
      `pat a = ${Array.from({ length: 32 }, () => 'C4').join(' ')}`,
      'seq s = a',
      'channel 1 => inst lead seq s',
      '',
    ].join('\n');
    const ast = parse(longSong);
    await act(async () => {
      panel.setParseState(longSong, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'a', seqName: 's', startStep: 0, endStep: 16 });
      panel.show();
    });
    await act(async () => button('Together')!.click());

    // The `continues N more` marker was removed in QA (low value next to the page
    // wrap): no marker span, no --cut cell.
    expect(container.querySelector('.bb-stepcell__continues')).toBeNull();
    expect(container.querySelector('.bb-tracker-slice__cell--cut')).toBeNull();

    // Cells fill their grid track at every zoom: the matrix root carries the
    // --bb-cell-w/--bb-cell-h vars from the zoom control (SM/MD/LG).
    const matrix = container.querySelector<HTMLElement>('.bb-tracker-slice')!;
    expect(matrix).not.toBeNull();
    expect(matrix.style.getPropertyValue('--bb-cell-w')).toBe('42px'); // MD default
    expect(matrix.style.getPropertyValue('--bb-cell-h')).toBe('38px');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Cell size SM"]')!.click();
    });
    expect(matrix.style.getPropertyValue('--bb-cell-w')).toBe('34px');
    expect(matrix.style.getPropertyValue('--bb-cell-h')).toBe('32px');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Cell size LG"]')!.click();
    });
    expect(matrix.style.getPropertyValue('--bb-cell-w')).toBe('52px');
    expect(matrix.style.getPropertyValue('--bb-cell-h')).toBe('46px');
    // Grid tracks follow the same width.
    const grid = container.querySelector<HTMLElement>('.bb-tracker-slice__grid')!;
    expect(grid.style.gridTemplateColumns).toContain('52px');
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
