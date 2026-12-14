/**
 * Local Storage — typed, namespace-safe wrapper around window.localStorage.
 *
 * All keys are automatically prefixed with `beatbax:` to avoid collisions.
 *
 * Usage:
 *   const store = new BeatBaxStorage();
 *   store.set('editor.theme', 'dark');
 *   store.get('editor.theme');          // → 'dark'
 *   store.get('editor.theme', 'light'); // → 'dark' (or 'light' if absent)
 *   store.remove('editor.theme');
 *   store.clear();                      // removes only beatbax:* keys
 *
 * Or use the pre-built typed helpers in BeatBaxSettings.
 */

import { createLogger } from '@beatbax/engine/util/logger';

const log = createLogger('ui:local-storage');

// ─── Constants ────────────────────────────────────────────────────────────────

export const STORAGE_PREFIX = 'beatbax:';

// ─── Well-known keys ─────────────────────────────────────────────────────────

/** All storage keys used by the app. Centralised here to prevent typos. */
export const StorageKey = {
  /** Last editor content (string). */
  EDITOR_CONTENT: 'editor.content',
  /** Active colour theme ('dark' | 'light' | 'system'). */
  THEME: 'ui.theme',
  /** Reduce-motion override ('system' | 'on' | 'off'). */
  REDUCE_MOTION: 'ui.reduceMotion',
  /** Toolbar style ('icons+labels' | 'icons'). */
  TOOLBAR_STYLE: 'ui.toolbarStyle',
  /** BPM preference (number encoded as string). */
  BPM: 'editor.bpm',
  /** Default song artist used by New Song Wizard. */
  SONG_ARTIST: 'editor.songArtist',
  /** Auto-save enabled flag (boolean). */
  AUTO_SAVE: 'editor.autoSave',
  /** Auto-save debounce delay in milliseconds (desktop). */
  AUTO_SAVE_DELAY: 'editor.autoSaveDelay',
  /** When the open file changes on disk (desktop). */
  FILE_RELOAD: 'editor.fileReload',
  /** Word wrap enabled flag (boolean). */
  WORD_WRAP: 'editor.wordWrap',
  /** Fold all block comments enabled flag (boolean). */
  FOLD_COMMENTS: 'editor.foldComments',
  /** CodeLens previews enabled (boolean). */
  CODELENS: 'editor.codelens',
  /** CodeLens previews on `pat` lines (boolean; applies when CODELENS is on). */
  CODELENS_PATTERNS: 'editor.codelens.patterns',
  /** CodeLens previews on `seq` lines (boolean; applies when CODELENS is on). */
  CODELENS_SEQUENCES: 'editor.codelens.sequences',
  /** CodeLens previews on `inst` lines (boolean; applies when CODELENS is on). */
  CODELENS_INSTRUMENTS: 'editor.codelens.instruments',
  /** CodeLens previews on `effect` lines (boolean; applies when CODELENS is on). */
  CODELENS_EFFECTS: 'editor.codelens.effects',
  /** Beat decorations enabled (boolean). */
  BEAT_DECORATIONS: 'editor.beatDecorations',
  /** Editor font size (number, 8–32). */
  FONT_SIZE: 'editor.fontSize',
  /** Editor font family id ('default' | 'consolas' | 'cascadia-mono' | 'courier-new' | 'ui-monospace'). */
  FONT_FAMILY: 'editor.fontFamily',
  /** Editor tab size (2 | 4). */
  TAB_SIZE: 'editor.tabSize',
  /** Editor minimap enabled (boolean). */
  MINIMAP: 'editor.minimap',
  /** Editor line numbers ('on' | 'off'). */
  LINE_NUMBERS: 'editor.lineNumbers',
  /** Editor whitespace rendering ('selection' | 'all' | 'none'). */
  WHITESPACE: 'editor.whitespace',
  /** Editor indent guides enabled (boolean). */
  INDENT_GUIDES: 'editor.indentGuides',
  /** Editor cursor style ('line' | 'block' | 'underline'). */
  CURSOR_STYLE: 'editor.cursorStyle',
  /** Modifier + mouse-wheel font zoom (boolean). */
  MOUSE_WHEEL_ZOOM: 'editor.mouseWheelZoom',
  /** Selected audio backend ('webaudio' | 'offline' | etc.). */
  AUDIO_BACKEND: 'audio.backend',
  /** Audio sample rate (44100 | 48000 | 96000). */
  AUDIO_SAMPLE_RATE: 'audio.sampleRate',
  /** Audio buffer frames for offline render (1024 | 2048 | 4096 | 8192). */
  AUDIO_BUFFER_FRAMES: 'audio.bufferFrames',
  /** Default loop playback (boolean). */
  PLAYBACK_LOOP: 'playback.loop',
  /** Master output volume for the transport knob (0-100). */
  MASTER_VOLUME: 'transport.masterVolume',
  /** Last export format used. */
  LAST_EXPORT_FORMAT: 'export.lastFormat',
  /** Stem of the last loaded .bax filename (persisted across reloads). */
  LOADED_FILENAME: 'editor.loadedFilename',
  /** Absolute path of the last on-disk document (desktop session restore). */
  LAST_DOCUMENT_PATH: 'editor.lastDocumentPath',
  /** Logger level setting ('error' | 'warn' | 'info' | 'debug'). */
  LOG_LEVEL: 'debug.logLevel',
  /** Show debug overlay (boolean). */
  DEBUG_OVERLAY: 'debug.overlay',
  /** Debug overlay position ('top-right' | 'top-left' | 'bottom-right' | 'bottom-left'). */
  DEBUG_OVERLAY_POSITION: 'debug.overlay.position',
  /** Debug overlay opacity 10–100 (integer percent). */
  DEBUG_OVERLAY_OPACITY: 'debug.overlay.opacity',
  /** Debug overlay font size 8–20 (integer px). */
  DEBUG_OVERLAY_FONT_SIZE: 'debug.overlay.fontSize',
  /** Expose window.__beatbax_player (boolean). */
  DEBUG_EXPOSE_PLAYER: 'debug.exposePlayer',
  /** AI Assistant feature flag (boolean). */
  AI_ASSISTANT: 'feature.aiAssistant',
  /** Per-channel waveform analyser feature flag (boolean). */
  FEATURE_PER_CHANNEL_ANALYSER: 'feature.perChannelAnalyser',
  /** DAW style channel mixer feature flag (boolean). */
  FEATURE_CHANNEL_MIXER: 'feature.channelMixer',
  /** Pattern grid feature flag (boolean). */
  FEATURE_PATTERN_GRID: 'feature.patternGrid',
  /** Hot reload feature flag (boolean). */
  FEATURE_HOT_RELOAD: 'feature.hotReload',
  /** Song Visualizer feature flag (boolean). */
  FEATURE_SONG_VISUALIZER: 'feature.songVisualizer',
  /** Instrument Editor panel feature flag (boolean). Experimental, default off. */
  FEATURE_INSTRUMENT_EDITOR: 'feature.instrumentEditor',
  /** Instrument Editor Live edit (write each change to source). Default true when unset. */
  INSTRUMENT_EDITOR_LIVE_EDIT: 'ui.instrumentEditor.liveEdit',
  /** AI Copilot connection settings (JSON: endpoint, model, maxContextChars, contextWindowTokens). API keys are not stored here. */
  CHAT_SETTINGS: 'ai.settings',
  /** AI Copilot interaction mode ('edit' | 'ask'). */
  CHAT_MODE: 'ai.mode',
  /** AI Copilot persisted message history (JSON array). Mirrors the active session. */
  CHAT_HISTORY: 'ai.chatHistory',
  /** AI Copilot submitted prompt history (JSON array). */
  CHAT_PROMPT_HISTORY: 'ai.promptHistory',
  /** AI Copilot session list (JSON array of CopilotSession). */
  CHAT_SESSIONS: 'ai.sessions',
  /** Active Copilot session id. */
  CHAT_ACTIVE_SESSION: 'ai.activeSessionId',
  /** Last active right-pane tab ('channels' | 'help' | 'ai'). */
  ACTIVE_RIGHT_TAB: 'ui.activeRightTab',
  /** Desktop editing mode ('visual' | 'code'). Default visual. Spec 116. */
  EDITING_MODE: 'ui.editingMode',
  /** Visual Mode active page ('song' | 'sequence' | 'pattern' | 'instrument' | 'mix'). Default sequence. Spec 117. */
  VISUAL_PAGE: 'ui.visualPage',
  /** Toolbar visible state (boolean). */
  PANEL_VIS_TOOLBAR: 'panel.toolbar',
  /** Transport bar visible state (boolean). */
  PANEL_VIS_TRANSPORT_BAR: 'panel.transport-bar',
  /** Channel mixer visible state (boolean). */
  PANEL_VIS_CHANNEL_MIXER: 'panel.channel-mixer',
  /** Spec 116: mixer visibility remembered for the inactive editing mode. */
  PANEL_VIS_CHANNEL_MIXER_VISUAL: 'panel.channel-mixer.visual',
  PANEL_VIS_CHANNEL_MIXER_CODE: 'panel.channel-mixer.code',
  /** Pattern grid visible state (boolean). */
  PANEL_VIS_PATTERN_GRID: 'panel.pattern-grid',
  /** Pattern grid auto-follow: scroll new/selected blocks into view (boolean, default on). */
  PANEL_VIS_PATTERN_GRID_AUTO_FOLLOW: 'panel.pattern-grid.auto-follow',
  /** Pattern tracker visible state (boolean). Absent means closed. */
  PANEL_VIS_PATTERN_TRACKER: 'panel.pattern-tracker',
  /** Step editor: what the cells a shorter note releases become ('rests' | 'delete'). */
  TRACKER_LENGTH_SHRINK: 'ui.tracker.lengthShrink',
  /** Step editor knob bar placement ('auto' | 'below' | 'right'). */
  TRACKER_KNOB_LAYOUT: 'ui.tracker.knobLayout',
  /** Step editor step rows ('wrap' = rows of 16 | 'scroll' = one scrolling row). */
  TRACKER_STEP_ROWS: 'ui.tracker.stepRows',
  /** Instrument editor (right-pane) visible state (boolean). */
  PANEL_VIS_INSTRUMENT_EDITOR: 'panel.instrument-editor',
  /** Legacy (right-pane) channel mixer visible state (boolean). */
  PANEL_VIS_CHANNEL_MIXER_LEGACY: 'panel.channel-mixer-legacy',
  /** Song visualizer (right-pane) visible state (boolean). */
  PANEL_VIS_SONG_VISUALIZER: 'panel.song-visualizer',
  /** Song visualizer background effect id. */
  VIZ_BG_EFFECT: 'viz.bgEffect',
  /** Song visualizer custom background image data URL. */
  VIZ_BG_IMAGE: 'viz.bgImage',
  /** Channel mixer collapsed state (boolean). */
  CHANNEL_MIXER_COLLAPSED: 'ui.channelMixerCollapsed',
  /** Channel mixer height in pixels (number). */
  CHANNEL_MIXER_HEIGHT: 'ui.channelMixerHeight',
  /** Channel mixer dock mode ('docked' = full window width under side panel | 'inline' = editor column, side panel full height). Default is inline. */
  CHANNEL_MIXER_DOCK_MODE: 'ui.channelMixerDockMode',
  /** Enabled chip plugin IDs (JSON string[]). */
  ENABLED_PLUGINS: 'plugins.enabled',
  /** Enabled exporter plugin IDs (JSON string[]). */
  ENABLED_EXPORTER_PLUGINS: 'plugins.exporters.enabled',
  /** New Song Wizard auto-open onboarding state. */
  NEW_SONG_WIZARD_ONBOARDED: 'ui.newSongWizard.onboarded',
  // ─── MIDI step entry ──────────────────────────────────────────────────────
  /** MIDI input master enable flag (boolean). */
  MIDI_INPUT_ENABLED: 'midi.inputEnabled',
  /** Selected MIDI input device id (string). */
  MIDI_INPUT_DEVICE: 'midi.inputDevice',
  /** MIDI step-entry step length ('inherit' | '1' | '2' | '4' | '8' | '16'). */
  MIDI_STEP_LENGTH: 'midi.stepLength',
  /** Emit explicit duration suffix on inserted notes (boolean). */
  MIDI_EMIT_DURATIONS: 'midi.emitDurations',
  /** Step entry mode ('insert' | 'overwrite-selection'). */
  MIDI_ENTRY_MODE: 'midi.entryMode',
  /** Auto-advance cursor after each step-entered note (boolean). */
  MIDI_AUTO_ADVANCE: 'midi.autoAdvance',
  /** Play back entered notes during step entry record mode (boolean). */
  MIDI_AUDITION_NOTES: 'midi.auditionNotes',
  /** Determine step length from how long the MIDI key is held (boolean). */
  MIDI_USE_NOTE_DURATION: 'midi.useNoteDuration',
  /** Scale-aware MIDI step-entry behaviour ('off' | 'snap' | 'filter'). */
  MIDI_SCALE_SNAP_MODE: 'midi.scaleSnapMode',
} as const;

export type StorageKeyValue = (typeof StorageKey)[keyof typeof StorageKey];

// ─── Low-level helpers ────────────────────────────────────────────────────────

/** Returns localStorage or null when unavailable (e.g. private browsing). */
function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// ─── BeatBaxStorage ───────────────────────────────────────────────────────────

export class BeatBaxStorage {
  constructor(private prefix = STORAGE_PREFIX) {}

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  /** Read a string value. Returns `defaultValue` when the key is absent or on error. */
  get(key: string, defaultValue?: string): string | undefined {
    try {
      const raw = getStorage()?.getItem(this.fullKey(key));
      if (raw === null || raw === undefined) return defaultValue;
      return raw;
    } catch (err) {
      log.warn(`Storage.get("${key}") failed:`, err);
      return defaultValue;
    }
  }

  /** Read and JSON-parse a value. Returns `defaultValue` on absence or parse error. */
  getJSON<T>(key: string, defaultValue?: T): T | undefined {
    const raw = this.get(key);
    if (raw === undefined) return defaultValue;
    try {
      return JSON.parse(raw) as T;
    } catch (err) {
      log.warn(`Storage.getJSON("${key}") parse error:`, err);
      return defaultValue;
    }
  }

  /** Write a string value. Silently swallows storage errors (e.g. quota exceeded). */
  set(key: string, value: string): void {
    try {
      getStorage()?.setItem(this.fullKey(key), value);
    } catch (err) {
      log.warn(`Storage.set("${key}") failed:`, err);
    }
  }

  /** JSON-stringify and write a value. */
  setJSON<T>(key: string, value: T): void {
    this.set(key, JSON.stringify(value));
  }

  /** Remove a single key. */
  remove(key: string): void {
    try {
      getStorage()?.removeItem(this.fullKey(key));
    } catch (err) {
      log.warn(`Storage.remove("${key}") failed:`, err);
    }
  }

  /** Remove all keys that start with this instance's prefix. */
  clear(): void {
    try {
      const storage = getStorage();
      if (!storage) return;
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(this.prefix)) toRemove.push(k);
      }
      toRemove.forEach(k => storage.removeItem(k));
      log.debug(`Cleared ${toRemove.length} storage key(s) with prefix "${this.prefix}"`);
    } catch (err) {
      log.warn('Storage.clear() failed:', err);
    }
  }

  /** Return all key-value pairs that belong to this instance's prefix. */
  entries(): Record<string, string> {
    const result: Record<string, string> = {};
    try {
      const storage = getStorage();
      if (!storage) return result;
      for (let i = 0; i < storage.length; i++) {
        const fullK = storage.key(i);
        if (fullK?.startsWith(this.prefix)) {
          const shortK = fullK.slice(this.prefix.length);
          result[shortK] = storage.getItem(fullK) ?? '';
        }
      }
    } catch (err) {
      log.warn('Storage.entries() failed:', err);
    }
    return result;
  }

  /** Returns true when the key exists in storage. */
  has(key: string): boolean {
    try {
      return getStorage()?.getItem(this.fullKey(key)) !== null;
    } catch {
      return false;
    }
  }
}

// ─── Singleton + typed settings helpers ──────────────────────────────────────

/** Shared singleton storage instance used across the app. */
export const storage = new BeatBaxStorage();

/**
 * Typed convenience accessors for well-known settings.
 * Each method reads/writes through the shared `storage` singleton.
 */
export const BeatBaxSettings = {
  getTheme(): 'dark' | 'light' {
    const value = storage.get(StorageKey.THEME, 'dark');
    return value === 'dark' || value === 'light' ? value : 'dark';
  },
  setTheme(theme: 'dark' | 'light'): void {
    storage.set(StorageKey.THEME, theme);
  },

  getEditorContent(): string | undefined {
    return storage.get(StorageKey.EDITOR_CONTENT);
  },
  setEditorContent(content: string): void {
    storage.set(StorageKey.EDITOR_CONTENT, content);
  },

  isAutoSaveEnabled(): boolean {
    return storage.getJSON<boolean>(StorageKey.AUTO_SAVE, true) ?? true;
  },
  setAutoSave(enabled: boolean): void {
    storage.setJSON(StorageKey.AUTO_SAVE, enabled);
  },

  getLastExportFormat(): string | undefined {
    return storage.get(StorageKey.LAST_EXPORT_FORMAT);
  },
  setLastExportFormat(format: string): void {
    storage.set(StorageKey.LAST_EXPORT_FORMAT, format);
  },
} as const;
