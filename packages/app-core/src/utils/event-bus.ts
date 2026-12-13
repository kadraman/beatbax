/**
 * Event bus for cross-component communication
 * Type-safe pub/sub event system
 *
 * @deprecated New code should use nanostores atoms from `../stores` for
 * reactive state. The event bus is kept for backward compatibility during the
 * migration and will be removed in a future cleanup phase.
 */

import { createLogger } from '@beatbax/engine/util/logger';
import type { ValidationIssue } from '../types/validation.js';

const log = createLogger('ui:event-bus');

/**
 * `source`: parse, import, or song-resolution failure; the message may quote song text.
 * `runtime`: audio/player failure after the song resolved.
 */
export type PlaybackErrorKind = 'source' | 'runtime';

/** Playhead for pattern audition or song transport while the tracker is open. */
export interface PatternPreviewPlayhead {
  patternName: string;
  /** Sixteenth index that is sounding, or null before the first step and after the last. */
  stepIndex: number | null;
  active: boolean;
  /** `song` follows transport. It does not arm the tracker's Play/Loop buttons. */
  mode: 'once' | 'loop' | 'song';
}

// Event type definitions
export interface BeatBaxEvents {
  // Editor events
  'editor:changed': { content: string; origin?: 'instrument-editor' | 'user' };
  'editor:saved': { filename: string; auto?: boolean };

  // Parse events
  'parse:started': void;
  'parse:success': { ast: any; resolvedAst?: any; song?: any; sourceBpm?: number; valid?: boolean; ephemeral?: boolean };
  'parse:error': { error: Error; message: string };
  /** Ask the active client to re-parse the current editor content (e.g. after Settings that affect import resolve). */
  'parse:request': void;

  // Playback events
  'playback:started': { volumePct?: number };
  'playback:stopped': void;
  'playback:repeated': { volumePct?: number };
  'playback:paused': void;
  'playback:resumed': void;
  'playback:error': { error: Error; kind: PlaybackErrorKind };
  'playback:position': { current: number; total: number; /** Global sixteenth, or null before the first step. */ step: number | null };
  'master-volume:changed': { volumePct: number; source?: 'transport' | 'mixer' | 'settings' };
  // Real-time position tracking
  'playback:position-changed': { channelId: number; position: any };
  /** Per-channel analyser waveform data (emitted at uiUpdateHz when analyser is enabled). */
  'playback:channel-waveform': {
    channelId: number;
    timestamp: number;
    samples: Float32Array<ArrayBuffer>;
    format: 'float32';
    sampleCount: number;
    sampleRateHint: number;
  };

  /** Pattern Grid section focus entered (slice highlight + editor decorations). */
  'section:focus-enter': {
    info: import('../editor/arrangement-slice.js').SectionFocusInfo;
    request: {
      channelId: number;
      startStep: number;
      endStep: number;
      seqName: string | null;
      patName: string;
    };
  };
  /** Pattern Grid section focus cleared (Esc / Exit focus). */
  'section:focus-exit': void;

  // Export events
  'export:started': { format: string };
  'export:success': { format: string; filename: string };
  'export:cancelled': { format: string; filename: string };
  'export:error': { format: string; error: Error };

  // UI events
  'theme:changed': { theme: 'dark' | 'light' };
  'panel:toggled': { panel: string; visible: boolean };
  'instrument-editor:open': { name?: string };
  /** Open the Pattern Tracker on a `pat` definition (CodeLens Edit). */
  'pattern-tracker:open': { name: string };
  /** Toggle the Visual bank drawer (spec 117). */
  'visual-bank-toggle': undefined;
  /** Toolbar (or other) selection. Reveals the inst line and does not open the modal. */
  'instrument-editor:select': { name: string };
  /** T043a: patch the shared instrument session draft (knob bar). Applied via the normal draft/Live/Apply flow. */
  'instrument-editor:patch': { patch: Record<string, unknown> };
  /** Names and labels currently shown in the instrument picker. */
  'instrument-editor:catalog': {
    options: Array<{ name: string; label: string }>;
    selected: string | null;
  };
  /** Mini-keyboard highlight while MIDI (or other external) audition is held. `note: null` clears. */
  'instrument-editor:audition': { note: string | null };
  'layout:changed': { layout: string };
  /** Desktop Visual vs Code editing mode (spec 116). */
  'editing-mode:set': { mode: 'visual' | 'code' };

  // Channel events
  'channel:muted': { channel: number };
  'channel:soloed': { channel: number };
  'channel:unmuted': { channel: number };
  'channel:unsoloed': { channel: number };

  // Song load events
  'song:loaded': { filename: string; content?: string };

  // Feature flag events
  'feature-flag:changed': { flag: string; enabled: boolean };
  // Song visualizer settings events
  'song-visualizer:settings-changed': { key: string; value: string };

  // Validation events
  'validation:warnings': { warnings: ValidationIssue[] };
  'validation:errors': { errors: ValidationIssue[] };

  // Editor navigation (emitted by Problems panel when user clicks a diagnostic row)
  'navigate:to': { line: number; column: number };

  /** Open Copilot in Ask mode with a prefilled prompt about a problem message. */
  'copilot:ask-about-error': {
    message: string;
    source?: string;
    line?: number;
    column?: number;
    autoSubmit?: boolean;
  };

  /** Prefill Copilot chat with the current editor selection (does not auto-submit). */
  'copilot:add-selection': {
    text: string;
    startLine: number;
    endLine: number;
    fileName?: string;
  };

  /**
   * Emitted by command-palette when >MAX_CHANNELS seqs are merged into fewer
   * channels.  Each channel that received a merged seq gets an ordered list of
   * chunks describing that seq's contribution.  Each chunk has:
   *   - `seqName`   — the name of the source sequence (used for editor-line lookup)
   *   - `noteCount` — number of note/named events in this chunk (NOT total events;
   *                   rests and sustains are excluded to match the Player's note-only
   *                   `eventIndex` counter)
   *   - `patNames`  — ordered list of pattern names within the chunk
   *
   * Glyph-margin consumers should:
   *   1. Try to match the active pattern name (`position.currentPattern`) against
   *      `patNames` within each chunk — this is the primary lookup.
   *   2. Fall back to comparing the cumulative `noteCount` boundaries against
   *      `position.eventIndex` (note-only counter) only when no pattern-name
   *      match is found (e.g. unnamed/inline patterns).
   *
   * Do NOT use `eventIndex / totalEvents` directly against full event arrays —
   * `eventIndex` counts note/named events only and will mis-index arrays that
   * include rests or sustains.
   */
  'preview:chunkInfo': {
    chunkInfo: Record<number, Array<{ seqName: string; noteCount: number; patNames: string[] }>>;
  };

  /** Emitted when a CodeLens preview cannot start, with a human-readable reason. */
  'preview:error': { message: string };

  /**
   * Isolated pattern audition (tracker Play/Loop and CodeLens pattern preview).
   * `stepIndex` is the sixteenth that is sounding, or null during the arming
   * lead and after the last step. `active` is false once that audition stops.
   * Full-song transport does not emit this.
   */
  'preview:pattern-step': PatternPreviewPlayhead;

  /**
   * Persistent command / editor feedback for the Output panel (not Problems).
   * Toasts may truncate; this carries the full message.
   */
  'output:message': {
    type: 'info' | 'warning' | 'error' | 'success';
    message: string;
    source?: string;
    /** When true, clients should bring the Output panel to the front. */
    focus?: boolean;
  };
}

type EventCallback<T> = (data: T) => void;
type EventName = keyof BeatBaxEvents;

/**
 * EventBus class - lightweight pub/sub system
 */
export class EventBus {
  private listeners: Map<EventName, Set<EventCallback<any>>> = new Map();

  /**
   * Subscribe to an event
   * @param eventName The event to listen for
   * @param callback The callback to invoke when the event is emitted
   * @returns Unsubscribe function
   */
  on<K extends EventName>(
    eventName: K,
    callback: EventCallback<BeatBaxEvents[K]>
  ): () => void {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    const callbacks = this.listeners.get(eventName)!;
    callbacks.add(callback);

    // Return unsubscribe function
    return () => {
      callbacks.delete(callback);
      if (callbacks.size === 0) {
        this.listeners.delete(eventName);
      }
    };
  }

  /**
   * Subscribe to an event (once)
   * Automatically unsubscribes after first invocation
   * @param eventName The event to listen for
   * @param callback The callback to invoke when the event is emitted
   */
  once<K extends EventName>(
    eventName: K,
    callback: EventCallback<BeatBaxEvents[K]>
  ): void {
    const unsubscribe = this.on(eventName, (data) => {
      unsubscribe();
      callback(data);
    });
  }

  /**
   * Emit an event
   * @param eventName The event to emit
   * @param data The data to pass to listeners
   */
  emit<K extends EventName>(eventName: K, data: BeatBaxEvents[K]): void {
    const callbacks = this.listeners.get(eventName);
    if (!callbacks) return;

    // Call all callbacks with the provided data
    callbacks.forEach((callback) => {
      try {
        callback(data);
      } catch (error) {
        log.error(`Error in event listener for ${eventName}:`, error);
      }
    });
  }

  /**
   * Unsubscribe from an event
   * @param eventName The event to unsubscribe from
   * @param callback The callback to remove (if not provided, removes all)
   */
  off<K extends EventName>(
    eventName: K,
    callback?: EventCallback<BeatBaxEvents[K]>
  ): void {
    if (!callback) {
      // Remove all listeners for this event
      this.listeners.delete(eventName);
      return;
    }

    const callbacks = this.listeners.get(eventName);
    if (callbacks) {
      callbacks.delete(callback);
      if (callbacks.size === 0) {
        this.listeners.delete(eventName);
      }
    }
  }

  /**
   * Clear all event listeners
   */
  clear(): void {
    this.listeners.clear();
  }

  /**
   * Get count of listeners for an event
   * @param eventName The event name
   * @returns Number of listeners
   */
  listenerCount(eventName: EventName): number {
    return this.listeners.get(eventName)?.size ?? 0;
  }

  /**
   * Get all event names with listeners
   * @returns Array of event names
   */
  eventNames(): EventName[] {
    return Array.from(this.listeners.keys());
  }
}

/**
 * Global event bus instance
 */
export const eventBus = new EventBus();
