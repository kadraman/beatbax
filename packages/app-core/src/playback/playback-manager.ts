/**
 * PlaybackManager - Manages audio playback lifecycle and state
 */

import { parse } from '@beatbax/engine/parser';
import { resolveSong, resolveImports } from '@beatbax/engine/song';
import { Player } from '@beatbax/engine/audio/playback';
import { playingPatternStep } from '../editor/pattern-editor-model.js';
import type { EventBus, PlaybackErrorKind } from '../utils/event-bus.js';
import { buildImportResolverOptions } from '../import/import-resolver-options.js';
import { sliceSongForRange, type PlaybackRange, type NormalizedPlaybackRange } from './playback-range.js';
import { channelStates, setChannelMuted, setChannelSoloed } from '../stores/channel.store.js';
import { createLogger } from '@beatbax/engine/util/logger';
import { storage, StorageKey } from '../utils/local-storage.js';
import { settingAudioSampleRate } from '../stores/settings.store.js';
import {
  playbackStatus,
  playbackBpm,
  playbackPosition as playbackPositionAtom,
  playbackDuration,
  playbackTimeLabel,
  playbackError,
} from '../stores/playback.store.js';
import {
  parseStatus,
  parsedBpm,
  parsedChip,
} from '../stores/editor.store.js';

function formatPlaybackTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const log = createLogger('ui:playback');

export interface PlaybackState {
  isPlaying: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  error: Error | null;
  ast: any | null;
}

export interface PlaybackOptions {
  onWarn?: (warning: any) => void;
  /**
   * When true, this play uses a temporary/synthetic source (Play Selection,
   * arrangement slice, etc.). `parse:success` is still emitted for playback
   * internals, but UI should not replace the Pattern Grid / song context with
   * the ephemeral AST. Same-song previews may still drive playheads.
   */
  ephemeral?: boolean;
  /**
   * When true, play audio only for document chrome: skip Pattern Grid /
   * Song Visualizer / transport time updates and do not overwrite parsed
   * chip/BPM stores. Implies ephemeral document-AST isolation. Use for
   * New Song Wizard Preview (#268), not for Play Selection / section focus.
   */
  isolateDocumentUi?: boolean;
  /**
   * Play only part of the full song (Pattern Grid seek/loop, spec 014).
   * Positions are still reported in full-song coordinates. An out-of-range
   * request falls back to whole-song playback.
   */
  range?: PlaybackRange;
  /**
   * When set, looped playback (transport loop, loop range, or song `play repeat`)
   * is re-driven by the manager at every pass boundary: the callback returns the
   * latest playable source, which is re-parsed and re-sliced for the next pass,
   * independent of transport Live (FR-012, spec 118). If re-resolving fails, the
   * last good pass replays so the loop never drops.
   */
  passSourceProvider?: () => string | null;
}

interface ActivePlaybackRange extends NormalizedPlaybackRange {
  fullSteps: number;
  stepSeconds: number;
  noteOffsets: Map<number, number>;
  noteTotals: Map<number, number>;
}

/**
 * Real-time playback position tracking
 */
export interface PlaybackPosition {
  channelId: number;
  eventIndex: number;
  totalEvents: number;
  currentInstrument: string | null;
  currentPattern: string | null;
  sourceSequence: string | null;
  /** Outer-to-inner seq path when nested seqs are playing, e.g. `['mel', 'deep']`. */
  sourceSeqPath?: string[] | null;
  barNumber: number | null;
  progress: number; // 0.0 to 1.0
}

/**
 * Manages audio playback lifecycle and state
 */
export class PlaybackManager {
  private state: PlaybackState = {
    isPlaying: false,
    isPaused: false,
    currentTime: 0,
    duration: 0,
    error: null,
    ast: null,
  };

  private player: Player | null = null;
  // If user adjusts master volume before the Player instance is created,
  // store the desired volume here (linear 0.0–1.0). Applied to the Player
  // as soon as it is constructed so playback honors the transport control.
  private _pendingMasterVolume: number | null = null;
  private _loop = false;
  /** Range of the current play() when it is not whole-song playback. */
  private _range: ActivePlaybackRange | null = null;
  private _bpmOverride: number | null = null;
  private _masterAnalyser: AnalyserNode | null = null;
  /** Periodic timer for elapsed-time playback:position updates. */
  private _positionTimer: ReturnType<typeof setInterval> | null = null;
  private _elapsedStartTimestamp = 0;
  private _elapsedPausedAt = 0;
  private _elapsedPausedTotalMs = 0;
  // Track playback position per channel
  private playbackPosition: Map<number, PlaybackPosition> = new Map();
  private channelEvents: Map<number, any[]> = new Map(); // channelId → full event array
  // Maps channelId → (noteEventIndex → { seq, seqPath, pat })
  // Built post-resolution by counting ONLY note/named events, matching the Player's eventIndex counter.
  private channelMetaIndex: Map<number, Map<number, { seq: string | null; seqPath: string[] | null; pat: string | null }>> = new Map();
  // Parallel note/named-only event arrays so eventIndex (note-only counter) maps correctly for instrument display.
  private channelNoteEvents: Map<number, any[]> = new Map();
  private _lastKnownSeq: Map<number, string> = new Map();
  private _lastKnownSeqPath: Map<number, string[]> = new Map();
  private _lastKnownPat: Map<number, string> = new Map();
  private _perChannelAnalyserEnabled: boolean = false;
  /** Active play() requested audio-only document chrome (#268 wizard Preview). */
  private _isolateDocumentUi = false;
  /** Per-pass source provider for looped playback (FR-012, spec 118). */
  private _passSourceProvider: (() => string | null) | null = null;
  /** Range request of the current play() so per-pass rebuilds re-slice identically. */
  private _rangeRequest: PlaybackRange | null = null;
  /** Last successfully started pass, replayed when a per-pass re-resolve fails. */
  private _lastPlayable: any = null;
  private _lastPassOptions: { lengthSteps?: number } | undefined;
  private _lastPassSource: string | null = null;
  /** Guards against overlapping per-pass rebuilds. */
  private _passGeneration = 0;
  /** Set by stop(), cleared by play(); lets a pass rebuild undo itself when Stop lands mid-schedule. */
  private _stopRequested = false;

  constructor(
    private eventBus: EventBus,
  ) {
    // Restore per-channel analyser preference from localStorage
    try {
      this._perChannelAnalyserEnabled =
        storage.get(StorageKey.FEATURE_PER_CHANNEL_ANALYSER) === 'true';
    } catch { /* ignore */ }

    // Live-sync mute/solo/volume to the Player whenever the store changes during playback.
    channelStates.subscribe((states) => {
      if (!this.player) return;
      const soloedId = Object.values(states).find(s => s.soloed)?.id ?? null;
      this.player.solo = soloedId;
      this.player.muted.clear();
      if (soloedId === null) {
        for (const info of Object.values(states)) {
          if (info.muted) this.player.muted.add(info.id);
        }
      }
      // Push per-channel volume to the Player's channel bus gain nodes.
      for (const info of Object.values(states)) {
        if (info.volume !== undefined) {
          this.player.setChannelVolume(info.id, info.volume);
        }
      }
    });
  }

  /**
   * Parse and start playback
   */
  async play(source: string, options: PlaybackOptions = {}): Promise<void> {
    log.debug('=== PlaybackManager.play() called ===');
    log.debug('Source length:', source.length, 'characters');

    let errorKind: PlaybackErrorKind = 'source';
    try {
      // Stop any existing playback
      if (this.state.isPlaying) {
        log.debug('Stopping existing playback');
        this.stop();
      }

      const isolateDocumentUi = options.isolateDocumentUi === true;
      const isEphemeral = options.ephemeral === true || isolateDocumentUi;
      this._isolateDocumentUi = isolateDocumentUi;
      this._passSourceProvider = options.passSourceProvider ?? null;
      this._rangeRequest = options.range ?? null;
      this._passGeneration += 1;
      this._stopRequested = false;

      // Reset error state
      this.state.error = null;
      playbackError.set(null);

      // Emit parsing event
      log.debug('Emitting parse:started');
      this.eventBus.emit('parse:started', undefined);
      parseStatus.set('parsing');

      // Parse source
      const ast = parse(source);

      // Collect warnings
      const warnings: Array<{ component: string; message: string; file?: string; loc?: any }> = [];

      // Resolve imports (if any)
      let resolvedAST = ast;
      if ((ast as any).imports && (ast as any).imports.length > 0) {
        try {
          resolvedAST = await resolveImports(ast as any, buildImportResolverOptions({
            onWarn: (message: string, loc?: any) => {
              warnings.push({ component: 'import-resolver', message, loc });
            },
          }));
        } catch (importErr: any) {
          throw new Error(`Import failed: ${importErr.message || String(importErr)}`);
        }
      }

      // Extract sequence/pattern names BEFORE resolution (resolution will mutate these)
      const channelSequenceNames = new Map<number, string>();
      const channelPatternMaps = new Map<number, Map<number, string>>(); // channelId -> (eventIndex -> patternName)

      if (resolvedAST && (resolvedAST as any).channels) {
        const ast = resolvedAST as any;

        (ast.channels as any[]).forEach((channel: any) => {
          const channelId = channel.id;
          let seqName: string | null = null;

          // Extract sequence or pattern name
          if (channel.seq && typeof channel.seq === 'string') {
            seqName = channel.seq.split(/[\s,]/)[0].trim();
            if (seqName) {
              channelSequenceNames.set(channelId, seqName);
            }
          } else if (channel.pat && typeof channel.pat === 'string') {
            const patName = channel.pat.split(/[\s,]/)[0].trim().split(':')[0].trim();
            if (patName) {
              channelSequenceNames.set(channelId, patName);
              seqName = patName; // Treat direct pattern as a single-pattern sequence
            }
          }

          // Build event index -> pattern name mapping
          if (ast.pats) {
            const patternMap = new Map<number, string>();
            let currentEventIndex = 0;
            let patternTokens: string[] = [];

            // Check if this is a named sequence or inline sequence
            if (channel.seq && typeof channel.seq === 'string') {
              // Could be inline sequence like "wave_seq wave_seq arp_pat"
              // or named sequence reference
              const firstToken = channel.seq.split(/[\s,]/)[0].trim();

              if (ast.seqs && ast.seqs[firstToken]) {
                // Named sequence - get tokens from sequence definition
                const seqDef = ast.seqs[firstToken];
                if (seqDef.tokens && Array.isArray(seqDef.tokens)) {
                  patternTokens = seqDef.tokens.map((t: any) =>
                    typeof t === 'string' ? t : (t.pattern || t.ref || '')
                  );
                }
              } else {
                // Inline sequence - parse the string directly
                patternTokens = channel.seq.split(/[\s,]+/).map((s: string) => s.trim()).filter(Boolean);
              }
            } else if (channel.pat && typeof channel.pat === 'string') {
              // Direct pattern reference OR inline sequence
              // Check if it contains spaces (inline sequence) or is a single pattern
              if (channel.pat.includes(' ') || channel.pat.includes(',')) {
                // Inline sequence - multiple patterns
                patternTokens = channel.pat.split(/[\s,]+/).map((s: string) => s.trim()).filter(Boolean);
              } else {
                // Single pattern reference
                patternTokens = [channel.pat];
              }
            }

            // Expand sequence references to pattern names
            const expandedPatternTokens: string[] = [];
            patternTokens.forEach((token: string) => {
              const baseName = token.split(':')[0].trim();

              // Check if this is a sequence reference
              if (ast.seqs && ast.seqs[baseName]) {
                const seqDef = ast.seqs[baseName];

                // The seqDef is directly an array of pattern names
                if (Array.isArray(seqDef)) {
                  seqDef.forEach((patRef: any) => {
                    const patName = typeof patRef === 'string' ? patRef : (patRef.pattern || patRef.ref || '');
                    if (patName) {
                      expandedPatternTokens.push(patName);
                    }
                  });
                }
              } else {
                // It's a direct pattern reference
                expandedPatternTokens.push(token);
              }
            });

            // Map each pattern to event indices
            expandedPatternTokens.forEach((patRef: string) => {
              // Extract pattern name (handle transforms like "melody:inst(bass)" or "wave_seq:oct(-1)")
              const patName = patRef.split(':')[0].trim();

              if (patName && ast.pats[patName]) {
                const pattern = ast.pats[patName];

                // Pattern is directly an array of tokens (notes/rests)
                const patternLength = Array.isArray(pattern) ? pattern.length :
                                     (pattern.tokens ? pattern.tokens.length : 0);

                // Map this range of events to this pattern
                for (let i = 0; i < patternLength; i++) {
                  patternMap.set(currentEventIndex + i, patName);
                }

                currentEventIndex += patternLength;
              }
            });

            if (patternMap.size > 0) {
              channelPatternMaps.set(channelId, patternMap);
            }
          }
        });
      }

      // Resolve song
      const resolved = resolveSong(resolvedAST as any, {
        onWarn: (w: any) => {
          warnings.push(w);
          if (options.onWarn) {
            options.onWarn(w);
          }
        }
      });
      errorKind = 'runtime';

      // Note: We don't emit validation:warnings here because validation is
      // handled by the editor's live validation system. Emitting here would
      // overwrite the editor's validation warnings with only resolveSong warnings.

      // Store AST
      this.state.ast = resolved;

      // Capture the source BPM before any override so subscribers can detect
      // real source edits vs transport-bar nudges.
      const sourceBpm: number = (resolved as any).bpm ?? 120;

      // Apply BPM override (set via transport bar nudge buttons) before playback.
      // This mutates the resolved AST copy so the Player and scheduler use the
      // overridden tempo without touching the editor source.
      if (this._bpmOverride !== null) {
        (resolved as any).bpm = this._bpmOverride;
      }

      // Emit parse success — include sourceBpm (pre-override) so the transport
      // bar can distinguish a real source edit from a nudge override.
      parseStatus.set('success');
      // Wizard / audio-only previews must not overwrite the open song's chip/BPM.
      if (!isolateDocumentUi) {
        parsedBpm.set((resolved as any).bpm || 120);
        parsedChip.set((resolved as any).chip || 'gameboy');
        playbackBpm.set((resolved as any).bpm || 120);
      }
      this.eventBus.emit('parse:success', {
        ast: resolved,
        song: resolved,
        sourceBpm,
        valid: true,
        ephemeral: isEphemeral,
      });

      const sliced = options.range ? sliceSongForRange(resolved, options.range) : null;
      if (options.range && !sliced) {
        log.debug('Playback range outside the song; playing the whole song', options.range);
      }
      const playable = sliced ? sliced.song : resolved;
      const songRepeats = !!(resolved as any).play?.repeat;
      this._range = sliced
        ? {
            ...sliced.range,
            fullSteps: sliced.fullSteps,
            stepSeconds: 60 / (((resolved as any).bpm as number) || 120) / 4,
            noteOffsets: sliced.noteOffsets,
            noteTotals: sliced.noteTotals,
          }
        : null;

      // Create player if needed
      if (!this.player) {
        const sampleRate = parseInt(settingAudioSampleRate.get(), 10) || 44100;
        const Ctor = (typeof window !== 'undefined' && (window as any).AudioContext)
          ? (window as any).AudioContext
          : (globalThis as any).AudioContext;
        if (!Ctor) throw new Error('No AudioContext constructor found.');
        const audioCtx = new Ctor({ sampleRate });
        this.player = new Player(audioCtx);
        // If the user adjusted master volume before playback started, apply it now
        if (this._pendingMasterVolume !== null) {
          try { this.player.setMasterVolume(this._pendingMasterVolume); } catch (e) { /* ignore */ }
        }
         log.debug('Player instance created:', this.player);
         log.debug('Player.playAST type:', typeof this.player.playAST);
         log.debug('Player.playAST:', this.player.playAST);
      }

      // Chip plugin warnings (e.g. DMC samples that failed to load) would
      // otherwise only reach the devtools console, which packaged builds hide.
      // Loop restarts re-run the preload, so report each message once per play().
      const reportedPlaybackWarnings = new Set<string>();
      this.player.onWarn = (warning) => {
        if (reportedPlaybackWarnings.has(warning.message)) return;
        reportedPlaybackWarnings.add(warning.message);
        this.eventBus.emit('output:message', {
          type: 'warning',
          message: warning.message,
          source: 'playback',
          focus: true,
        });
        options.onWarn?.(warning);
      };

      // Wire per-channel analyser when enabled (skip document UI for audio-only).
      if (this._perChannelAnalyserEnabled && !isolateDocumentUi) {
        this.player.setPerChannelAnalyser(true);
        this.player.onChannelWaveform = (payload) => {
          this.eventBus.emit('playback:channel-waveform', payload);
        };
      } else {
        this.player.setPerChannelAnalyser(false);
        this.player.onChannelWaveform = undefined;
      }

      // Set up completion callback to handle natural playback end.
      // When loop mode is active, replay the already-resolved AST directly
      // (no re-parse) rather than stopping. The callback captures `resolved`
      // so the same AST object is reused on every iteration.
      // A play-from range that reaches the end continues as whole-song playback
      // when the transport loop or the song's `play repeat` would have looped.
      // The explicit transport loop applies to ephemeral plays too (a preview
      // loops when the user enabled loop); only the implicit range/song-repeat
      // continuation is limited to non-ephemeral plays (Pattern Grid seek), so
      // ephemeral plays (arrangement slice / "All channels", previews) stay
      // one-shot in a `play repeat` song unless transport loop is on.
      // Loop ranges repeat inside the engine and never complete.
      this.player.onComplete = () => {
        if (this._passSourceProvider && (this._loop || this._range?.loop === true || songRepeats)) {
          // FR-012 (spec 118): re-resolve the window/slice on every pass so edits
          // are heard on the next pass at the latest, with or without transport Live.
          void this._replayPassWithFreshSource();
          return;
        }
        if (this._loop || (!isEphemeral && this._range && songRepeats)) {
          // An ephemeral range preview (arrangement slice / "All channels" window)
          // with the transport loop on repeats the preview window itself: keep the
          // range and replay the sliced song, never continue as whole-song playback.
          // (Loop ranges repeat inside the engine and never reach this callback,
          // so a kept range here is always a non-loop window and needs no passOptions.)
          const keepRange = isEphemeral && this._range != null;
          if (!keepRange) this._range = null;
          const replayAst = keepRange && sliced ? sliced.song : resolved;
          // Start the next iteration first so the Player can apply the effective
          // master volume (user override or AST volume) before we emit the UI message.
          this.player!.playAST(replayAst as any).then(() => {
            this._startPositionTimer(this.player!);
            this._emitElapsedPosition(this.player!);
            if (this._range) this._emitRangeStartPositions();
            try {
              const gain = this.player!.getMasterGain();
              const resolvedVol = this._pendingMasterVolume !== null ? this._pendingMasterVolume : (gain ? (gain.gain.value ?? 1) : 1);
              const pct = Math.round((resolvedVol ?? 1) * 100);
              this.eventBus.emit('playback:repeated', pct !== 100 ? { volumePct: pct } : {});
            } catch (e) {
              this.eventBus.emit('playback:repeated', {} as any);
            }
          }).catch((err: unknown) => {
            log.error('Loop restart failed:', err);
            this.stop();
          });
        } else {
          this.stop();
        }
      };

      // Set up repeat callback to notify UI when song loops
      this.player.onRepeat = () => {
        try {
          const gain = this.player!.getMasterGain();
          const resolvedVol = this._pendingMasterVolume !== null ? this._pendingMasterVolume : (gain ? (gain.gain.value ?? 1) : 1);
          const pct = Math.round((resolvedVol ?? 1) * 100);
          this.eventBus.emit('playback:repeated', pct !== 100 ? { volumePct: pct } : {});
        } catch (e) {
          this.eventBus.emit('playback:repeated', {} as any);
        }
      };

      // Set up position tracking
      log.debug('Setting up position tracking callback on player');
      this.setupPositionTracking(this.player, resolved, channelSequenceNames, channelPatternMaps);
      log.debug('Position tracking callback registered:', !!this.player.onPositionChange);

      // Apply channel mute/solo state before playback starts.
      const activeChannelIds = new Set<number>((resolved.channels || []).map((ch: any) => ch.id));

      if (!isEphemeral) {
        // Reconcile: clear solo/mute for channels that don't exist in the new song.
        const states = channelStates.get();
        for (const [idStr, info] of Object.entries(states)) {
          const id = Number(idStr);
          if (!activeChannelIds.has(id)) {
            if (info.soloed) setChannelSoloed(id, false);
            if (info.muted) setChannelMuted(id, false);
          }
        }
      }

      // Apply mute/solo to the Player for channels in this playback source only.
      // Audio-only previews (wizard) ignore document mute/solo so the kit is audible.
      this.player.muted.clear();
      this.player.solo = null;
      if (!isolateDocumentUi) {
        const currentStates = channelStates.get();
        let soloedId: number | null = null;
        for (const [idStr, info] of Object.entries(currentStates)) {
          const id = Number(idStr);
          if (!activeChannelIds.has(id)) continue;
          if (info.soloed) { soloedId = id; break; }
        }
        if (soloedId !== null) {
          this.player.solo = soloedId;
        } else {
          for (const [idStr, info] of Object.entries(currentStates)) {
            const id = Number(idStr);
            if (!activeChannelIds.has(id)) continue;
            if (info.muted) this.player.muted.add(id);
          }
        }
      }

      // Start playback (Player will handle AudioContext resume internally)
      log.debug('Calling player.playAST()...');
      // Ensure any pending master volume (set via transport knob) is applied
      // to the Player before starting so the first scheduled audio uses it.
      if (this._pendingMasterVolume !== null && this.player) {
        try {
          this.player.setMasterVolume(this._pendingMasterVolume);
          // If the Player already created the master GainNode, write the value
          // directly to avoid a race where the first scheduled audio uses the
          // AST volume before the override is applied. This is defensive —
          // Player.setMasterVolume should handle it, but some engine versions
          // may only store overrides and apply them later.
          try {
            const mg = this.player.getMasterGain();
            if (mg && (mg as any).gain && typeof (mg as any).gain.value === 'number') {
              (mg as any).gain.value = this._pendingMasterVolume;
            }
          } catch { /* ignore */ }
        } catch (e) { /* ignore */ }
      }
      // The engine's default pass ends at the last note, which would cut a loop
      // range's trailing rests short.
      const passOptions = sliced?.range.loop
        ? { lengthSteps: sliced.range.endStep - sliced.range.startStep }
        : undefined;
      // With a per-pass source provider, looped playback is driven pass by pass
      // (see onComplete), so hand the engine a one-shot AST.
      const wantsManagedLoop = this._passSourceProvider != null
        && (this._loop || sliced?.range.loop === true || songRepeats);
      const enginePlayable = wantsManagedLoop
        ? { ...(playable as any), play: { ...((playable as any)?.play ?? {}), repeat: false } }
        : playable;
      this._lastPlayable = playable;
      this._lastPassOptions = passOptions;
      this._lastPassSource = source;
      await this.player.playAST(enginePlayable as any, passOptions);
      log.debug('player.playAST() completed');
      if (!isolateDocumentUi) {
        this._startPositionTimer(this.player);
        this._emitElapsedPosition(this.player);
        if (this._range) this._emitRangeStartPositions();
      }

      // Update state
      this.state.isPlaying = true;
      this.state.isPaused = false;

      // Emit playback started
      log.debug('Emitting playback:started');
      try {
        const gain = this.player.getMasterGain();
        const resolvedVol = this._pendingMasterVolume !== null ? this._pendingMasterVolume : (gain ? (gain.gain.value ?? 1) : 1);
        const pct = Math.round((resolvedVol ?? 1) * 100);
        this.eventBus.emit('playback:started', pct !== 100 ? { volumePct: pct } : {});
      } catch (e) {
        this.eventBus.emit('playback:started', {} as any);
      }
      playbackStatus.set('playing');

    } catch (error: any) {
      this._isolateDocumentUi = false;
      this.state.error = error as Error;
      const errorMessage = this.formatParseError(error);
      this.eventBus.emit('parse:error', { error: error as Error, message: errorMessage });
      this.eventBus.emit('playback:error', { error: error as Error, kind: errorKind });
      parseStatus.set('error');
      playbackError.set(errorMessage);
      throw error;
    }
  }

  /**
   * Play the full song starting at a global step (Pattern Grid pending start).
   * Positions are reported in full-song coordinates.
   */
  playFrom(source: string, range: { startStep: number }, options: Omit<PlaybackOptions, 'range'> = {}): Promise<void> {
    return this.play(source, { ...options, range: { startStep: range.startStep, snap: 'pattern' } });
  }

  /**
   * Play `[startStep, endStep)` of the full song; repeats seamlessly when `loop`
   * is true (the default). Independent of the whole-song transport loop.
   */
  playRange(
    source: string,
    range: { startStep: number; endStep: number; loop?: boolean },
    options: Omit<PlaybackOptions, 'range'> = {},
  ): Promise<void> {
    return this.play(source, {
      ...options,
      range: { startStep: range.startStep, endStep: range.endStep, loop: range.loop !== false, snap: 'pattern' },
    });
  }

  /** Active seek/loop range of the current playback, or null for whole-song playback. */
  getActiveRange(): NormalizedPlaybackRange | null {
    if (!this._range) return null;
    const { startStep, endStep, loop } = this._range;
    return { startStep, endStep, loop };
  }

  /**
   * FR-012 (spec 118): start the next pass of a looped playback from the latest
   * source. The provider returns a fresh playable source (document or rebuilt
   * slice); it is re-parsed, re-resolved and re-sliced with the original range.
   * On any failure — or when the provider declines — the last good pass replays,
   * so the loop never stops or glitches. The engine always gets a one-shot AST;
   * the manager drives the passes.
   */
  private async _replayPassWithFreshSource(): Promise<void> {
    const player = this.player;
    const provider = this._passSourceProvider;
    if (!player || !provider) {
      this.stop();
      return;
    }
    const generation = ++this._passGeneration;

    let nextPlayable: any = null;
    let nextResolved: any = null;
    let nextPassOptions: { lengthSteps?: number } | undefined;
    let nextRange: any = null;
    let freshSource: string | null = null;
    try {
      const fresh = provider();
      if (fresh != null && fresh !== this._lastPassSource) {
        freshSource = fresh;
        const ast = parse(fresh);
        let resolvedAST = ast;
        if ((ast as any).imports && (ast as any).imports.length > 0) {
          // Async point: nothing shared is written until the generation check
          // below, so a rebuild suspended here cannot corrupt a newer session.
          resolvedAST = await resolveImports(ast as any, buildImportResolverOptions({ onWarn: () => {} }));
        }
        const resolved = resolveSong(resolvedAST as any, { onWarn: () => {} });
        if (this._bpmOverride !== null) (resolved as any).bpm = this._bpmOverride;
        const sliced = this._rangeRequest ? sliceSongForRange(resolved, this._rangeRequest) : null;
        if (sliced) {
          nextPlayable = sliced.song;
          nextPassOptions = sliced.range.loop
            ? { lengthSteps: sliced.range.endStep - sliced.range.startStep }
            : undefined;
          nextRange = {
            ...sliced.range,
            fullSteps: sliced.fullSteps,
            stepSeconds: 60 / (((resolved as any).bpm as number) || 120) / 4,
            noteOffsets: sliced.noteOffsets,
            noteTotals: sliced.noteTotals,
          };
        } else if (this._rangeRequest) {
          // The range no longer fits the edited song — replay the last good pass.
          nextPlayable = null;
        } else {
          nextPlayable = resolved;
          nextPassOptions = undefined;
        }
        if (nextPlayable != null) {
          nextResolved = resolved;
        }
      }
    } catch (err) {
      log.error('Window loop re-resolve failed; replaying the last good pass:', err);
    }
    if (generation !== this._passGeneration) return; // superseded by a newer pass or Stop

    // Publish the rebuilt pass only if this rebuild is still the current one.
    if (nextPlayable != null) {
      if (nextRange) this._range = nextRange;
      this._lastPlayable = nextPlayable;
      this._lastPassOptions = nextPassOptions;
      this._lastPassSource = freshSource;
      this.state.ast = nextResolved;
    }

    const playable = nextPlayable ?? this._lastPlayable;
    const resolvedForTracking = nextResolved ?? this.state.ast;
    const passOptions = nextPlayable != null ? nextPassOptions : this._lastPassOptions;
    if (playable == null) {
      this.stop();
      return;
    }
    const enginePlayable = { ...(playable as any), play: { ...((playable as any)?.play ?? {}), repeat: false } };
    this.playbackPosition.clear();
    this.channelEvents.clear();
    this.channelMetaIndex.clear();
    this.channelNoteEvents.clear();
    this.setupPositionTracking(player, resolvedForTracking, new Map(), new Map());
    try {
      await player.playAST(enginePlayable, passOptions);
      if (generation !== this._passGeneration) {
        // Stop() landed while this pass was being scheduled — undo it so the
        // loop does not sound one more pass after Stop.
        if (this._stopRequested) {
          try { player.stop(); } catch { /* ignore */ }
        }
        return;
      }
      this._startPositionTimer(player);
      this._emitElapsedPosition(player);
      if (this._range) this._emitRangeStartPositions();
    } catch (err) {
      log.error('Window loop pass restart failed:', err);
      this.stop();
    }
  }

  /**
   * Stop playback
   */
  stop(): void {
    this._stopRequested = true;
    if (!this.player) return;

    try {
      this._stopPositionTimer();
      if (typeof this.player.stop === 'function') {
        this.player.stop();
      }

      this.state.isPlaying = false;
      this.state.isPaused = false;
      this.state.currentTime = 0;
      this._range = null;
      this._isolateDocumentUi = false;
      this._passSourceProvider = null;
      this._rangeRequest = null;
      this._lastPlayable = null;
      this._lastPassOptions = undefined;
      this._lastPassSource = null;
      this._passGeneration += 1;
      this._resetElapsedClock();

      // Clear position tracking
      this.playbackPosition.clear();
      this.channelEvents.clear();
      this.channelMetaIndex.clear();
      this.channelNoteEvents.clear();
      this._lastKnownSeq.clear();
      this._lastKnownSeqPath.clear();
      this._lastKnownPat.clear();

      this.eventBus.emit('playback:stopped', undefined);
      playbackStatus.set('stopped');
      playbackPositionAtom.set(0);
      playbackDuration.set(0);
      playbackTimeLabel.set('0:00');
      playbackError.set(null);
    } catch (error) {
      log.error('Error stopping playback:', error);
    }
  }

  /**
   * Pause playback
   */
  async pause(): Promise<void> {
    if (!this.state.isPlaying || this.state.isPaused) {
      return;
    }

    if (this.player && typeof this.player.pause === 'function') {
      this._markElapsedPaused();
      await this.player.pause();
      this.state.isPaused = true;
      this._emitElapsedPosition(this.player);
      this.eventBus.emit('playback:paused', undefined);
      playbackStatus.set('paused');
    }
  }

  /**
   * Resume playback
   */
  async resume(): Promise<void> {
    if (!this.state.isPlaying || !this.state.isPaused) {
      return;
    }

    if (this.player && typeof this.player.resume === 'function') {
      await this.player.resume();
      this._markElapsedResumed();
      this.state.isPaused = false;
      this._emitElapsedPosition(this.player);
      this.eventBus.emit('playback:resumed', undefined);
      playbackStatus.set('playing');
    }
  }

  /**
   * Get current playback state
   */
  getState(): Readonly<PlaybackState> {
    return { ...this.state };
  }

  /**
   * Check if currently playing
   */
  isPlaying(): boolean {
    return this.state.isPlaying && !this.state.isPaused;
  }

  /**
   * Get the current player instance
   */
  getPlayer(): Player | null {
    return this.player;
  }

  /**
   * Set master output volume. volume is 0.0–1.0 (linear gain).
   * Takes effect immediately if a song is playing.
   */
  setMasterVolume(volume: number): void {
    // Always remember the user's intent so the next play() will honor it.
    this._pendingMasterVolume = Math.max(0, Math.min(1, volume));
    try { storage.set(StorageKey.MASTER_VOLUME, String(Math.round(this._pendingMasterVolume * 100))); } catch { /* ignore */ }
    if (!this.player) return;
    this.player.setMasterVolume(this._pendingMasterVolume);
  }

  /**
   * Return (and lazily create) a master AnalyserNode tapped in parallel from
   * the masterGain node. Returns null before the first playback starts.
   * The analyser is connected as a side-branch (masterGain → analyser, floating);
   * audio routing to the destination is unchanged.
   */
  getMasterAnalyser(): AnalyserNode | null {
    if (!this.player) return null;
    const gain = this.player.getMasterGain();
    if (!gain) return null;
    if (!this._masterAnalyser) {
      const ctx = this.player.getAudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
      gain.connect(analyser); // parallel tap — not wired to destination
      this._masterAnalyser = analyser;
    }
    return this._masterAnalyser;
  }

  /**
   * Enable or disable per-channel analyser nodes.
   * Enabled state is persisted to localStorage via the unified feature key.
   * When enabled, `playback:channel-waveform` events are emitted at ~30 Hz.
   */
  setPerChannelAnalyser(enabled: boolean): void {
    this._perChannelAnalyserEnabled = enabled;
    try { storage.set(StorageKey.FEATURE_PER_CHANNEL_ANALYSER, String(enabled)); } catch { /* ignore */ }
    if (this.player) {
      const emitWaveforms = enabled && !this._isolateDocumentUi;
      this.player.setPerChannelAnalyser(emitWaveforms);
      if (emitWaveforms) {
        this.player.onChannelWaveform = (payload) => {
          this.eventBus.emit('playback:channel-waveform', payload);
        };
      } else {
        this.player.onChannelWaveform = undefined;
      }
    }
  }

  /** Return current per-channel analyser enabled state. */
  isPerChannelAnalyserEnabled(): boolean {
    return this._perChannelAnalyserEnabled;
  }

  /**
   * Pull the latest analyser buffer for a channel without waiting for an event.
   * Returns null when the analyser is disabled or the channel has no data yet.
   */
  getChannelAnalyserData(channelId: number): { samples: Float32Array; sampleRateHint: number } | null {
    return this.player?.getChannelAnalyserData(channelId) ?? null;
  }

  /**
   * Enable or disable loop mode. When enabled, the song restarts from
   * the resolved AST at the end of each playback iteration without re-parsing.
   */
  getLoop(): boolean {
    return this._loop;
  }

  setLoop(enabled: boolean): void {
    this._loop = enabled;
  }

  /**
   * Set a runtime BPM override. When non-null, this value replaces the BPM from
   * the parsed AST on the next call to play(). Pass null to clear the override
   * (BPM will be read from the AST again on the next play()).
   */
  setBpmOverride(bpm: number | null): void {
    this._bpmOverride = bpm;
  }

  /** Return the current BPM override, or null if none is set. */
  getBpmOverride(): number | null {
    return this._bpmOverride;
  }

  /**
   * Get the current AST
   */
  getAST(): any | null {
    return this.state.ast;
  }

  /**
   * Set up real-time position tracking
   */
  private setupPositionTracking(
    player: Player,
    ast: any,
    channelSequenceNames: Map<number, string>,
    channelPatternMaps: Map<number, Map<number, string>>
  ): void {
    // Extract channel events from resolved AST
    // (channelSequenceNames and channelPatternMaps already extracted before resolution)

    if (ast && ast.channels) {
      log.debug(`Setting up position tracking for ${ast.channels.length} channels`);

      ast.channels.forEach((channel: any) => {
        const channelId = channel.id;

        if (channel.events && Array.isArray(channel.events)) {
          log.debug(`Channel ${channelId}: ${channel.events.length} events`);
          this.channelEvents.set(channelId, channel.events);

          // Build channelMetaIndex: maps noteEventIndex (as counted by the Player's scheduleToken)
          // to {seq, pat}. The Player only increments its counter for note/named events, so we
          // must iterate only those to keep the mapping aligned.
          // Also build channelNoteEvents: the note/named-only event list so that eventIndex
          // (a note-only counter) maps correctly when looking up instrument names.
          const metaMap = new Map<number, { seq: string | null; seqPath: string[] | null; pat: string | null }>();
          const noteEvents: any[] = [];
          let noteIdx = 0;
          for (const ev of channel.events) {
            if (ev.type === 'note' || ev.type === 'named') {
              const path = (ev as any).sourceSeqPath;
              metaMap.set(noteIdx++, {
                seq: (ev as any).sourceSequence || null,
                seqPath: Array.isArray(path) && path.length ? path : null,
                pat: (ev as any).sourcePattern || null,
              });
              noteEvents.push(ev);
            }
          }
          this.channelMetaIndex.set(channelId, metaMap);
          this.channelNoteEvents.set(channelId, noteEvents);
          log.debug(`Channel ${channelId}: metaIndex has ${metaMap.size} note/named entries`);
        }
      });

      log.debug(`channelEvents map populated:`, Array.from(this.channelEvents.keys()));
    }

    // Hook into Player's onPositionChange callback. During range playback the
    // Player counts notes inside the slice; shift them back to full-song indices.
    player.onPositionChange = (channelId: number, sliceIndex: number, sliceTotal: number) => {
      const range = this._range;
      const eventIndex = range ? sliceIndex + (range.noteOffsets.get(channelId) ?? 0) : sliceIndex;
      const totalEvents = range ? (range.noteTotals.get(channelId) ?? sliceTotal) : sliceTotal;
      this._emitChannelPosition(channelId, eventIndex, totalEvents);
    };
  }

  /** Initial per-channel positions at the start of a range, before the first note fires. */
  private _emitRangeStartPositions(): void {
    const range = this._range;
    if (!range) return;
    for (const [channelId, total] of range.noteTotals) {
      this._emitChannelPosition(channelId, range.noteOffsets.get(channelId) ?? 0, total);
    }
  }

  private _emitChannelPosition(channelId: number, eventIndex: number, totalEvents: number): void {
    log.debug(`onPositionChange: ch${channelId}, event ${eventIndex}/${totalEvents}`);

    // Look up metadata using the note-only index (matches Player's scheduleToken counter exactly)
    const meta = this.channelMetaIndex.get(channelId)?.get(eventIndex);
    const rawSeq = meta?.seq ?? null;
    const rawPath = meta?.seqPath ?? null;
    const rawPat = meta?.pat ?? null;

    // Update last-known fallbacks so glyphs persist between callbacks
    if (rawSeq) this._lastKnownSeq.set(channelId, rawSeq);
    if (rawPath && rawPath.length) this._lastKnownSeqPath.set(channelId, rawPath);
    else if (rawSeq) this._lastKnownSeqPath.set(channelId, [rawSeq]);
    if (rawPat) this._lastKnownPat.set(channelId, rawPat);
    const sequenceName = rawSeq || this._lastKnownSeq.get(channelId) || null;
    const sequencePath = (rawPath && rawPath.length ? rawPath : null)
      || this._lastKnownSeqPath.get(channelId)
      || (sequenceName ? [sequenceName] : null);
    const patternName  = rawPat || this._lastKnownPat.get(channelId) || null;

    // currentInstrument: read from the note/named-only events list so that eventIndex
    // (the Player's note-only counter) maps to the correct event.
    const noteEvents = this.channelNoteEvents.get(channelId) || [];
    const approxEvent = noteEvents[eventIndex];

    // Create or update position object
    const position: PlaybackPosition = {
      channelId,
      eventIndex,
      totalEvents,
      currentInstrument: approxEvent?.instrument || null,
      currentPattern: patternName, // Use the pattern name we extracted
      sourceSequence: sequenceName, // Innermost named sequence
      sourceSeqPath: sequencePath,
      barNumber: null, // Not needed when showing pattern names
      progress: totalEvents > 0 ? eventIndex / totalEvents : 0,
    };

    this.playbackPosition.set(channelId, position);

    if (this._isolateDocumentUi) return;

    log.debug(`Emitting playback:position-changed for channel ${channelId}`, position);
    this.eventBus.emit('playback:position-changed', { channelId, position });

    // Elapsed-time updates are emitted by the periodic position timer.
  }

  /** Global sixteenth from the audio clock, including a play-from / loop-range origin. */
  private _songStep(player: Player, originStep: number): number | null {
    if (typeof player?.getPlaybackPass !== 'function' || typeof player?.getAudioCurrentTime !== 'function') {
      return null;
    }
    const pass = player.getPlaybackPass();
    if (!pass) return null;
    const local = playingPatternStep(
      player.getAudioCurrentTime(),
      pass.startTime,
      pass.stepSeconds,
      pass.lengthSteps,
    );
    return local == null ? null : originStep + local;
  }

  private _startPositionTimer(player: Player): void {
    this._stopPositionTimer();
    const playerAny: any = player as any;
    this._elapsedStartTimestamp = playerAny._playbackStartTimestamp || Date.now();
    this._elapsedPausedAt = 0;
    this._elapsedPausedTotalMs = 0;
    this._positionTimer = setInterval(() => this._emitElapsedPosition(player), 33);
  }

  private _stopPositionTimer(): void {
    if (!this._positionTimer) return;
    clearInterval(this._positionTimer);
    this._positionTimer = null;
  }

  private _resetElapsedClock(): void {
    this._elapsedStartTimestamp = 0;
    this._elapsedPausedAt = 0;
    this._elapsedPausedTotalMs = 0;
  }

  private _markElapsedPaused(): void {
    if (!this._elapsedStartTimestamp || this._elapsedPausedAt) return;
    this._elapsedPausedAt = Date.now();
  }

  private _markElapsedResumed(): void {
    if (!this._elapsedPausedAt) return;
    this._elapsedPausedTotalMs += Math.max(0, Date.now() - this._elapsedPausedAt);
    this._elapsedPausedAt = 0;
  }

  private _emitElapsedPosition(player: Player): void {
    if (this._isolateDocumentUi) return;
    try {
      const playerAny: any = player as any;
      const startTs = this._elapsedStartTimestamp || playerAny._playbackStartTimestamp || 0;
      const completionMs = playerAny._completionTimeoutMs || 0;
      const isRepeatMode = !!playerAny._isRepeatMode;
      let currentSec = 0;
      let totalSec = 0;

      if (startTs) {
        const now = Date.now();
        const activePauseMs = this._elapsedPausedAt ? Math.max(0, now - this._elapsedPausedAt) : 0;
        const pausedOffset = this._elapsedPausedTotalMs + activePauseMs;
        currentSec = Math.max(0, (now - startTs - pausedOffset) / 1000);
      }

      const range = this._range;
      const step = this._songStep(player, range ? range.startStep : 0);
      if (range) {
        // Report full-song time. A loop range wraps on the engine's repeat period so
        // the playhead returns to the loop start exactly at each real boundary.
        const sliceSec = (range.endStep - range.startStep) * range.stepSeconds;
        const periodSec = isRepeatMode && completionMs ? completionMs / 1000 : sliceSec;
        const local = range.loop && periodSec > 0
          ? ((currentSec % periodSec) + periodSec) % periodSec
          : Math.min(currentSec, sliceSec);
        currentSec = range.startStep * range.stepSeconds + Math.min(local, sliceSec);
        totalSec = range.fullSteps * range.stepSeconds;
        this.eventBus.emit('playback:position', { current: currentSec, total: totalSec, step });
        playbackPositionAtom.set(currentSec);
        playbackDuration.set(totalSec);
        playbackTimeLabel.set(formatPlaybackTime(currentSec));
        return;
      }

      if (completionMs) totalSec = completionMs / 1000;

      // Engine repeat mode keeps a stable start timestamp across iterations.
      // Wrap elapsed time by loop duration so UI progress returns to 0 exactly
      // at each real loop boundary (not at pre-schedule callback time).
      if (totalSec > 0) {
        if (isRepeatMode) {
          currentSec = ((currentSec % totalSec) + totalSec) % totalSec;
        } else {
          currentSec = Math.min(currentSec, totalSec);
        }
      }

      this.eventBus.emit('playback:position', { current: currentSec, total: totalSec, step });
      playbackPositionAtom.set(currentSec);
      playbackDuration.set(totalSec);
      playbackTimeLabel.set(formatPlaybackTime(currentSec));
    } catch {
      // Non-fatal: elapsed-time display should never break playback.
    }
  }

  /**
   * Get current playback position for a channel
   */
  getPlaybackPosition(channelId: number): PlaybackPosition | null {
    return this.playbackPosition.get(channelId) || null;
  }

  /**
   * Get all playback positions
   */
  getAllPlaybackPositions(): Map<number, PlaybackPosition> {
    return new Map(this.playbackPosition);
  }

  /**
   * Format parse errors with location info
   */
  private formatParseError(err: any, filename?: string): string {
    if (!err) return 'Parse error: Unknown error';

    const rawMessage: string = err.message || String(err);
    const prefix = filename ? `in ${filename}` : 'at';

    // Peggy parser error — has location and expected array
    if (err.location && err.location.start) {
      const line = err.location.start.line;
      const col = err.location.start.column;

      // Build a compact "Expected ..." summary from Peggy's expected list
      let expectedSummary = '';
      if (Array.isArray(err.expected) && err.expected.length > 0) {
        // Peggy provides descriptions or literal text; deduplicate and cap at 5
        const labels = [...new Set(
          err.expected.map((e: any) => e.description ?? e.text ?? e.type ?? String(e))
        )].slice(0, 5);
        const more = err.expected.length - labels.length;
        expectedSummary = `Expected ${labels.join(', ')}${more > 0 ? `, …(+${more})` : ''}.`;
      }

      // The raw message from Peggy already says "Expected ... but found ...";
      // if our summary matches it closely enough, just use the raw message.
      const body = expectedSummary && !rawMessage.startsWith('Expected')
        ? `${expectedSummary} ${rawMessage}`
        : rawMessage;

      return `Parse error ${prefix} line ${line}, column ${col}: ${body}`;
    }

    // AudioContext autoplay policy (browser blocks audio without a user gesture)
    if (
      rawMessage.includes('AudioContext') ||
      rawMessage.includes('user gesture') ||
      rawMessage.includes('resume') ||
      rawMessage.includes('autoplay')
    ) {
      return `Audio blocked by browser policy. Click anywhere on the page first, then press Play again. (${rawMessage})`;
    }

    // Generic fallback
    const locationPrefix = filename ? ` in ${filename}` : '';
    return `Parse error${locationPrefix}: ${rawMessage}`;
  }
}
