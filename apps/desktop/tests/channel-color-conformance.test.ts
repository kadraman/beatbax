/**
 * FR-014 / T044: there is exactly one per-chip channel colour+label source —
 * `@beatbax/ui-tokens/channel-meta` — and every visual surface (Pattern Grid,
 * Song page lanes, step-editor Together matrix, channel mixer, song visualizer)
 * consumes it instead of keeping a local palette.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { projectSliceStepMatrix } from '@beatbax/app-core/editor/slice-step-matrix';
import {
  CHANNEL_COLORS,
  getChannelColor,
  getChannelMeta,
} from '@beatbax/ui-tokens/channel-meta';

import {
  createDesktopPatternGrid,
  type DesktopPatternGridHandle,
} from '../src/renderer/src/features/pattern-grid/DesktopPatternGrid';
import {
  createDesktopSongPage,
  type DesktopSongPageHandle,
} from '../src/renderer/src/features/song-page/DesktopSongPage';
import { DesktopSliceMatrix } from '../src/renderer/src/features/slice-matrix/DesktopSliceMatrix';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof ResizeObserver === 'undefined') {
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const FEATURES_DIR = resolve(__dirname, '../src/renderer/src/features');
const SURFACES = [
  'pattern-grid/DesktopPatternGrid.tsx',
  'song-page/DesktopSongPage.tsx',
  'slice-matrix/DesktopSliceMatrix.tsx',
  'tracker/DesktopTrackerPanel.tsx',
  'mixer/DesktopChannelMixer.tsx',
  'visualizer/DesktopSongVisualizer.tsx',
];

describe('FR-014 single channel colour source', () => {
  it('ui-tokens exposes the per-chip table and fallbacks', () => {
    expect(getChannelColor('gameboy', 1)).toBe(CHANNEL_COLORS.ch1);
    expect(getChannelMeta('gameboy', 3)).toMatchObject({ label: 'Wave', color: CHANNEL_COLORS.ch3 });
    // Per-chip differences: NES has a 5th channel, SID only 3 named voices, Genesis has 10.
    expect(getChannelColor('nes', 5)).toBe('#dcdcaa');
    expect(getChannelMeta('sid', 3).label).toBe('Voice 3');
    expect(getChannelMeta('sid', 4).label).toBe('Ch 4');
    expect(getChannelMeta('nes', 3).label).toBe('Triangle');
    expect(getChannelColor('genesis', 10)).toBe('#4fc1ff');
    // Beyond the chip table: stable fallback palette, labelled "Ch N".
    expect(getChannelColor('genesis', 10)).toBe('#4fc1ff');
    expect(getChannelMeta('gameboy', 9)).toEqual({ label: 'Ch 9', color: '#b5cea8' });
    // Aliases share the gameboy table.
    expect(getChannelColor('dmg', 1)).toBe(getChannelColor('gameboy', 1));
  });

  it('every visual surface imports channel-meta and declares no local palette', () => {
    for (const file of SURFACES) {
      const source = readFileSync(resolve(FEATURES_DIR, file), 'utf8');
      expect(source).toContain('@beatbax/ui-tokens/channel-meta');
      expect(source).not.toMatch(/CHANNEL_COLORS\s*=\s*\[/);
      expect(source).not.toMatch(/const\s+\w*[Cc]olou?r\w*\s*=\s*\[\s*'#[0-9a-fA-F]{6}'/);
    }
  });
});

describe('FR-014 rendered colours match the token source', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  const SONG = [
    'chip gameboy',
    'bpm 120',
    'inst lead type=pulse1 duty=50 env=12,down',
    'pat melody = C4 D4 E4 F4',
    'seq main = melody',
    'channel 1 => inst lead seq main',
    'play',
    '',
  ].join('\n');

  const toRgb = (hex: string): string => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  };

  it('Pattern Grid lane heads carry --ch from getChannelColor(chip, channelId) (spec 127)', async () => {
    let grid: DesktopPatternGridHandle;
    await act(async () => {
      grid = createDesktopPatternGrid(container, {});
      const ast = parse(SONG);
      grid.setSong(resolveSong(ast), ast, SONG);
    });
    // FR-001 / spec 127: colour arrives as the --ch custom property on the
    // gutter row (class + custom property, not inline computed style).
    const chip = container.querySelector<HTMLElement>('.bb-pgrid__gutter-row .bb-pgrid__chnum');
    expect(chip).not.toBeNull();
    const row = chip!.closest<HTMLElement>('.bb-pgrid__gutter-row');
    expect(row).not.toBeNull();
    expect(row!.style.getPropertyValue('--ch')).toBe(getChannelColor('gameboy', 1));
    await act(async () => grid!.dispose());
  });

  it('Song page channel rows set --bb-channel from getChannelColor(chip, channel) (spec 133 T030)', async () => {
    const FORM_SONG = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'pat b = D4',
      'section verse {',
      '  mel = a b',
      '  bass = b',
      '}',
      'form main = verse',
      'channel 1 => inst lead role mel form main',
      'channel 2 => inst lead role bass form main',
      '',
    ].join('\n');
    let page: DesktopSongPageHandle;
    await act(async () => {
      page = createDesktopSongPage(container, { onApplySource: jest.fn() });
      page.update(FORM_SONG, parse(FORM_SONG));
    });
    const ch1Row = container.querySelector<HTMLElement>('.bb-song-page__channel-row[data-channel-id="1"]');
    const ch2Row = container.querySelector<HTMLElement>('.bb-song-page__channel-row[data-channel-id="2"]');
    expect(ch1Row).not.toBeNull();
    expect(ch1Row!.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
    expect(ch2Row!.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 2));
    await act(async () => page!.dispose());
  });

  it('step-editor Together matrix row labels use getChannelColor(chip, channelId)', async () => {
    const ast = parse(SONG);
    const song = resolveSong(ast);
    const matrix = projectSliceStepMatrix(SONG, song, ast, { startStep: 0, endStep: 4 });
    const root: Root = createRoot(container);
    await act(async () => {
      root.render(createElement(DesktopSliceMatrix, {
        matrix,
        chip: 'gameboy',
        channels: { 1: { id: 1, muted: false, soloed: false, volume: 1 } },
        selected: null,
        playhead: null,
        patternPlayhead: null,
        cellWidth: 40,
        cellHeight: 38,
        tokenAt: () => '—',
        onPick: () => undefined,
      }));
    });
    const label = container.querySelector<HTMLElement>('.bb-tracker-slice__label[style]');
    expect(label).not.toBeNull();
    // jsdom may keep the hex or normalize to rgb depending on the property.
    const expected = getChannelColor('gameboy', 1);
    const value = label!.style.borderInlineStart;
    expect(value.includes(expected) || value.includes(toRgb(expected))).toBe(true);
    // Spec 121: matrix cells also carry --bb-channel for the bb-stepcell vocabulary.
    const cell = container.querySelector<HTMLElement>('.bb-tracker-slice__cell');
    expect(cell).not.toBeNull();
    expect(cell!.style.getPropertyValue('--bb-channel')).toBe(expected);
    await act(async () => root.unmount());
  });

  it('step-editor Alone rows set --bb-channel from getChannelColor(chip, channel) (spec 121 T002)', async () => {
    const { createDesktopTrackerPanel } = await import('../src/renderer/src/features/tracker/DesktopTrackerPanel');
    let panel: Awaited<ReturnType<typeof createDesktopTrackerPanel>>;
    await act(async () => {
      panel = createDesktopTrackerPanel(container, { applySource: jest.fn() });
      const ast = parse(SONG);
      panel.setParseState(SONG, ast, resolveSong(ast));
      panel.show();
    });
    const steps = container.querySelector<HTMLElement>('.bb-tracker-panel__steps');
    expect(steps).not.toBeNull();
    expect(steps!.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
    // The header channel chip and row label consume the same custom property.
    const chnum = container.querySelector<HTMLElement>('.bb-tracker-panel__title .bb-chnum');
    expect(chnum).not.toBeNull();
    expect(chnum!.style.getPropertyValue('--bb-channel')).toBe(getChannelColor('gameboy', 1));
    await act(async () => panel!.dispose());
  });
});
