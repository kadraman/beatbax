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
    // The tethered block's row (channel 1) is the selected editing row even
    // before a cell is picked: its label is marked on every page and its cells
    // are NOT desaturated read-only (single-channel song, so zero read-only cells).
    const selectedLabels = container.querySelectorAll('.bb-tracker-slice__label--selected');
    expect(selectedLabels.length).toBeGreaterThan(0);
    expect([...selectedLabels].every((el) => el.textContent?.includes('Ch 1'))).toBe(true);
    expect(container.querySelectorAll('.bb-tracker-slice__cell.bb-stepcell--readonly')).toHaveLength(0);
    // The pre-121 run-start data hook is preserved.
    expect(container.querySelectorAll('.bb-tracker-slice__cell[data-run-start="true"]')).toHaveLength(4);
    // Cells carry the FR-014 channel colour as --bb-channel.
    const cell = container.querySelector<HTMLElement>('.bb-tracker-slice__cell');
    expect(cell?.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
  });

  it('marks the tethered block row as the editing row and dims the other row labels', async () => {
    await open();
    await act(async () => button('Together')!.click());

    // Channel 1 is tethered (block anchor) — its row label is the selected one,
    // channel 2's label dims.
    const selectedLabels = container.querySelectorAll('.bb-tracker-slice__label--selected');
    expect(selectedLabels).toHaveLength(1);
    expect(selectedLabels[0].textContent).toContain('Ch 1');
    expect(selectedLabels[0].getAttribute('title')).toContain('editing');
    const dimmedLabels = container.querySelectorAll('.bb-tracker-slice__label--dimmed');
    expect(dimmedLabels).toHaveLength(1);
    expect(dimmedLabels[0].textContent).toContain('Ch 2');

    // The tethered block's first step is marked as the selected cell; the
    // non-selected row's cells (channel 2's two steps in the window) render
    // desaturated read-only.
    expect(container.querySelectorAll('.bb-tracker-slice__cell[aria-pressed="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('.bb-tracker-slice__cell.bb-stepcell--readonly')).toHaveLength(2);
  });

  it('Together in-place editing: picked row carries the FX/INST lanes, no duplicate editor below', async () => {
    await open();
    await act(async () => button('Together')!.click());

    // Pick a cell on channel 1's row.
    const cell = container.querySelector<HTMLButtonElement>(
      '.bb-tracker-slice__cell[aria-label^="Channel 1, song step 1:"]',
    )!;
    await act(async () => cell.click());

    // The picked row is the editable row inside the matrix: FX + INST lane
    // cells render directly beneath it (4 window steps, one page).
    expect(container.querySelectorAll('.bb-fxlane-cell')).toHaveLength(4);
    expect(container.querySelectorAll('.bb-instlane-cell')).toHaveLength(4);
    // The matrix's wide label track spells the lanes out in full.
    const laneLabels = Array.from(container.querySelectorAll('.bb-tracker-slice__label')).map((el) => el.textContent);
    expect(laneLabels).toContain('Effects');
    expect(laneLabels).toContain('Instrument');
    // The picked cell carries the selection outline.
    expect(container.querySelectorAll('.bb-tracker-slice__cell.bb-stepcell--selected')).toHaveLength(1);
    // The step row is NOT duplicated in a separate editor below the matrix.
    expect(container.querySelector('[data-testid="tracker-step-pages"]')).toBeNull();

    // Clicking another channel's row moves the editing lanes there.
    const other = container.querySelector<HTMLButtonElement>(
      '.bb-tracker-slice__cell[aria-label^="Channel 2, song step 1:"]',
    )!;
    await act(async () => other.click());
    expect(container.querySelectorAll('.bb-tracker-slice__cell.bb-stepcell--selected')).toHaveLength(1);
    expect(container.querySelectorAll('.bb-fxlane-cell')).toHaveLength(4);
    expect(container.querySelector('[data-testid="tracker-step-pages"]')).toBeNull();
  });

  it('Together matrix cells carry FX/INS corner tags on head steps only (parity with Alone cells)', async () => {
    const song = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat lead_pat = inst lead C4<vib:3,5> _ _ D4',
      'seq s = lead_pat',
      'channel 1 => inst lead seq s',
      '',
    ].join('\n');
    const ast = parse(song);
    await act(async () => {
      panel.setParseState(song, ast, resolveSong(ast));
      panel.setBlockAnchor({ channelId: 1, patName: 'lead_pat', seqName: 's', startStep: 0, endStep: 4 });
      panel.show();
    });
    await act(async () => button('Together')!.click());

    // The effect head (step 1) gets the FX chip; sustains and the plain D4 do not.
    const fxChips = container.querySelectorAll('.bb-tracker-slice__cell .bb-stepcell__fx');
    expect(fxChips).toHaveLength(1);
    expect(fxChips[0].getAttribute('title')).toBe('vib:3,5');
    // The instrument marker head (step 1) gets the INS chip; held steps do not.
    const instChips = container.querySelectorAll('.bb-tracker-slice__cell .bb-stepcell__inst');
    expect(instChips).toHaveLength(1);
    expect(instChips[0].getAttribute('title')).toBe('inst lead');
    // The tag data is also exposed on the cell's aria-label for screen readers.
    const head = container.querySelector(
      '.bb-tracker-slice__cell[aria-label*="effects vib:3,5"][aria-label*="instrument lead"]',
    );
    expect(head).not.toBeNull();
    expect(head!.getAttribute('aria-label')).toContain('song step 1');
    // The token text is wrapped in its own clipping span: matrix cells keep
    // overflow visible so the FX/INS corner chips can overhang the cell top
    // (vocab `.cell .fx`), while long tokens still clip to the cell.
    const tokenSpan = head!.querySelector('.bb-stepcell__token');
    expect(tokenSpan).not.toBeNull();
    expect(tokenSpan!.textContent).toBe('C4');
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
