/**
 * settings.store — nanostores atoms for all user-configurable preferences.
 *
 * Each atom reads its initial value from localStorage via StorageKey and
 * persists changes back on write. Components that read these atoms react
 * automatically to changes without polling.
 */

import { atom } from 'nanostores';
import {
  EDITOR_FONT_SIZE_DEFAULT,
  EDITOR_VIEW_DEFAULTS,
  clampEditorFontSize,
  normalizeEditorCursorStyle,
  normalizeEditorFontFamily,
  normalizeEditorLineNumbers,
  normalizeEditorTabSize,
  normalizeEditorWhitespace,
  type EditorCursorStyle,
  type EditorFontFamilyId,
  type EditorLineNumbers,
  type EditorWhitespace,
} from '../editor/editor-view-options.js';
import { EDITING_MODE_DEFAULT, normalizeEditingMode, type EditingMode } from '../utils/editing-mode.js';
import {
  KNOB_BAR_PLACEMENT_DEFAULT,
  NOTE_LENGTH_SHRINK_DEFAULT,
  STEP_ROW_LAYOUT_DEFAULT,
  normalizeKnobBarPlacement,
  normalizeNoteLengthShrink,
  normalizeStepRowLayout,
  type KnobBarPlacement,
  type NoteLengthShrink,
  type StepRowLayout,
} from '../editor/step-editor-options.js';
import { storage, StorageKey } from '../utils/local-storage.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function boolAtom(key: string, defaultVal: boolean) {
  const stored = storage.get(key);
  const initial = stored !== undefined ? stored === 'true' : defaultVal;
  const a = atom<boolean>(initial);
  let first = true;
  a.subscribe((v) => { if (first) { first = false; return; } storage.set(key, v ? 'true' : 'false'); });
  return a;
}

function stringAtom<T extends string>(key: string, defaultVal: T) {
  const stored = storage.get(key);
  const initial: T = (stored as T) ?? defaultVal;
  const a = atom<T>(initial);
  let first = true;
  a.subscribe((v) => { if (first) { first = false; return; } storage.set(key, v); });
  return a;
}

function numberAtom(key: string, defaultVal: number) {
  const stored = storage.get(key);
  const parsed = stored !== undefined ? Number(stored) : NaN;
  const initial = Number.isFinite(parsed) ? parsed : defaultVal;
  const a = atom<number>(initial);
  let first = true;
  a.subscribe((v) => { if (first) { first = false; return; } storage.set(key, String(v)); });
  return a;
}

function exactBoolAtom(key: string, defaultVal: boolean) {
  const stored = storage.get(key);
  const initial = stored === 'true' ? true : stored === 'false' ? false : defaultVal;
  if (stored !== undefined && stored !== (initial ? 'true' : 'false')) {
    storage.set(key, initial ? 'true' : 'false');
  }
  const a = atom<boolean>(initial);
  let first = true;
  a.subscribe((v) => { if (first) { first = false; return; } storage.set(key, v ? 'true' : 'false'); });
  return a;
}

function choiceAtom<T extends string>(key: string, defaultVal: T, normalize: (value: unknown) => T) {
  const stored = storage.get(key);
  const initial = stored === undefined ? defaultVal : normalize(stored);
  if (stored !== undefined && stored !== initial) storage.set(key, initial);
  const a = atom<T>(initial);
  let first = true;
  a.subscribe((v) => {
    if (first) { first = false; return; }
    const next = normalize(v);
    if (next !== v) { a.set(next); return; }
    storage.set(key, next);
  });
  return a;
}

function clampedNumberAtom(key: string, defaultVal: number, clamp: (value: number) => number) {
  const stored = storage.get(key);
  const parsed = stored !== undefined ? Number(stored) : NaN;
  const initial = clamp(Number.isFinite(parsed) ? parsed : defaultVal);
  if (stored !== undefined && stored !== String(initial)) storage.set(key, String(initial));
  const a = atom<number>(initial);
  let first = true;
  a.subscribe((v) => {
    if (first) { first = false; return; }
    const next = clamp(v);
    if (next !== v) { a.set(next); return; }
    storage.set(key, String(next));
  });
  return a;
}

// ─── General ──────────────────────────────────────────────────────────────────

// settingTheme is purely UI state — it does NOT write to StorageKey.THEME.
// ThemeManager owns that key: 'dark'/'light' = explicit choice, absent = follow OS.
// We read 'system' when the key is absent so the radio shows the correct selection.
export const settingTheme = (() => {
  const initial: 'dark' | 'light' | 'system' = storage.has(StorageKey.THEME)
    ? (storage.get(StorageKey.THEME) as 'dark' | 'light')
    : 'system';
  return atom<'dark' | 'light' | 'system'>(initial);
})();

// Reduce-motion preference (feature 122, theme-standard.md): 'system' (default) = follow
// prefers-reduced-motion; 'on'/'off' = explicit override.
export const settingReduceMotion = stringAtom<'system' | 'on' | 'off'>(
  StorageKey.REDUCE_MOTION,
  'system',
);

export const settingToolbarStyle = stringAtom<'icons+labels' | 'icons'>(
  StorageKey.TOOLBAR_STYLE,
  'icons+labels',
);

/** Desktop Visual vs Code editing mode (spec 116). Default Visual. */
export const settingEditingMode = choiceAtom<EditingMode>(
  StorageKey.EDITING_MODE,
  EDITING_MODE_DEFAULT,
  normalizeEditingMode,
);

export const settingShowToolbar        = boolAtom(StorageKey.PANEL_VIS_TOOLBAR,        true);
export const settingShowTransportBar   = boolAtom(StorageKey.PANEL_VIS_TRANSPORT_BAR,  true);
export const settingShowPatternGrid    = boolAtom(StorageKey.PANEL_VIS_PATTERN_GRID,   false);
/** FR-008 (spec 117/118): keep newly added/duplicated/moved blocks in view — scroll only, default on. */
export const settingPatternGridAutoFollow = boolAtom(StorageKey.PANEL_VIS_PATTERN_GRID_AUTO_FOLLOW, true);
export const settingShowPatternTracker = boolAtom(StorageKey.PANEL_VIS_PATTERN_TRACKER, false);
/** Step editor: cells a shorter note releases become rests (default) or are deleted. */
export const settingTrackerLengthShrink = choiceAtom<NoteLengthShrink>(
  StorageKey.TRACKER_LENGTH_SHRINK,
  NOTE_LENGTH_SHRINK_DEFAULT,
  normalizeNoteLengthShrink,
);
/** Step editor knob bar placement: below the steps, beside them, or auto by width. */
export const settingTrackerKnobLayout = choiceAtom<KnobBarPlacement>(
  StorageKey.TRACKER_KNOB_LAYOUT,
  KNOB_BAR_PLACEMENT_DEFAULT,
  normalizeKnobBarPlacement,
);
/** Step editor step cells: rows of 16 (default) or one row that scrolls sideways. */
export const settingTrackerStepRows = choiceAtom<StepRowLayout>(
  StorageKey.TRACKER_STEP_ROWS,
  STEP_ROW_LAYOUT_DEFAULT,
  normalizeStepRowLayout,
);
export const settingShowInstrumentEditor = boolAtom(StorageKey.PANEL_VIS_INSTRUMENT_EDITOR, false);
export const settingShowChannelMixer   = boolAtom(StorageKey.PANEL_VIS_CHANNEL_MIXER,  true);
export const settingShowSongVisualizer = boolAtom(StorageKey.PANEL_VIS_SONG_VISUALIZER, false);
export const settingShowChannelMixerLegacy = settingShowSongVisualizer;
export const settingVizBgEffect        = stringAtom<'none' | 'starfield' | 'scanlines' | 'matrix-rain' | 'custom-image'>(
  StorageKey.VIZ_BG_EFFECT,
  'none',
);
export const settingVizBgImage         = stringAtom<string>(StorageKey.VIZ_BG_IMAGE, '');

// ─── Editor ───────────────────────────────────────────────────────────────────

export const settingAutoSave        = boolAtom(StorageKey.AUTO_SAVE,         true);
export const settingAutoSaveDelay   = numberAtom(StorageKey.AUTO_SAVE_DELAY, 1000);
export const settingFileReload      = stringAtom<'reloadIfUnmodified' | 'alwaysAsk' | 'alwaysReload' | 'off'>(
  StorageKey.FILE_RELOAD,
  'reloadIfUnmodified',
);
export const settingWordWrap        = boolAtom(StorageKey.WORD_WRAP,         false);

/** Editor debounce delay when auto-save is enabled; 0 when disabled. */
export function getEffectiveAutoSaveDelay(): number {
  return settingAutoSave.get() ? settingAutoSaveDelay.get() : 0;
}
export const settingFoldComments    = boolAtom(StorageKey.FOLD_COMMENTS,     false);
export const settingCodeLens        = boolAtom(StorageKey.CODELENS,          true);
export const settingCodeLensPatterns    = boolAtom(StorageKey.CODELENS_PATTERNS,    true);
export const settingCodeLensSequences   = boolAtom(StorageKey.CODELENS_SEQUENCES,   true);
export const settingCodeLensInstruments = boolAtom(StorageKey.CODELENS_INSTRUMENTS, true);
export const settingCodeLensEffects     = boolAtom(StorageKey.CODELENS_EFFECTS,     true);
export const settingBeatDecorations = boolAtom(StorageKey.BEAT_DECORATIONS,  true);
export const settingDefaultBpm      = numberAtom(StorageKey.BPM,              128);
export const settingSongArtist      = stringAtom<string>(StorageKey.SONG_ARTIST, '');
export const settingFontSize        = clampedNumberAtom(StorageKey.FONT_SIZE, EDITOR_FONT_SIZE_DEFAULT, clampEditorFontSize);
export const settingEditorFontFamily = choiceAtom<EditorFontFamilyId>(
  StorageKey.FONT_FAMILY,
  EDITOR_VIEW_DEFAULTS.fontFamily,
  normalizeEditorFontFamily,
);
export const settingEditorTabSize = clampedNumberAtom(
  StorageKey.TAB_SIZE,
  EDITOR_VIEW_DEFAULTS.tabSize,
  (value) => normalizeEditorTabSize(value),
);
export const settingEditorMinimap = exactBoolAtom(StorageKey.MINIMAP, EDITOR_VIEW_DEFAULTS.minimap);
export const settingEditorLineNumbers = choiceAtom<EditorLineNumbers>(
  StorageKey.LINE_NUMBERS,
  EDITOR_VIEW_DEFAULTS.lineNumbers,
  normalizeEditorLineNumbers,
);
export const settingEditorWhitespace = choiceAtom<EditorWhitespace>(
  StorageKey.WHITESPACE,
  EDITOR_VIEW_DEFAULTS.whitespace,
  normalizeEditorWhitespace,
);
export const settingEditorIndentGuides = exactBoolAtom(StorageKey.INDENT_GUIDES, EDITOR_VIEW_DEFAULTS.indentGuides);
export const settingEditorCursorStyle = choiceAtom<EditorCursorStyle>(
  StorageKey.CURSOR_STYLE,
  EDITOR_VIEW_DEFAULTS.cursorStyle,
  normalizeEditorCursorStyle,
);
export const settingEditorMouseWheelZoom = exactBoolAtom(
  StorageKey.MOUSE_WHEEL_ZOOM,
  EDITOR_VIEW_DEFAULTS.mouseWheelZoom,
);

// ─── Playback ─────────────────────────────────────────────────────────────────

export const settingAudioSampleRate = stringAtom<'44100' | '48000' | '96000'>(
  StorageKey.AUDIO_SAMPLE_RATE,
  '44100',
);

export const settingDefaultLoop = boolAtom(StorageKey.PLAYBACK_LOOP, false);

export const settingAudioBufferFrames = stringAtom<'1024' | '2048' | '4096' | '8192'>(
  StorageKey.AUDIO_BUFFER_FRAMES,
  '4096',
);

// ─── Features ─────────────────────────────────────────────────────────────────

export const settingFeatureAI              = boolAtom(StorageKey.AI_ASSISTANT,              false);
export const settingFeaturePerChannelAnalyser = boolAtom(StorageKey.FEATURE_PER_CHANNEL_ANALYSER, false);
export const settingFeatureChannelMixer    = boolAtom(StorageKey.FEATURE_CHANNEL_MIXER,      true);
export const settingFeaturePatternGrid     = boolAtom(StorageKey.FEATURE_PATTERN_GRID,      false);
export const settingFeatureHotReload       = boolAtom(StorageKey.FEATURE_HOT_RELOAD,        false);
export const settingFeatureSongVisualizer  = boolAtom(StorageKey.FEATURE_SONG_VISUALIZER,   false);
export const settingFeatureInstrumentEditor = boolAtom(StorageKey.FEATURE_INSTRUMENT_EDITOR, false);

// ─── MIDI step entry ──────────────────────────────────────────────────────────

export const settingMidiInputEnabled       = boolAtom(StorageKey.MIDI_INPUT_ENABLED,       false);
export const settingMidiInputDevice        = stringAtom<string>(StorageKey.MIDI_INPUT_DEVICE, '');
export const settingMidiStepLength         = stringAtom<'inherit' | '1' | '2' | '4' | '8' | '16'>(
  StorageKey.MIDI_STEP_LENGTH,
  'inherit',
);
export const settingMidiEmitDurations      = boolAtom(StorageKey.MIDI_EMIT_DURATIONS,      false);
export const settingMidiEntryMode          = stringAtom<'insert' | 'overwrite-selection'>(
  StorageKey.MIDI_ENTRY_MODE,
  'insert',
);
export const settingMidiAutoAdvance        = boolAtom(StorageKey.MIDI_AUTO_ADVANCE,        true);
export const settingMidiAuditionNotes      = boolAtom(StorageKey.MIDI_AUDITION_NOTES,      false);
export const settingMidiUseNoteDuration    = boolAtom(StorageKey.MIDI_USE_NOTE_DURATION,    false);
export const settingMidiScaleSnapMode      = stringAtom<'off' | 'snap' | 'filter'>(
  StorageKey.MIDI_SCALE_SNAP_MODE,
  'off',
);

// ─── Advanced ─────────────────────────────────────────────────────────────────

export const settingLogLevel = stringAtom<'error' | 'warn' | 'info' | 'debug'>(
  StorageKey.LOG_LEVEL,
  'warn',
);

export const settingDebugOverlay      = boolAtom(StorageKey.DEBUG_OVERLAY,       false);
export const settingDebugOverlayPosition = stringAtom<'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'>(
  StorageKey.DEBUG_OVERLAY_POSITION,
  'top-right',
);
export const settingDebugOverlayOpacity = numberAtom(StorageKey.DEBUG_OVERLAY_OPACITY, 70);
export const settingDebugOverlayFontSize = numberAtom(StorageKey.DEBUG_OVERLAY_FONT_SIZE, 11);
export const settingDebugExposePlayer = boolAtom(StorageKey.DEBUG_EXPOSE_PLAYER, true);

// ─── Reset helpers ────────────────────────────────────────────────────────────

/** Keys belonging to each section — used by "Reset section to defaults". */
export const SECTION_KEYS: Record<string, string[]> = {
  general: [
    StorageKey.THEME,
    StorageKey.TOOLBAR_STYLE,
    StorageKey.EDITING_MODE,
    StorageKey.PANEL_VIS_TOOLBAR,
    StorageKey.PANEL_VIS_TRANSPORT_BAR,
    StorageKey.PANEL_VIS_PATTERN_GRID,
    StorageKey.PANEL_VIS_PATTERN_TRACKER,
    StorageKey.PANEL_VIS_CHANNEL_MIXER,
    StorageKey.PANEL_VIS_SONG_VISUALIZER,
    StorageKey.VIZ_BG_EFFECT,
    StorageKey.VIZ_BG_IMAGE,
  ],
  editor: [
    StorageKey.AUTO_SAVE,
    StorageKey.AUTO_SAVE_DELAY,
    StorageKey.FILE_RELOAD,
    StorageKey.WORD_WRAP,
    StorageKey.FOLD_COMMENTS,
    StorageKey.CODELENS,
    StorageKey.CODELENS_PATTERNS,
    StorageKey.CODELENS_SEQUENCES,
    StorageKey.CODELENS_INSTRUMENTS,
    StorageKey.CODELENS_EFFECTS,
    StorageKey.BEAT_DECORATIONS,
    StorageKey.BPM,
    StorageKey.SONG_ARTIST,
    StorageKey.FONT_SIZE,
    StorageKey.FONT_FAMILY,
    StorageKey.TAB_SIZE,
    StorageKey.MINIMAP,
    StorageKey.LINE_NUMBERS,
    StorageKey.WHITESPACE,
    StorageKey.INDENT_GUIDES,
    StorageKey.CURSOR_STYLE,
    StorageKey.MOUSE_WHEEL_ZOOM,
    StorageKey.MIDI_INPUT_ENABLED,
    StorageKey.MIDI_INPUT_DEVICE,
    StorageKey.MIDI_STEP_LENGTH,
    StorageKey.MIDI_EMIT_DURATIONS,
    StorageKey.MIDI_ENTRY_MODE,
    StorageKey.MIDI_AUTO_ADVANCE,
    StorageKey.MIDI_AUDITION_NOTES,
    StorageKey.MIDI_USE_NOTE_DURATION,
    StorageKey.MIDI_SCALE_SNAP_MODE,
  ],
  playback: [
    StorageKey.AUDIO_SAMPLE_RATE,
    StorageKey.PLAYBACK_LOOP,
    StorageKey.AUDIO_BUFFER_FRAMES,
  ],
  features: [
    StorageKey.AI_ASSISTANT,
    StorageKey.FEATURE_PER_CHANNEL_ANALYSER,
    StorageKey.FEATURE_CHANNEL_MIXER,
    StorageKey.FEATURE_PATTERN_GRID,
    StorageKey.FEATURE_HOT_RELOAD,
    StorageKey.FEATURE_SONG_VISUALIZER,
  ],
  ai: [
    StorageKey.CHAT_SETTINGS,
    StorageKey.CHAT_MODE,
  ],
  advanced: [
    StorageKey.DEBUG_OVERLAY,
    StorageKey.DEBUG_OVERLAY_POSITION,
    StorageKey.DEBUG_OVERLAY_OPACITY,
    StorageKey.DEBUG_OVERLAY_FONT_SIZE,
  ],
};
