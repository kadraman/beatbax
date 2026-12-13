import {
  normalizeEditingMode,
  EDITING_MODE_DEFAULT,
  isCodeOnlyPanel,
  isVisualOnlyPanel,
  isVisualOverlayPanel,
} from '../src/utils/editing-mode.js';

describe('editing mode (spec 116)', () => {
  it('defaults to visual', () => {
    expect(EDITING_MODE_DEFAULT).toBe('visual');
  });

  it('normalizes code (and legacy text) to code, everything else to visual', () => {
    expect(normalizeEditingMode('visual')).toBe('visual');
    expect(normalizeEditingMode('code')).toBe('code');
    expect(normalizeEditingMode('text')).toBe('code');
    expect(normalizeEditingMode('')).toBe('visual');
    expect(normalizeEditingMode(undefined)).toBe('visual');
    expect(normalizeEditingMode('Code')).toBe('visual');
    expect(normalizeEditingMode(1)).toBe('visual');
  });

  it('classifies mode-specific panels', () => {
    for (const panel of ['output', 'problems', 'song-visualizer', 'channels', 'help', 'ai-assistant']) {
      expect(isCodeOnlyPanel(panel)).toBe(true);
      expect(isVisualOnlyPanel(panel)).toBe(false);
    }
    for (const panel of ['pattern-grid', 'pattern-tracker']) {
      expect(isVisualOnlyPanel(panel)).toBe(true);
      expect(isCodeOnlyPanel(panel)).toBe(false);
    }
    for (const panel of ['toolbar', 'transport-bar', 'channel-mixer', 'instrument-editor']) {
      expect(isCodeOnlyPanel(panel)).toBe(false);
      expect(isVisualOnlyPanel(panel)).toBe(false);
    }
  });

  it('T045: overlay panels are a subset of code-only panels; output/problems are not overlays', () => {
    for (const panel of ['song-visualizer', 'channels', 'help', 'ai-assistant']) {
      expect(isVisualOverlayPanel(panel)).toBe(true);
      expect(isCodeOnlyPanel(panel)).toBe(true);
    }
    for (const panel of ['output', 'problems', 'toolbar', 'pattern-grid']) {
      expect(isVisualOverlayPanel(panel)).toBe(false);
    }
  });
});
