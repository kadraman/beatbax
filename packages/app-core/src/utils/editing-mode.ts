/**
 * Desktop editing mode (spec 116): exclusive Visual vs Code workspace layouts.
 */

export type EditingMode = 'visual' | 'code';

export const EDITING_MODE_DEFAULT: EditingMode = 'visual';

export function normalizeEditingMode(value: unknown): EditingMode {
  if (value === 'code' || value === 'text') return 'code';
  return 'visual';
}

/** Panels that live in the Code layout only; opening one from Visual switches to Code. */
const CODE_ONLY_PANELS = new Set<string>([
  'output',
  'problems',
  'song-visualizer',
  'channels',
  'help',
  'ai-assistant',
]);

export function isCodeOnlyPanel(panel: string): boolean {
  return CODE_ONLY_PANELS.has(panel);
}

/**
 * Code-only panels that open as overlays on top of the Visual layout instead of
 * switching to Code (spec 118 T045). `output` and `problems` stay Code-only.
 */
const VISUAL_OVERLAY_PANELS = new Set<string>([
  'song-visualizer',
  'channels',
  'help',
  'ai-assistant',
]);

export function isVisualOverlayPanel(panel: string): boolean {
  return VISUAL_OVERLAY_PANELS.has(panel);
}

/** Panels that live in the Visual layout only; opening one from Code switches to Visual. */
const VISUAL_ONLY_PANELS = new Set<string>(['pattern-grid', 'pattern-tracker']);

export function isVisualOnlyPanel(panel: string): boolean {
  return VISUAL_ONLY_PANELS.has(panel);
}
