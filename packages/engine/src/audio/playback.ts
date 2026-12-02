/**
 * WebAudio-based playback for BeatBax (engine package).
 */

type AST = any;
import { playPulse as playPulseImpl, parseEnvelope as pulseParseEnvelope, clearHeldPulseVoices } from '../chips/gameboy/pulse.js';
import {
  contiguousPulsePortChainEnd,
  noteHasPort,
  planPulsePortamentoLink,
  pulseUsesSharedPortamentoVoice,
  type PulsePortamentoLink,
} from '../chips/gameboy/pulsePortamento.js';
import { playWavetable as playWavetableImpl, parseWaveTable } from '../chips/gameboy/wave.js';
import { playNoise as playNoiseImpl } from '../chips/gameboy/noise.js';
import { noteNameToMidi, midiToFreq } from '../chips/gameboy/apu.js';
import TickScheduler from '../scheduler/tickScheduler.js';
import { error } from '../util/diag.js';
import createScheduler from '../scheduler/index.js';
import BufferedRenderer from './bufferedRenderer.js';
import { get as getEffect, clearEffectState } from '../effects/index.js';
import { createLogger } from '../util/logger.js';
import { chipRegistry } from '../chips/index.js';
import type { ChipWarning } from '../chips/types.js';
import { applyInlineRenderEffects, resetPluginPcmEffectWarnings, warnDroppedPluginPcmEffects } from './inlineMacroEffects.js';

const log = createLogger('player');

export { midiToFreq, noteNameToMidi };
export { parseWaveTable };
export const parseEnvelope = pulseParseEnvelope;

/**
 * Derive a playback frequency from an instrument object's `note` field.
 * Returns 0 when the field is absent, unparseable, or the instrument is
 * noise/DMC (which use register values, not frequency).
 *
 * This is used by the named-instrument plugin paths so that melodic instruments
 * (e.g. `inst lead type=pulse1 note=C4`) play at the correct pitch when
 * referenced as a bare instrument-name token rather than a note token.
 */
function instNoteToFreq(inst: any): number {
  if (!inst) return 0;
  // Noise and DMC instruments are not pitch-driven — return 0 so the backend
  // can handle them in its own register-based way.
  const t = inst.type ? String(inst.type).toLowerCase() : '';
  if (t.includes('noise') || t.includes('dmc')) return 0;
  const noteStr: string | undefined = inst.note;
  if (!noteStr) return 0;
  const m = noteStr.match(/^([A-G][#Bb]?)(-?\d+)$/i);
  if (!m) return 0;
  const midi = noteNameToMidi(m[1].toUpperCase(), parseInt(m[2], 10));
  return midi !== null ? midiToFreq(midi) : 0;
}

/** Payload emitted on every analyser tick for one channel. */
export interface ChannelWaveformPayload {
  channelId: number;
  timestamp: number;
  samples: Float32Array<ArrayBuffer>;
  format: 'float32';
  sampleCount: number;
  sampleRateHint: number;
}

/** Configuration for per-channel analyser nodes. */
export interface AnalyserConfig {
  fftSize?: number;
  smoothingTimeConstant?: number;
  uiUpdateHz?: number;
  emittedSampleCount?: number;
}

/**
 * Decimate `src` into `out` (nearest-neighbour), writing exactly `out.length`
 * samples. Both arrays must be pre-allocated by the caller — no heap allocation
 * occurs here.
 */
function decimateInto(src: Float32Array, out: Float32Array): void {
  const targetCount = out.length;
  if (src.length <= targetCount) {
    // Source is already at or below target resolution — copy what fits, zero the rest.
    out.set(src.subarray(0, Math.min(src.length, targetCount)));
    if (src.length < targetCount) out.fill(0, src.length);
    return;
  }
  const ratio = src.length / targetCount;
  for (let i = 0; i < targetCount; i++) {
    out[i] = src[Math.floor(i * ratio)];
  }
}

/**
 * Create an AudioContext suitable for Node.js or browser environments.
 * In Node.js, dynamically imports standardized-audio-context polyfill.
 * In browser, uses native AudioContext.
 */
export interface AudioContextOptions {
  sampleRate?: number;
  offline?: boolean;
  duration?: number;
  backend?: 'auto' | 'browser' | 'node-webaudio';
}

/** Full-song arming lead. The scheduler tick looks 100 ms ahead. */
const DEFAULT_SCHEDULE_LEAD_SECONDS = 0.1;

export interface PlayASTOptions {
  /**
   * Exact length of one pass in steps (sixteenth-note ticks at the song bpm).
   * Overrides the default pass length, which ends at the last scheduled note,
   * so trailing rests are kept. Applies to repeat and completion timing.
   */
  lengthSteps?: number;
  /**
   * Seconds after `AudioContext.currentTime` before the first step.
   * Omitted means {@link DEFAULT_SCHEDULE_LEAD_SECONDS}. Instrument audition
   * passes a few milliseconds so a key is not a tenth of a second late.
   */
  scheduleLeadSeconds?: number;
  /**
   * Connect masterGain straight to destination (no DynamicsCompressor).
   * Used by Chromium Offline parity capture so WA↔PCM correlation is not
   * dominated by the live-preview limiter (spec 112).
   */
  bypassMasterLimiter?: boolean;
}

function scheduleLeadSeconds(options: PlayASTOptions): number {
  const lead = options.scheduleLeadSeconds;
  if (typeof lead === 'number' && Number.isFinite(lead) && lead >= 0) return lead;
  return DEFAULT_SCHEDULE_LEAD_SECONDS;
}

/**
 * Where the current pass sits on the audio clock.
 * Scheduling is unchanged; this only reports times `playAST` already uses.
 */
export interface PlaybackPassClock {
  /** AudioContext time when step 0 of this pass begins. */
  startTime: number;
  /** Seconds per sixteenth step at the song bpm (`60 / bpm / 4`). Ignores per-channel `speed`. */
  stepSeconds: number;
  /**
   * Steps in this pass. `PlayASTOptions.lengthSteps` when set; otherwise the
   * longest channel event list. The audible pass can still end at the last
   * note when `lengthSteps` is omitted.
   */
  lengthSteps: number;
}

export async function createAudioContext(opts: AudioContextOptions = {}): Promise<any> {
  const backend = opts.backend ?? 'auto';

  // Try browser if requested and available
  if (backend !== 'node-webaudio' && typeof window !== 'undefined' && (globalThis as any).AudioContext) {
    const Ctor = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
    if (opts.offline && opts.duration) {
      const OfflineAudioContextCtor = (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext;
      const sampleRate = opts.sampleRate ?? 44100;
      const lengthInSamples = Math.ceil(opts.duration * sampleRate);
      return new OfflineAudioContextCtor(2, lengthInSamples, sampleRate);
    }
    return new Ctor({ sampleRate: opts.sampleRate });
  }

  // Fallback to Node polyfill
  if (backend !== 'browser') {
    try {
      const mod = await import('standardized-audio-context');
      const { AudioContext, OfflineAudioContext } = mod;
      if (opts.offline && opts.duration) {
        const sampleRate = opts.sampleRate ?? 44100;
        const lengthInSamples = Math.ceil(opts.duration * sampleRate);
        return new OfflineAudioContext({ numberOfChannels: 2, length: lengthInSamples, sampleRate });
      }
      return new AudioContext({ sampleRate: opts.sampleRate ?? 44100 });
    } catch (error: any) {
      if (backend === 'node-webaudio') {
        throw new Error(`Failed to load 'standardized-audio-context'. Is it installed? (${error.message})`);
      }
      // If auto, we might just fail later if no context is found
    }
  }

  throw new Error(`No compatible AudioContext found for backend: ${backend}`);
}

function playPulse(ctx: any, freq: number, duty: number, start: number, dur: number, inst: any, scheduler?: any, destination?: AudioNode, link?: PulsePortamentoLink) {
  return playPulseImpl(ctx, freq, duty, start, dur, inst, scheduler, destination, link);
}

function playWavetable(ctx: any, freq: number, table: number[], start: number, dur: number, inst: any, scheduler?: any, destination?: AudioNode) {
  return playWavetableImpl(ctx, freq, table, start, dur, inst, scheduler, destination);
}

function playNoise(ctx: any, start: number, dur: number, inst: any, scheduler?: any, destination?: AudioNode) {
  return playNoiseImpl(ctx, start, dur, inst, scheduler, destination);
}

export class Player {
  private ctx: AudioContext;
  private scheduler: TickScheduler;
  private bpmDefault = 128;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private activeNodes: Array<{ node: any; chId: number; endTime?: number }> = [];
  /** Absolute time a pulse portamento voice stays held, keyed by channel. */
  private _pulsePortHoldUntil = new Map<number, number>();
  public muted = new Set<number>();
  public solo: number | null = null;
  public onSchedule?: (args: { chId: number; inst: any; token: string; time: number; dur: number; eventIndex?: number; totalEvents?: number }) => void;
  public onComplete?: () => void;
  public onRepeat?: () => void;
  public onPositionChange?: (channelId: number, eventIndex: number, totalEvents: number) => void;
  /** Called on each analyser tick (throttled to uiUpdateHz) when per-channel analysers are enabled. */
  public onChannelWaveform?: (payload: ChannelWaveformPayload) => void;
  /** Non-fatal playback problems from chip plugins (e.g. a DMC sample that failed to load). */
  public onWarn?: (warning: ChipWarning) => void;
  private currentEventIndex: Map<number, number> = new Map(); // channelId → event index
  private totalEvents: Map<number, number> = new Map(); // channelId → total count
  private _repeatTimer: any = null;
  private _preScheduleTimer: any = null; // Timer for seamless loop pre-scheduling
  private _loopEndTime: number = 0; // Absolute AudioContext time when current loop iteration ends
  private _passLengthSteps: number = 0; // Fixed pass length from PlayASTOptions.lengthSteps (0 = last note)
  private _playbackPass: PlaybackPassClock | null = null;
  /** Next loop pass, armed by pre-schedule before its startTime is reached. */
  private _pendingPlaybackPass: PlaybackPassClock | null = null;
  // ─── Per-channel analyser state ─────────────────────────────────────────────
  private _enableAnalyser: boolean = false;
  private _analyserFftSize: number = 512;
  private _analyserSmoothing: number = 0.6;
  private _uiUpdateHz: number = 30;
  private _emittedSampleCount: number = 128;
  private _channelAnalysers: Map<number, AnalyserNode> = new Map();
  private _channelBuses: Map<number, GainNode> = new Map();
  private _analyserBuffers: Map<number, Float32Array<ArrayBuffer>> = new Map();
  private _decimatedBuffers: Map<number, Float32Array<ArrayBuffer>> = new Map(); // preallocated output per channel
  private _analyserTimer: any = null;
  private _completionTimer: any = null;
  private _completionTimeoutMs: number = 0; // Total timeout duration
  private _playbackStartTimestamp: number = 0; // When playback started
  private _pauseTimestamp: number = 0; // When pause() was called
  private _isRepeatMode: boolean = false; // Whether song is in repeat mode
  private _currentAST: any = null; // Current AST for repeat playback
  private _isPaused: boolean = false; // Whether playback is currently paused
  private _isPlaying: boolean = false; // True only after scheduler.start() and before stop()
  private _debugLog: boolean = false; // Whether to log playback events (controlled by localStorage)
  // Track a user-applied master volume override (linear 0.0-1.0). When non-null,
  // this value takes precedence over any `ast.volume` value so user adjustments
  // persist across play() / loop restarts.
  private _userMasterVolumeOverride: number | null = null;
  // ─── Plugin chip state ─────────────────────────────────────────────────────
  private _pluginBackends: any[] = [];
  private _pluginProcessor: any = null;
  // Per-channel last note frequency used to seed portamento on notes that use
  // port without the previous note also using port.
  private _lastNoteFreqByChannel: Map<number, number> = new Map();

  /** Check localStorage for debug flag (browser only) */
  private static isDebugEnabled(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem('beatbax-debug') === 'true' ||
           localStorage.getItem('beatbax-debug-playback') === 'true';
  }

  constructor(ctx?: any, opts: {
    buffered?: boolean;
    segmentDuration?: number;
    bufferedLookahead?: number;
    maxPreRenderSegments?: number;
    enablePerChannelAnalyser?: boolean;
    analyserFftSize?: number;
    analyserSmoothing?: number;
    uiUpdateHz?: number;
    emittedSampleCount?: number;
  } = {}) {
    if (!ctx) {
      const Ctor = (typeof window !== 'undefined' && (window as any).AudioContext) ? (window as any).AudioContext : (globalThis as any).AudioContext;
      if (!Ctor) {
        throw new Error('No AudioContext constructor found. Please provide an AudioContext to the Player constructor or ensure one is available globally.');
      }
      this.ctx = new Ctor();
    } else {
      this.ctx = ctx;
    }
    this.scheduler = createScheduler(this.ctx) as TickScheduler;
    this._debugLog = Player.isDebugEnabled(); // Initialize debug flag from localStorage
    if (opts.enablePerChannelAnalyser) {
      this._enableAnalyser = true;
      if (opts.analyserFftSize) this._analyserFftSize = opts.analyserFftSize;
      if (opts.analyserSmoothing !== undefined) this._analyserSmoothing = opts.analyserSmoothing;
      if (opts.uiUpdateHz) this._uiUpdateHz = opts.uiUpdateHz;
      if (opts.emittedSampleCount) this._emittedSampleCount = opts.emittedSampleCount;
    }
    if (opts.buffered) {
      (this as any)._buffered = new BufferedRenderer(this.ctx, this.scheduler as any, { segmentDuration: opts.segmentDuration, lookahead: opts.bufferedLookahead, maxPreRenderSegments: opts.maxPreRenderSegments });
    }
  }

  /**
   * Drop only the masterGain → speakers routing edge(s), preserving parallel UI taps
   * (e.g. masterGain → AnalyserNode for oscilloscope / meters).
   */
  private _disconnectMasterGainFromOutputSinks(): void {
    if (!this.masterGain) return;
    const destination = this.ctx.destination;
    try { this.masterGain.disconnect(destination); } catch (_) {}
    if (this.masterLimiter) {
      try { this.masterGain.disconnect(this.masterLimiter); } catch (_) {}
    }
  }

  /** Drop only the limiter → destination edge before re-wiring the output chain. */
  private _disconnectLimiterFromDestination(): void {
    if (!this.masterLimiter) return;
    try { this.masterLimiter.disconnect(this.ctx.destination); } catch (_) {}
  }

  private _bypassMasterLimiter = false;

  private _ensureMasterOutputChain(): GainNode {
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
    }
    const destination = this.ctx.destination;
    if (
      this._bypassMasterLimiter ||
      typeof (this.ctx as any).createDynamicsCompressor !== 'function'
    ) {
      this._disconnectMasterGainFromOutputSinks();
      this._disconnectLimiterFromDestination();
      this.masterGain.connect(destination);
      return this.masterGain;
    }
    if (!this.masterLimiter) {
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      // 0 dB: Chromium's compressor adds makeup from a negative threshold.
      // At 0 dB, knee 6, ratio 12, tutorial_groove stays within 0.2 dB (FR-013).
      this.masterLimiter.threshold.setValueAtTime(0, this.ctx.currentTime);
      this.masterLimiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.masterLimiter.ratio.setValueAtTime(12, this.ctx.currentTime);
      this.masterLimiter.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.masterLimiter.release.setValueAtTime(0.1, this.ctx.currentTime);
    }
    this._disconnectMasterGainFromOutputSinks();
    this._disconnectLimiterFromDestination();
    this.masterGain.connect(this.masterLimiter);
    this.masterLimiter.connect(destination);
    return this.masterGain;
  }

  async playAST(ast: AST, options: PlayASTOptions = {}) {
    log.debug('=== Player.playAST() called ===');
    log.debug('AST:', ast);
    log.debug('Channels:', ast?.channels?.length);

    this._isPaused = false; // Reset paused state

    // OfflineAudioContext stays "suspended" until startRendering(); calling
    // resume() can hang. Only resume live AudioContexts.
    try {
      const isOffline = typeof (this.ctx as any)?.startRendering === 'function';
      if (!isOffline && this.ctx && typeof (this.ctx as any).resume === 'function') {
        try {
          const st = (this.ctx as any).state;
          if (st === 'suspended') await (this.ctx as any).resume();
        } catch (e) {}
      }
    } catch (e) {}

    resetPluginPcmEffectWarnings();

    // ensure a clean slate for each playback run
    // Note: stop() clears _currentAST, so we restore it immediately after
    try { this.stop(); } catch (e) {}
    this._currentAST = ast;
    const lengthSteps = options.lengthSteps;
    this._passLengthSteps = typeof lengthSteps === 'number' && Number.isFinite(lengthSteps) && lengthSteps > 0
      ? lengthSteps
      : 0;

    log.debug('Player cleaned, starting setup...');

    // Create or update master gain node.
    // Default AST volume is 1.0 (matches hUGETracker behavior - no attenuation).
    const astVolume = ast.volume !== undefined ? ast.volume : 1.0;
    // If the user has explicitly adjusted master volume via setMasterVolume(), prefer
    // that value so user settings persist across loop restarts. Otherwise use AST volume.
    const effectiveMasterVolume = this._userMasterVolumeOverride !== null
      ? this._userMasterVolumeOverride
      : astVolume;

    this._bypassMasterLimiter = options.bypassMasterLimiter === true;
    this._ensureMasterOutputChain();
    this.masterGain!.gain.setValueAtTime(effectiveMasterVolume, this.ctx.currentTime);

    const chip = chipRegistry.resolve(ast.chip || 'gameboy');
    const isGameboy = chip === 'gameboy';
    const activePlugin = !isGameboy ? chipRegistry.get(chip) : null;
    if (!isGameboy && !activePlugin) {
      throw new Error(`Unsupported chip: ${ast.chip ?? chip}. No plugin registered for this chip.`);
    }
    activePlugin?.configureForSong?.({ chip: ast.chip, chipRegion: ast.chipRegion });

    // Store chip info in context for effects to access (e.g., for chip-specific frame rates)
    (this.ctx as any)._chipType = chip;

    // Tear down any previous plugin processor before setting up a new one
    if (this._pluginProcessor) {
      try { this._pluginProcessor.disconnect(); } catch (_e) {}
      this._pluginProcessor = null;
    }
    for (const b of this._pluginBackends) { try { b.reset(); } catch (_e) {} }
    this._pluginBackends = [];

    // Set up plugin channel backends and a ScriptProcessorNode for non-gameboy chips
    if (activePlugin) {
      this._pluginBackends = Array.from({ length: activePlugin.channels }, (_, i) =>
        activePlugin.createChannel(i, this.ctx)
      );
      if (typeof (this.ctx as any).createScriptProcessor === 'function') {
        const plugBufSize = 4096;
        const proc = (this.ctx as any).createScriptProcessor(plugBufSize, 0, 1);
        const backends = this._pluginBackends;
        const plugTempBuf = new Float32Array(plugBufSize);
        // Envelope/macro timing must be driven at the chip frame rate (~60 Hz for NES/GB),
        // NOT once per ScriptProcessorNode callback.  A 4096-sample buffer at 44100 Hz
        // fires every ~93 ms — far too slow for envelope steps that are supposed to tick
        // every ~16.7 ms.  Mirror the accumulator approach used in pcmRenderer.ts:
        // count rendered samples and call applyEnvelope() once per samplesPerFrame samples.
        let plugFrameCounter = 0;       // counts completed 60 Hz frames (passed to applyEnvelope)
        let samplesSinceFrame = 0;      // accumulates rendered samples between frame ticks
        // samplesPerFrame is computed lazily on first callback so it uses the actual
        // AudioContext sample rate (which may differ from 44100 in some environments).
        let samplesPerFrame = 0;
        proc.onaudioprocess = (_e: any) => {
          const sampleRate: number = _e.outputBuffer.sampleRate;
          if (samplesPerFrame === 0) {
            // ~60 Hz for NES/GB; if the chip exposes its own frame rate, prefer that
            samplesPerFrame = Math.floor(sampleRate / 60);
          }
          const outBuf = _e.outputBuffer.getChannelData(0);
          outBuf.fill(0);
          // Advance the envelope clock by the number of samples in this callback.
          samplesSinceFrame += plugBufSize;
          while (samplesSinceFrame >= samplesPerFrame) {
            for (const b of backends) b.applyEnvelope(plugFrameCounter);
            plugFrameCounter++;
            samplesSinceFrame -= samplesPerFrame;
          }
          for (const b of backends) {
            plugTempBuf.fill(0);
            b.render(plugTempBuf, sampleRate);
            for (let i = 0; i < plugBufSize; i++) outBuf[i] += plugTempBuf[i];
          }
        };
        proc.connect(this.masterGain!);
        this._pluginProcessor = proc;
      }
    }

    // Pre-load plugin samples (e.g. remote DMC files) so createPlaybackNodes()
    // finds them in cache on the first call, avoiding silent notes.
    if (activePlugin?.preloadForPCM && ast.insts) {
      await activePlugin.preloadForPCM(ast.insts as Record<string, any>, {
        onWarn: this.onWarn ? (warning) => this.onWarn?.(warning) : undefined,
      });
    }

    // Song playback arms 100 ms ahead of the scheduler tick. Audition passes a
    // few milliseconds so the note is not late by that full arming lead.
    // Computed after preload so the timestamp is current.
    const loopStart = this.ctx.currentTime + scheduleLeadSeconds(options);
    const globalDurationSec = this._scheduleAllChannels(ast, loopStart);
    this._loopEndTime = loopStart + globalDurationSec;
    this._rememberPlaybackPass(ast, loopStart);

    // Start the scheduler to begin firing scheduled events
    this.scheduler.start();
    this._isPlaying = true;

    // Start analyser sampling loop when enabled.
    // Channel buses (and their AnalyserNode taps) are created lazily when the
    // first notes play (~100ms from now), so we must NOT gate on
    // _channelAnalysers.size here — start the loop and let it pick up channels
    // as they appear.
    if (this._enableAnalyser) {
      this._startAnalyserSampling();
    }

    // Set up repeat or one-shot completion
    try {
      if (ast.play?.repeat) {
        this._isRepeatMode = true;
        this._playbackStartTimestamp = Date.now();
        this._pauseTimestamp = 0;
        this._completionTimeoutMs = Math.round(globalDurationSec * 1000);
        this._scheduleNextRepeat(ast, globalDurationSec);
      } else {
        this._isRepeatMode = false;
        // No repeat - schedule automatic stop when playback completes
        const completionMs = Math.max(10, Math.round(globalDurationSec * 1000) + 100);
        if (this._completionTimer) clearTimeout(this._completionTimer);
        this._completionTimeoutMs = completionMs;
        this._playbackStartTimestamp = Date.now();
        this._pauseTimestamp = 0;
        this._completionTimer = setTimeout(() => {
          try {
            if (this._isPaused) {
              log.debug('Completion timer fired but playback is paused - ignoring');
              return;
            }
            this.stop();
            if (this.onComplete) {
              this.onComplete();
            }
          } catch (e) {
            log.error('Exception in completion timer:', e);
          }
        }, completionMs);
      }
    } catch (e) {
      log.error('Exception setting up repeat:', e);
    }
  }

  /**
   * Schedule all channel audio tokens starting at the given absolute AudioContext time.
   * Returns the total song duration in seconds.
   * Called once per loop iteration — safe to call without stopping the scheduler.
   */
  private _scheduleAllChannels(ast: AST, startTime: number): number {
    // Clone the instrument table fresh for each pass to avoid in-place mutations
    const rootInsts = ast.insts || {};
    const instsRootClone = (typeof (globalThis as any).structuredClone === 'function')
      ? (globalThis as any).structuredClone(rootInsts)
      : JSON.parse(JSON.stringify(rootInsts));

    // Re-initialize position tracking for this pass
    this.currentEventIndex.clear();
    this.totalEvents.clear();

    // First pass: count total playable events per channel for position tracking
    for (const ch of ast.channels || []) {
      const tokens: any[] = Array.isArray((ch as any).events) ? (ch as any).events : (Array.isArray(ch.pat) ? ch.pat : ['.']);
      let eventCount = 0;
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token && typeof token === 'object' && token.type) {
          if (token.type === 'note' || token.type === 'named') eventCount++;
        } else if (token !== '_' && token !== '-' && token !== '.' &&
                   !(typeof token === 'string' && token.match(/^inst\(/))) {
          eventCount++;
        }
      }
      this.totalEvents.set(ch.id, eventCount);
      this.currentEventIndex.set(ch.id, 0);
    }

    let globalDurationSec = 0;
    this._pulsePortHoldUntil.clear();

    for (const ch of ast.channels || []) {
      const instsMap = instsRootClone;
      let currentInst = instsMap[ch.inst || ''];
      const tokens: any[] = Array.isArray((ch as any).events) ? (ch as any).events : (Array.isArray(ch.pat) ? ch.pat : ['.']);
      let tempInst: any = null;
      let tempRemaining = 0;
      let bpm: number;
      if (typeof (ch as any).speed === 'number' && ast && typeof ast.bpm === 'number') bpm = ast.bpm * (ch as any).speed;
      else bpm = (ast && typeof ast.bpm === 'number') ? ast.bpm : this.bpmDefault;
      const secondsPerBeat = 60 / bpm;
      const tickSeconds = secondsPerBeat / 4;

      let lastEndTimeForThisChannel = 0;

      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const t = startTime + i * tickSeconds;

        log.debug(`Token ${i}/${tokens.length} for ch${ch.id}:`, token);

        if (token && typeof token === 'object' && token.type) {
          if (token.type === 'rest' || token.type === 'sustain') {
            // ignore explicit rest/sustain objects here
          } else {
            let sustainCount = 0;
            for (let j = i + 1; j < tokens.length; j++) {
              const next = tokens[j];
              if (next && typeof next === 'object' && next.type === 'sustain') sustainCount++;
              else if (next === '_' || next === '-') sustainCount++;
              else break;
            }
            const dur = tickSeconds * (1 + sustainCount);

            if (token.type === 'named') {
              const instProps = token.instProps || instsMap[token.instrument] || null;
              // For noise instruments, always use instrument name for lookup
              // For pulse/wave with defaultNote, use the specified note
              const isNoise = instProps && instProps.type && String(instProps.type).toLowerCase().includes('noise');
              const tokenToPlay = (isNoise || !token.defaultNote)
                ? (token.token || token.instrument)
                : token.defaultNote;
              log.debug(`About to scheduleToken (named) for ch${ch.id}, token:`, tokenToPlay);
              this.scheduleToken(ch.id, instProps, instsMap, tokenToPlay, t, dur, tickSeconds, this._planPulsePortLink(ch.id, instProps, tokenToPlay, t, dur, tokens, i, startTime, tickSeconds));
            } else if (token.type === 'note') {
              const instProps = token.instProps || (tempRemaining > 0 && tempInst ? tempInst : currentInst);
              // Pass the full token object so scheduleToken can honour inline pan/effects
              log.debug(`About to scheduleToken (note) for ch${ch.id}, token:`, token);
              this.scheduleToken(ch.id, instProps, instsMap, token, t, dur, tickSeconds, this._planPulsePortLink(ch.id, instProps, token, t, dur, tokens, i, startTime, tickSeconds));
              if (tempRemaining > 0) {
                tempRemaining -= 1;
                if (tempRemaining <= 0) { tempInst = null; tempRemaining = 0; }
              }
            }
            lastEndTimeForThisChannel = Math.max(lastEndTimeForThisChannel, t + dur);
          }
          continue;
        }

        if (token === '_' || token === '-') continue;

        const mInstInline = typeof token === 'string' && token.match(/^inst\(([^,()\s]+)(?:,(\d+))?\)$/i);
        if (mInstInline) {
          const name = mInstInline[1];
          const count = mInstInline[2] ? parseInt(mInstInline[2], 10) : null;
          const resolved = instsMap[name];
          if (count && resolved) {
            tempInst = resolved;
            tempRemaining = count;
          } else if (resolved) {
            currentInst = resolved;
          }
          continue;
        }

        const useInst = tempRemaining > 0 && tempInst ? tempInst : currentInst;

        let sustainCount = 0;
        for (let j = i + 1; j < tokens.length; j++) {
          const next = tokens[j];
          if (next && typeof next === 'object' && next.type === 'sustain') sustainCount++;
          else if (next === '_' || next === '-') sustainCount++;
          else break;
        }
        const dur = tickSeconds * (1 + sustainCount);

        this.scheduleToken(ch.id, useInst, instsMap, token, t, dur, tickSeconds, this._planPulsePortLink(ch.id, useInst, token, t, dur, tokens, i, startTime, tickSeconds));
        lastEndTimeForThisChannel = Math.max(lastEndTimeForThisChannel, t + dur);

        if (tempRemaining > 0 && token !== '.') {
          tempRemaining -= 1;
          if (tempRemaining <= 0) { tempInst = null; tempRemaining = 0; }
        }
      }

      // Channel duration relative to the explicit startTime parameter
      const channelDuration = lastEndTimeForThisChannel > 0
        ? (lastEndTimeForThisChannel - startTime)
        : (tokens.length * tickSeconds);
      globalDurationSec = Math.max(globalDurationSec, channelDuration);
    }

    if (this._passLengthSteps > 0) {
      const bpm = (ast && typeof ast.bpm === 'number') ? ast.bpm : this.bpmDefault;
      return this._passLengthSteps * (60 / bpm / 4);
    }
    return globalDurationSec;
  }

  /**
   * Arm the pre-schedule timer for seamless looping.
   * Fires ~250ms before the current loop ends, then queues the next iteration's
   * audio directly into the running TickScheduler — no stop/restart needed.
   */
  private _scheduleNextRepeat(ast: AST, durationSec: number): void {
    if (this._preScheduleTimer) { clearTimeout(this._preScheduleTimer); this._preScheduleTimer = null; }
    // Fire 250ms before loop end so the next iteration is pre-queued in time
    const preMs = Math.max(10, Math.round((durationSec - 0.25) * 1000));
    this._preScheduleTimer = setTimeout(() => this._fireRepeat(ast), preMs);
  }

  /**
   * Called ~250ms before the loop boundary.
   * Schedules the next iteration starting at the exact audio-clock loop-end time,
   * then re-arms itself for the iteration after that.
   */
  private _fireRepeat(ast: AST): void {
    this._preScheduleTimer = null;
    try {
      if (!this._isRepeatMode || this._isPaused) return;

      // Notify UI that the song is wrapping around
      if (this.onRepeat) { try { this.onRepeat(); } catch (e) {} }

      // Ensure masterGain uses the effective master volume (prefer user override)
      try {
        const astVolume = ast && ast.volume !== undefined ? ast.volume : 1.0;
        const effectiveMasterVolume = this._userMasterVolumeOverride !== null ? this._userMasterVolumeOverride : astVolume;
        if (this.masterGain) {
          try { this.masterGain.gain.setValueAtTime(effectiveMasterVolume, this.ctx.currentTime); } catch (_) { this.masterGain.gain.value = effectiveMasterVolume; }
        }
      } catch (e) {
        // Non-fatal: continue even if setting master gain fails
      }

      // nextStart is the exact audio-clock time the next iteration begins.
      // Guard against clock drift: if we're already past loopEndTime, start 50ms from now.
      const nextStart = Math.max(this._loopEndTime, this.ctx.currentTime + 0.05);
      const nextDuration = this._scheduleAllChannels(ast, nextStart);
      this._loopEndTime = nextStart + nextDuration;
      this._rememberPlaybackPass(ast, nextStart);

      // Prune audio nodes from fully-elapsed iterations to prevent unbounded growth
      const pruneBeforeTime = this.ctx.currentTime - 0.5;
      this.activeNodes = this.activeNodes.filter(e => !(e as any).endTime || (e as any).endTime > pruneBeforeTime);

      // Arm the next pre-schedule timer
      this._scheduleNextRepeat(ast, nextDuration);
    } catch (e) {
      log.error('Exception in _fireRepeat:', e);
    }
  }

  private _planPulsePortLink(
    chId: number,
    inst: any,
    token: any,
    time: number,
    dur: number,
    tokens: readonly any[],
    index: number,
    originTime: number,
    tickSeconds: number,
  ): PulsePortamentoLink | undefined {
    const eligible = !!(inst && inst.type && String(inst.type).toLowerCase().includes('pulse') && pulseUsesSharedPortamentoVoice(inst));
    const chainEnd = eligible
      ? contiguousPulsePortChainEnd({ tokens, index, originTime, tickSeconds, noteTime: time, noteDur: dur })
      : time + dur;
    const planned = planPulsePortamentoLink({
      eligible,
      hasPort: noteHasPort(token),
      holdUntil: this._pulsePortHoldUntil.get(chId) ?? null,
      time,
      dur,
      chainEnd,
      channelId: chId,
    });
    if (planned.nextHoldUntil === null) this._pulsePortHoldUntil.delete(chId);
    else this._pulsePortHoldUntil.set(chId, planned.nextHoldUntil);
    return planned.link;
  }

  private scheduleToken(chId: number, inst: any, instsMap: Record<string, any>, token: any, time: number, dur: number, tickSeconds?: number, portLink?: PulsePortamentoLink) {
    if (token === '.') return;

    // Track event position (increment happens here during scheduling)
    const currentIdx = this.currentEventIndex.get(chId) || 0;
    const totalEvts = this.totalEvents.get(chId) || 0;
    this.currentEventIndex.set(chId, currentIdx + 1);

    log.debug(`scheduleToken: ch${chId}, token=${typeof token === 'object' ? token.type || token.token : token}, idx=${currentIdx}/${totalEvts}`);
    // NOTE: onPositionChange callback will be called inside scheduler.schedule() when note PLAYS

    if (instsMap && typeof token === 'string' && instsMap[token]) {
      const alt = instsMap[token];
      // Plugin chip path — named instrument token triggers noteOn on the channel backend
      if (this._pluginBackends.length > 0) {
        const backendIdx = chId - 1;
        const backend = this._pluginBackends[backendIdx];
        if (backend) {
          const capturedAlt = alt;
          const capturedChId = chId;
          const capturedDur = dur;
          // Derive pitch from the instrument's note= field so melodic plugin instruments
          // play at the correct frequency, not silently at 0 Hz.
          const capturedFreqFromInst = instNoteToFreq(alt);
          try { if (typeof (this as any).onSchedule === 'function') { (this as any).onSchedule({ chId, inst: alt, token, time, dur, eventIndex: currentIdx, totalEvents: totalEvts }); } } catch (e) {}
          if (typeof backend.createPlaybackNodes === 'function') {
            // ── Web Audio path for named-inst percussion ──────────────────────
            this.scheduler.schedule(time, () => {
              if (this.onPositionChange) {
                try { this.onPositionChange(capturedChId, currentIdx, totalEvts); } catch (e) {}
              }
              if (this.solo !== null && this.solo !== capturedChId) return;
              if (this.muted.has(capturedChId)) return;
              const nodes = backend.createPlaybackNodes(this.ctx, capturedFreqFromInst, time, capturedDur, capturedAlt, this.scheduler, this._getChannelDest(capturedChId));
              if (nodes && nodes.length > 0) {
                const endTime = time + capturedDur + 0.1;
                for (const n of nodes) this.activeNodes.push({ node: n, chId: capturedChId, endTime });
              }
            });
          } else {
            // ── PCM fallback path ─────────────────────────────────────────────
            this.scheduler.schedule(time, () => {
              if (this.onPositionChange) {
                try { this.onPositionChange(capturedChId, currentIdx, totalEvts); } catch (e) {}
              }
              if (this.solo !== null && this.solo !== capturedChId) return;
              if (this.muted.has(capturedChId)) return;
              // Use the instrument's note= frequency; fall back to A4 (440 Hz) only when
              // no note field is defined and the instrument is not noise/DMC.
              backend.noteOn(capturedFreqFromInst || 440, capturedAlt);
            });
            this.scheduler.schedule(time + capturedDur, () => { backend.noteOff(); });
          }
        }
        return;
      }
      if (alt.type && String(alt.type).toLowerCase().includes('noise')) {
        try { if (typeof (this as any).onSchedule === 'function') { (this as any).onSchedule({ chId, inst: alt, token, time, dur, eventIndex: currentIdx, totalEvents: totalEvts }); } } catch (e) {}
        this.scheduler.schedule(time, () => {
          // Emit position callback when note PLAYS
          if (this.onPositionChange) {
            try {
              log.debug(`Calling onPositionChange for ch${chId}, ${currentIdx}/${totalEvts}`);
              this.onPositionChange(chId, currentIdx, totalEvts);
            } catch (e) {
              log.error('Error in onPositionChange callback:', e);
            }
          }
          // Check mute/solo state at PLAYBACK time (dynamic check)
          if (this.solo !== null && this.solo !== chId) {
            log.debug(`Skipping ch${chId} (soloed: ch${this.solo})`);
            return;
          }
          if (this.muted.has(chId)) {
            log.debug(`Skipping ch${chId} (muted)`);
            return;
          }
          if (this._debugLog) log.debug(`Playing ch${chId} noise (named inst) at ${time.toFixed(2)}s`);
          const nodes = playNoise(this.ctx, time, dur, alt, this.scheduler, this._getChannelDest(chId));
          const endTime0 = time + dur + 0.1;
          for (const n of nodes) this.activeNodes.push({ node: n, chId, endTime: endTime0 });
        });
        return;
      }
      inst = alt;
    }
    if (!inst) return;
    try { if (typeof (this as any).onSchedule === 'function') { (this as any).onSchedule({ chId, inst, token, time, dur, eventIndex: currentIdx, totalEvents: totalEvts }); } } catch (e) {}

    // token may be a string like "C4" or an object with { type: 'note', token: 'C4', pan, effects }
    let tokenStr: string = typeof token === 'string' ? token : (token && token.token ? token.token : '');
    // compute pan if present: inline token pan takes precedence; inst pan as fallback
    // Game Boy: gb:pan / pan · Game Gear: gg:pan / gg_pan / pan
    const panVal = (token && token.pan !== undefined)
      ? token.pan
      : (inst
          ? (inst['gb:pan'] ?? inst['gg:pan'] ?? inst.gg_pan ?? inst.pan)
          : undefined);

    const m = (typeof tokenStr === 'string' && tokenStr.match(/^([A-G][#B]?)(-?\d+)$/i)) || null;
    if (m) {
      const note = m[1].toUpperCase();
      const octave = parseInt(m[2], 10);
      const midi = noteNameToMidi(note, octave);
      if (midi === null) return;
      const freq = midiToFreq(midi);
      // Plugin chip path — delegate note events to ChipChannelBackend.
      // If the backend provides createPlaybackNodes(), use the Web Audio path so
      // effects (arp, vib, portamento, retrigger, echo, etc.) work via AudioParam
      // automation — identical to the built-in Game Boy channels.
      // Otherwise fall back to PCM rendering via the ScriptProcessorNode loop.
      if (this._pluginBackends.length > 0) {
        const backendIdx = chId - 1;
        const backend = this._pluginBackends[backendIdx];
        if (backend) {
          const capturedInst = inst;
          const capturedFreq = freq;
          const capturedChId = chId;
          const capturedDur = dur;
          const capturedToken = token;
          const capturedPanVal = panVal;
          const capturedTickSec = tickSeconds;
          if (typeof backend.createPlaybackNodes === 'function') {
            // ── Web Audio path ────────────────────────────────────────────────
            this.scheduler.schedule(time, () => {
              if (this.onPositionChange) {
                try { this.onPositionChange(capturedChId, currentIdx, totalEvts); } catch (e) {}
              }
              if (this.solo !== null && this.solo !== capturedChId) return;
              if (this.muted.has(capturedChId)) return;
              // Bake inline macros and volSlide into the instrument for chip PCM renderers.
              const { effectiveInst, remainingEffects } = applyInlineRenderEffects(
                capturedInst,
                capturedToken?.effects,
              );
              const nodes = backend.createPlaybackNodes(this.ctx, capturedFreq, time, capturedDur, effectiveInst, this.scheduler, this._getChannelDest(capturedChId));
              if (nodes && nodes.length > 0) {
                const prevFreq = this._lastNoteFreqByChannel.get(capturedChId);
                if (nodes[0] && Number.isFinite(prevFreq) && (prevFreq as number) > 0) {
                  (nodes[0] as any)._prevFreq = prevFreq;
                }
                this.tryApplyEffects(this.ctx, nodes, remainingEffects, time, capturedDur, capturedChId, capturedTickSec, capturedInst);
                this._lastNoteFreqByChannel.set(capturedChId, capturedFreq);
                this.tryApplyPan(this.ctx, nodes, capturedPanVal, this._getChannelDest(capturedChId));
                this.tryScheduleEcho(nodes);
                this.tryScheduleRetriggers(nodes, capturedFreq, capturedInst, capturedChId, capturedToken, capturedTickSec, capturedPanVal);
                const endTime = time + capturedDur + 0.1;
                for (const n of nodes) this.activeNodes.push({ node: n, chId: capturedChId, endTime });
              }
            });
          } else {
            // ── PCM fallback path ─────────────────────────────────────────────
            this.scheduler.schedule(time, () => {
              if (this.onPositionChange) {
                try { this.onPositionChange(capturedChId, currentIdx, totalEvts); } catch (e) {}
              }
              if (this.solo !== null && this.solo !== capturedChId) return;
              if (this.muted.has(capturedChId)) return;
              const { effectiveInst, remainingEffects } = applyInlineRenderEffects(
                capturedInst,
                capturedToken?.effects,
              );
              warnDroppedPluginPcmEffects(remainingEffects);
              backend.noteOn(capturedFreq, effectiveInst);
            });
            this.scheduler.schedule(time + capturedDur, () => { backend.noteOff(); });
          }
        }
        return;
      }
      if (inst.type && inst.type.toLowerCase().includes('pulse')) {
        const duty = inst.duty ? parseFloat(inst.duty) / 100 : 0.5;
        const buffered = (this as any)._buffered as any;
        if (buffered) {
          // For buffered rendering, attach pan info into queued item for later panning processing
          buffered.enqueuePulse(time, freq, duty, dur, inst, chId, panVal);
        } else {
          const capturedInst = inst;
          this.scheduler.schedule(time, () => {
            // Emit position callback when note PLAYS
            if (this.onPositionChange) {
              try {
                log.debug(`Calling onPositionChange for ch${chId}, ${currentIdx}/${totalEvts}`);
                this.onPositionChange(chId, currentIdx, totalEvts);
              } catch (e) {
                log.error('Error in onPositionChange callback:', e);
              }
            }
            // Check mute/solo state at PLAYBACK time (dynamic check)
            if (this.solo !== null && this.solo !== chId) {
              log.debug(`Skipping ch${chId} pulse (solo=${this.solo})`);
              return;
            }
            if (this.muted.has(chId)) {
              log.debug(`Skipping ch${chId} pulse (muted)`);
              return;
            }
            if (this._debugLog) log.debug(`Playing ch${chId} pulse at ${time.toFixed(2)}s`);
            const nodes = playPulse(this.ctx, freq, duty, time, dur, capturedInst, this.scheduler, this._getChannelDest(chId), portLink);
            const prevFreq = this._lastNoteFreqByChannel.get(chId);
            if (nodes[0] && Number.isFinite(prevFreq) && (prevFreq as number) > 0) {
              (nodes[0] as any)._prevFreq = prevFreq;
            }
            // apply inline token.effects first (e.g. C4<pan:-1>) then fallback to inline pan/inst pan
            this.tryApplyEffects(this.ctx, nodes, token && token.effects ? token.effects : [], time, dur, chId, tickSeconds, capturedInst);
            this._lastNoteFreqByChannel.set(chId, freq);
            // Apply panning first, before echo/retrigger, so panner is inserted before echo routing
            this.tryApplyPan(this.ctx, nodes, panVal, this._getChannelDest(chId));
            this.tryScheduleEcho(nodes);
            this.tryScheduleRetriggers(nodes, freq, capturedInst, chId, token, tickSeconds, panVal);
            const voiceDur = portLink ? Math.max(dur, portLink.voiceStopAt - time) : dur;
            const endTime1 = time + voiceDur + 0.1;
            for (const n of nodes) this.activeNodes.push({ node: n, chId, endTime: endTime1 });
          });
        }
      } else if (inst.type && inst.type.toLowerCase().includes('wave')) {
        const wav = parseWaveTable(inst.wave);
        const buffered = (this as any)._buffered as any;
        if (buffered) {
          buffered.enqueueWavetable(time, freq, wav, dur, inst, chId, panVal, token && token.effects ? token.effects : []);
        } else {
          const capturedInst = inst;
          this.scheduler.schedule(time, () => {
            // Emit position callback when note PLAYS
            if (this.onPositionChange) {
              try {
                log.debug(`Calling onPositionChange for ch${chId}, ${currentIdx}/${totalEvts}`);
                this.onPositionChange(chId, currentIdx, totalEvts);
              } catch (e) {
                log.error('Error in onPositionChange callback:', e);
              }
            }
            // Check mute/solo state at PLAYBACK time (dynamic check)
            if (this.solo !== null && this.solo !== chId) {
              log.debug(`Skipping ch${chId} wave (soloed: ch${this.solo})`);
              return;
            }
            if (this.muted.has(chId)) {
              log.debug(`Skipping ch${chId} wave (muted)`);
              return;
            }
            if (this._debugLog) log.debug(`Playing ch${chId} wave at ${time.toFixed(2)}s`);
            const nodes = playWavetable(this.ctx, freq, wav, time, dur, capturedInst, this.scheduler, this._getChannelDest(chId));
            const prevFreq = this._lastNoteFreqByChannel.get(chId);
            if (nodes[0] && Number.isFinite(prevFreq) && (prevFreq as number) > 0) {
              (nodes[0] as any)._prevFreq = prevFreq;
            }
            this.tryApplyEffects(this.ctx, nodes, token && token.effects ? token.effects : [], time, dur, chId, tickSeconds, capturedInst);
            this._lastNoteFreqByChannel.set(chId, freq);
            // Apply panning first, before echo/retrigger, so panner is inserted before echo routing
            this.tryApplyPan(this.ctx, nodes, panVal, this._getChannelDest(chId));
            this.tryScheduleEcho(nodes);
            this.tryScheduleRetriggers(nodes, freq, capturedInst, chId, token, tickSeconds, panVal);
            const endTime2 = time + dur + 0.1;
            for (const n of nodes) this.activeNodes.push({ node: n, chId, endTime: endTime2 });
          });
        }
      } else if (inst.type && inst.type.toLowerCase().includes('noise')) {
        const buffered = (this as any)._buffered as any;
        if (buffered) {
          buffered.enqueueNoise(time, dur, inst, chId, panVal);
        } else {
          this.scheduler.schedule(time, () => {
            // Emit position callback when note PLAYS
            if (this.onPositionChange) {
              try {
                log.debug(`Calling onPositionChange for ch${chId}, ${currentIdx}/${totalEvts}`);
                this.onPositionChange(chId, currentIdx, totalEvts);
              } catch (e) {
                log.error('Error in onPositionChange callback:', e);
              }
            }
            // Check mute/solo state at PLAYBACK time (dynamic check)
            if (this.solo !== null && this.solo !== chId) {
              log.debug(`Skipping ch${chId} noise (soloed: ch${this.solo})`);
              return;
            }
            if (this.muted.has(chId)) {
              log.debug(`Skipping ch${chId} noise (muted)`);
              return;
            }
            if (this._debugLog) log.debug(`Playing ch${chId} noise at ${time.toFixed(2)}s`);
            const nodes = playNoise(this.ctx, time, dur, inst, this.scheduler, this._getChannelDest(chId));
            this.tryApplyEffects(this.ctx, nodes, token && token.effects ? token.effects : [], time, dur, chId, tickSeconds);
            // Apply panning first, before echo/retrigger, so panner is inserted before echo routing
            this.tryApplyPan(this.ctx, nodes, panVal, this._getChannelDest(chId));
            this.tryScheduleEcho(nodes);
            this.tryScheduleRetriggers(nodes, 0, inst, chId, token, tickSeconds, panVal);
            const endTime3 = time + dur + 0.1;
            for (const n of nodes) this.activeNodes.push({ node: n, chId, endTime: endTime3 });
          });
        }
      }
    } else {
      if (inst.type && inst.type.toLowerCase().includes('noise')) {
        this.scheduler.schedule(time, () => {
          // Emit position callback when note PLAYS
          if (this.onPositionChange) {
            try {
              log.debug(`Calling onPositionChange for ch${chId}, ${currentIdx}/${totalEvts}`);
              this.onPositionChange(chId, currentIdx, totalEvts);
            } catch (e) {
              log.error('Error in onPositionChange callback:', e);
            }
          }
          if (this.solo !== null && this.solo !== chId) return;
          if (this.muted.has(chId)) return;
          const nodes = playNoise(this.ctx, time, dur, inst, this.scheduler, this._getChannelDest(chId));
          this.tryApplyPan(this.ctx, nodes, panVal, this._getChannelDest(chId));
          const endTime4 = time + dur + 0.1;
          for (const n of nodes) this.activeNodes.push({ node: n, chId, endTime: endTime4 });
        });
      }
    }
  }

  // Apply registered effects for a scheduled note. `effectsArr` may be an array of
  // objects { type, params } produced by the parser (or legacy arrays). This will
  // resolve handlers from the active chip plugin first, then fallback to the
  // global effects registry.
  private resolveEffectHandler(ctx: any, effectName: string): any {
    const normalizedName = String(effectName || '').toLowerCase();
    if (!normalizedName) return undefined;

    const chipType = (ctx as any)?._chipType;
    if (chipType && chipType !== 'gameboy') {
      const plugin = chipRegistry.get(String(chipType));
      const pluginEffects = plugin?.effects;
      if (pluginEffects) {
        for (const [name, handler] of Object.entries(pluginEffects)) {
          if (name.toLowerCase() === normalizedName) return handler;
        }
      }
    }

    return getEffect(normalizedName);
  }

  private tryApplyEffects(ctx: any, nodes: any[], effectsArr: any[], start: number, dur: number, chId?: number, tickSeconds?: number, inst?: any) {
    if (!Array.isArray(effectsArr) || effectsArr.length === 0) return;
    for (const fx of effectsArr) {
      try {
        const name = fx && fx.type ? fx.type : fx;
        // Prefer resolver-provided durationSec when available; inject into params[3].
        // Also inject delaySec (onset delay) into params[4] for vib/trem.
        let params = fx && fx.params ? fx.params : (Array.isArray(fx) ? fx : []);
        if (fx && (typeof fx.durationSec === 'number' || typeof fx.delaySec === 'number')) {
          const pcopy = Array.isArray(params) ? params.slice() : [];
          if (typeof fx.durationSec === 'number') pcopy[3] = fx.durationSec;
          if (typeof fx.delaySec === 'number') pcopy[4] = fx.delaySec;
          params = pcopy;
        } else if ((name === 'vib' || name === 'trem') && typeof fx.delaySec !== 'number' &&
                   Array.isArray(params) && typeof params[4] === 'number' && params[4] > 0 &&
                   typeof tickSeconds === 'number' && tickSeconds > 0) {
          // Resolver didn't pre-convert delayRows → delaySec. Convert raw rows to seconds.
          // Formula matches resolver: delaySec = (delayRows / stepsPerRow) / beatsPerSecond
          //   stepsPerRow = ticksPerStep/4 = 16/4 = 4,  beatsPerSecond = bpm/60
          //   → delaySec = delayRows * tickSeconds  (since tickSeconds = secondsPerBeat/4 = 1/(4*bps))
          const pcopy = Array.isArray(params) ? params.slice() : [];
          pcopy[4] = params[4] * tickSeconds;
          params = pcopy;
        }
        const handler = this.resolveEffectHandler(ctx, name);
        if (handler) {
          try { handler(ctx, nodes, params, start, dur, chId, tickSeconds, inst); } catch (e) {}
        }
      } catch (e) {}
    }
  }


  // Try to apply per-note panning. `nodes` is the array returned by play* functions
  // which typically is [oscillatorNode, gainNode]. We attempt to insert a StereoPannerNode
  // between the gain and the destination when available. `panSpec` may be:
  //  - an object { enum: 'L'|'R'|'C' } or { value: number }
  //  - a raw number or string

  // Schedule retriggered notes if retrigger effect was applied.
  // The retrigger effect handler stores metadata on the nodes array that we read here.
  private tryScheduleRetriggers(nodes: any[], freq: number, inst: any, chId: number, token: any, tickSeconds?: number, panVal?: any) {
    const retrigMeta = (nodes as any).__retrigger;
    if (!retrigMeta) return;

    const { interval, volumeDelta, tickDuration, start, dur } = retrigMeta;
    const intervalSec = interval * tickDuration;

    // Schedule retriggered notes at each interval
    let retrigTime = start + intervalSec;
    let volMultiplier = 1.0;

    while (retrigTime < start + dur) {
      // Apply volume delta for fadeout/fadein effect
      // volumeDelta is in Game Boy envelope units (-15 to +15, typically -2 to -5 for fadeout)
      // Normalized to 0-1 range by dividing by 15, so -2 = -0.133 per retrigger
      // Example: -2 delta over 8 retrigs = 8 × -0.133 = -1.064 total (full fadeout)
      // Spec 033: newLevel = baseLevel × (1 + cumulative_delta/15), then clamp 0–15.
      // Do not cap the multiplier at 1 or positive deltas never raise a sub-max env.
      if (volumeDelta !== 0) {
        volMultiplier = Math.max(0, volMultiplier + (volumeDelta / 15));
      }

      // Create modified instrument with adjusted envelope/volume
      const retrigInst = { ...inst };
      if (retrigInst.env) {
        const envParts = String(retrigInst.env).split(',');
        if (envParts.length > 0) {
          const envLevel = Math.max(0, Math.min(15, Math.round(parseFloat(envParts[0]) * volMultiplier)));
          retrigInst.env = `${envLevel},${envParts.slice(1).join(',')}`;
        }
      }

      // Calculate remaining duration for this retrig
      const retrigDur = Math.min(intervalSec, start + dur - retrigTime);
      const capturedTime = retrigTime;
      const capturedInst = retrigInst;
      const capturedToken = token;

      // Schedule the retriggered note
      if (inst.type && inst.type.toLowerCase().includes('pulse')) {
        const duty = inst.duty ? parseFloat(inst.duty) / 100 : 0.5;
        this.scheduler.schedule(capturedTime, () => {
          if (this.solo !== null && this.solo !== chId) return;
          if (this.muted.has(chId)) return;
          const retrigNodes = playPulse(this.ctx, freq, duty, capturedTime, retrigDur, capturedInst, this.scheduler, this._getChannelDest(chId));
          // Don't apply retrigger effect recursively, but apply other effects
          const effectsWithoutRetrig = (capturedToken && capturedToken.effects ? capturedToken.effects : []).filter((fx: any) => {
            const fxType = fx && fx.type ? fx.type : fx;
            return fxType !== 'retrig';
          });
          this.tryApplyEffects(this.ctx, retrigNodes, effectsWithoutRetrig, capturedTime, retrigDur, chId, tickSeconds, capturedInst);
          this.tryApplyPan(this.ctx, retrigNodes, panVal, this._getChannelDest(chId));
          const retrigEnd1 = capturedTime + retrigDur + 0.1;
          for (const n of retrigNodes) this.activeNodes.push({ node: n, chId, endTime: retrigEnd1 });
        });
      } else if (inst.type && inst.type.toLowerCase().includes('wave')) {
        const wav = parseWaveTable(capturedInst.wave);
        this.scheduler.schedule(capturedTime, () => {
          if (this.solo !== null && this.solo !== chId) return;
          if (this.muted.has(chId)) return;
          const retrigNodes = playWavetable(this.ctx, freq, wav, capturedTime, retrigDur, capturedInst, this.scheduler, this._getChannelDest(chId));
          const effectsWithoutRetrig = (capturedToken && capturedToken.effects ? capturedToken.effects : []).filter((fx: any) => {
            const fxType = fx && fx.type ? fx.type : fx;
            return fxType !== 'retrig';
          });
          this.tryApplyEffects(this.ctx, retrigNodes, effectsWithoutRetrig, capturedTime, retrigDur, chId, tickSeconds, capturedInst);
          this.tryApplyPan(this.ctx, retrigNodes, panVal, this._getChannelDest(chId));
          const retrigEnd2 = capturedTime + retrigDur + 0.1;
          for (const n of retrigNodes) this.activeNodes.push({ node: n, chId, endTime: retrigEnd2 });
        });
      } else if (inst.type && inst.type.toLowerCase().includes('noise')) {
        this.scheduler.schedule(capturedTime, () => {
          if (this.solo !== null && this.solo !== chId) return;
          if (this.muted.has(chId)) return;
          const retrigNodes = playNoise(this.ctx, capturedTime, retrigDur, capturedInst, this.scheduler, this._getChannelDest(chId));
          const effectsWithoutRetrig = (capturedToken && capturedToken.effects ? capturedToken.effects : []).filter((fx: any) => {
            const fxType = fx && fx.type ? fx.type : fx;
            return fxType !== 'retrig';
          });
          this.tryApplyEffects(this.ctx, retrigNodes, effectsWithoutRetrig, capturedTime, retrigDur, chId, tickSeconds, capturedInst);
          this.tryApplyPan(this.ctx, retrigNodes, panVal, this._getChannelDest(chId));
          const retrigEnd3 = capturedTime + retrigDur + 0.1;
          for (const n of retrigNodes) this.activeNodes.push({ node: n, chId, endTime: retrigEnd3 });
        });
      }

      retrigTime += intervalSec;
    }
  }

  // Schedule echo/delay effect if echo metadata was stored on the nodes array.
  // The echo effect handler stores metadata that we use here to create the delay routing.
  private tryScheduleEcho(nodes: any[]) {
    const echoMeta = (nodes as any).__echo;
    if (!echoMeta) return;

    const { delayTime, feedback, mix, start, dur } = echoMeta;

    try {
      // Find the gain node (typically nodes[1])
      const gainNode = (nodes as any).__tail || (nodes.length > 1 ? nodes[1] : nodes[0]);
      if (!gainNode || !gainNode.connect) return;

      // Create delay effect nodes
      const delayNode = (this.ctx as any).createDelay(Math.max(5.0, delayTime * 4));
      const feedbackGain = (this.ctx as any).createGain();
      const wetGain = (this.ctx as any).createGain();
      const dryGain = (this.ctx as any).createGain();

      // Set parameters
      // mix controls wet/dry balance: mix=0 (all dry), mix=1 (all wet)
      const wetLevel = mix;
      const dryLevel = 1 - mix;

      // A feedback loop whose delay is still the default 0 makes OfflineAudioContext
      // render silence for the whole graph. Set the delay before connecting.
      try { delayNode.delayTime.value = Math.max(0.001, delayTime); } catch (_) { /* ignore */ }
      try {
        delayNode.delayTime.setValueAtTime(delayTime, start);
        feedbackGain.gain.setValueAtTime(feedback, start);
        wetGain.gain.setValueAtTime(wetLevel, start);
        dryGain.gain.setValueAtTime(dryLevel, start);
      } catch (_) {
        delayNode.delayTime.value = delayTime;
        feedbackGain.gain.value = feedback;
        wetGain.gain.value = wetLevel;
        dryGain.gain.value = dryLevel;
      }

      // Stay on the channel bus the voice was using. Jumping to masterGain
      // skips that bus, so a per-channel tap hears silence.
      const destination = (gainNode as any).__beatbaxDest || this.masterGain || (this.ctx as any).destination;

      // Disconnect gainNode from its current destination to avoid double-routing
      try {
        gainNode.disconnect();
      } catch (_) {
        // Already disconnected or no connections
      }

      // Create proper echo routing with separate dry/wet paths:
      // Dry path: gainNode -> dryGain -> destination
      // Wet path: gainNode -> delayNode -> wetGain -> destination
      // Feedback loop: delayNode -> feedbackGain -> delayNode (internal)

      // Connect dry path
      gainNode.connect(dryGain);
      dryGain.connect(destination);

      // Connect to delay input
      gainNode.connect(delayNode);

      // Connect feedback loop: delay -> feedbackGain -> back to delay input
      delayNode.connect(feedbackGain);
      feedbackGain.connect(delayNode);

      // Connect wet signal: delay -> wetGain -> destination
      delayNode.connect(wetGain);
      wetGain.connect(destination);

      // Track all echo nodes for proper cleanup
      this.activeNodes.push({ node: delayNode, chId: -1 });
      this.activeNodes.push({ node: feedbackGain, chId: -1 });
      this.activeNodes.push({ node: wetGain, chId: -1 });
      this.activeNodes.push({ node: dryGain, chId: -1 });

      // Schedule cleanup after the echo tail has died out
      // Use logarithmic decay formula to calculate tail duration:
      // Time for signal to decay to 1/1000 of original level (-60dB)
      // For feedback close to 1.0, this prevents infinite/excessive durations
      let tailDuration: number;
      if (feedback < 0.001) {
        // Very low feedback - tail dies out quickly (just one repeat)
        tailDuration = delayTime * 2;
      } else if (feedback >= 0.999) {
        // Very high feedback - cap to prevent excessive duration
        tailDuration = Math.min(10.0, delayTime * 20);
      } else {
        // Calculate decay time using logarithmic formula
        // Math.log(1000) ≈ 6.9, which represents -60dB decay
        const decayTime = (delayTime * Math.log(1000)) / Math.log(1 / feedback);
        // Cap to reasonable maximum (10 seconds) to prevent excessive memory usage
        tailDuration = Math.min(10.0, decayTime);
      }
      const cleanupTime = start + dur + tailDuration;

      // Schedule proper cleanup: ramp gain to zero, then disconnect all nodes.
      // Offline capture runs every callback immediately via flushAll, while
      // currentTime is still 0. Automate on the note's cleanup time, and do
      // not disconnect a graph that has not reached that time yet.
      this.scheduler.schedule(cleanupTime - 0.1, () => {
        try {
          const now = Number((this.ctx as any).currentTime) || 0;
          const t = Math.max(now, cleanupTime - 0.1);
          feedbackGain.gain.setValueAtTime(feedback, t);
          feedbackGain.gain.linearRampToValueAtTime(0, t + 0.1);
        } catch (_) {
          // Scheduling failed, proceed to disconnect anyway
        }
      });

      // Schedule node disconnection after fade-out completes
      this.scheduler.schedule(cleanupTime, () => {
        const now = Number((this.ctx as any).currentTime) || 0;
        if (now + 0.05 < cleanupTime) return;
        try {
          delayNode.disconnect();
          feedbackGain.disconnect();
          wetGain.disconnect();
          dryGain.disconnect();
        } catch (_) {
          // Already disconnected or GC'd
        }
      });

    } catch (e) {
      // Echo routing failed, skip silently
    }
  }

  private tryApplyPan(ctx: any, nodes: any[], panSpec: any, channelDest?: AudioNode) {
    if (!panSpec) return;
    let p = undefined as number | undefined;
    if (typeof panSpec === 'number') p = Math.max(-1, Math.min(1, panSpec));
    else if (typeof panSpec === 'string') {
      const s = panSpec.toUpperCase();
      if (s === 'L') p = -1;
      else if (s === 'R') p = 1;
      else if (s === 'C') p = 0;
      else { const n = Number(panSpec); if (!Number.isNaN(n)) p = Math.max(-1, Math.min(1, n)); }
    } else if (typeof panSpec === 'object') {
      if (panSpec.value !== undefined) p = Math.max(-1, Math.min(1, Number(panSpec.value)));
      else if (panSpec.enum) {
        const s = String(panSpec.enum).toUpperCase(); if (s === 'L') p = -1; else if (s === 'R') p = 1; else p = 0;
      }
    }
    if (p === undefined) return;

    try {
      const gain = (nodes as any).__tail || (nodes && nodes.length >= 2 ? nodes[1] : null);
      if (!gain || typeof gain.connect !== 'function') return;
      // Determine the actual destination (channel bus when analyser enabled, otherwise masterGain)
      const dest = channelDest || this.masterGain || (ctx as any).destination;
      // create StereoPannerNode if available
      const createPanner = (ctx as any).createStereoPanner;
      if (typeof createPanner === 'function') {
        const panner = (ctx as any).createStereoPanner();
        try { panner.pan.setValueAtTime(p, (ctx as any).currentTime); } catch (e) { try { (panner as any).pan.value = p; } catch (e2) {} }
        // Disconnect from all destinations (handles both masterGain and ctx.destination cases)
        try { gain.disconnect(); } catch (e) {}
        gain.connect(panner);
        panner.connect(dest);
        // also track panner node so stop/cleanup will disconnect it
        this.activeNodes.push({ node: panner, chId: -1 });
      } else {
        // StereoPanner not available — best-effort: do nothing or optionally implement left/right gains
        // For now, we silently skip (no pan) to avoid complex signal routing.
      }
    } catch (e) {
      // swallow errors — panning is best-effort
    }
  }

  /**
   * Pause playback by suspending the AudioContext
   */
  async pause(): Promise<void> {
    // Set paused flag FIRST to prevent any timer callbacks from executing
    this._isPaused = true;

    // Clear all playback timers and record when we paused
    if (this._preScheduleTimer) {
      clearTimeout(this._preScheduleTimer);
      this._preScheduleTimer = null;
      this._pauseTimestamp = Date.now();
    }
    if (this._completionTimer) {
      clearTimeout(this._completionTimer);
      this._completionTimer = null;
      this._pauseTimestamp = Date.now();
    }
    if (this._repeatTimer) {
      clearTimeout(this._repeatTimer);
      this._repeatTimer = null;
      this._pauseTimestamp = Date.now();
    }

    if (this.ctx && typeof this.ctx.suspend === 'function' && this.ctx.state === 'running') {
      await this.ctx.suspend();
    }

    // Pause the analyser sampling loop
    this._stopAnalyserSampling();
  }

  /**
   * Resume playback by resuming the AudioContext
   */
  async resume(): Promise<void> {
    // Capture pause timestamp before clearing it so elapsed time can be computed correctly
    const pausedAt = this._pauseTimestamp;

    // Clear paused flag
    this._isPaused = false;
    this._pauseTimestamp = 0;

    // Restart the appropriate timer after resume
    if (this._isRepeatMode && this._currentAST) {
      // Use the audio clock to compute remaining time until the next pre-schedule moment.
      // ctx.currentTime is frozen while suspended, so this correctly reflects the remaining
      // audio to play before we need to queue the next iteration.
      const timeToPreSchedule = (this._loopEndTime - 0.25) - this.ctx.currentTime;
      const remainingMs = Math.max(10, Math.round(timeToPreSchedule * 1000));
      const capturedAst = this._currentAST;
      this._preScheduleTimer = setTimeout(() => this._fireRepeat(capturedAst), remainingMs);
    } else if (!this._isRepeatMode && this._completionTimeoutMs > 0 && this._playbackStartTimestamp > 0) {
      const elapsedBeforePause = (pausedAt || Date.now()) - this._playbackStartTimestamp;
      const remainingMs = Math.max(0, this._completionTimeoutMs - elapsedBeforePause);
      this._playbackStartTimestamp = Date.now() - elapsedBeforePause;
      this._completionTimer = setTimeout(() => {
        try {
          this.stop();
          if (this.onComplete) this.onComplete();
        } catch (e) {
          log.error('Exception in completion timer:', e);
        }
      }, remainingMs);
    }

    if (this.ctx && typeof this.ctx.resume === 'function' && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    // Restart the analyser sampling loop
    if (this._enableAnalyser) {
      this._startAnalyserSampling();
    }
  }

  /**
   * Set the master output gain. volume is 0.0–1.0 (linear gain).
   * Takes effect immediately regardless of whether a song is playing.
   */
  public setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this._ensureMasterOutputChain();
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(clamped, this.ctx.currentTime);
    }
    // Remember that the user explicitly set the master volume so subsequent
    // play/loop restarts do not overwrite their preference with ast.volume.
    this._userMasterVolumeOverride = clamped;
  }

  /** Expose the AudioContext so UI consumers (e.g. oscilloscope) can create nodes. */
  public getAudioContext(): AudioContext {
    return this.ctx;
  }

  /** Expose the master GainNode so UI consumers can tap the post-gain signal. */
  public getMasterGain(): GainNode | null {
    return this.masterGain;
  }

  /**
   * Enable or disable per-channel analyser nodes at runtime.
   * When enabled, AnalyserNode + GainNode buses are created for each channel
   * and wired in parallel so audio output is unaffected.
   *
   * Config changes (fftSize, smoothingTimeConstant, uiUpdateHz, emittedSampleCount)
   * take effect immediately even when the sampler is already running:
   * - uiUpdateHz: the sampling interval is restarted with the new period.
   * - fftSize: all live AnalyserNodes are reconfigured and their read-buffers
   *   are reallocated to match.
   * - smoothingTimeConstant: applied to all live AnalyserNodes immediately.
   * - emittedSampleCount: used on the next sampling tick automatically.
   *
   * The sampling loop is only started when playback is actually active
   * (i.e. after playAST() has started the scheduler). If called before
   * playAST(), the flag is toggled so the loop begins automatically on the
   * next playAST() or resume(). This avoids idle CPU wakeups when the player
   * has not started yet.
   *
   * NOTE: disabling only STOPS the sampling loop — it does NOT tear down the
   * channel buses. Buses are intentional passthroughs (gain=1) and are kept
   * alive so that re-enabling restarts instantly without waiting for the next
   * loop iteration to recreate them. Full teardown happens in stop().
   */
  public setPerChannelAnalyser(enabled: boolean, config?: AnalyserConfig): void {
    this._enableAnalyser = enabled;

    // Track which dimensions of config actually changed so we know what to
    // update on already-running AnalyserNodes / the sampling timer.
    let intervalChanged = false;
    let analyserParamsChanged = false;

    if (config) {
      if (config.fftSize && config.fftSize !== this._analyserFftSize) {
        this._analyserFftSize = config.fftSize;
        analyserParamsChanged = true;
      }
      if (config.smoothingTimeConstant !== undefined && config.smoothingTimeConstant !== this._analyserSmoothing) {
        this._analyserSmoothing = config.smoothingTimeConstant;
        analyserParamsChanged = true;
      }
      if (config.uiUpdateHz && config.uiUpdateHz !== this._uiUpdateHz) {
        this._uiUpdateHz = config.uiUpdateHz;
        intervalChanged = true;
      }
      if (config.emittedSampleCount && config.emittedSampleCount !== this._emittedSampleCount) {
        this._emittedSampleCount = config.emittedSampleCount;
        // Resize all preallocated decimated output buffers to the new length.
        for (const [chId] of this._decimatedBuffers) {
          this._decimatedBuffers.set(chId, new Float32Array(this._emittedSampleCount) as Float32Array<ArrayBuffer>);
        }
      }
    }

    if (!enabled) {
      this._stopAnalyserSampling();
      // Do NOT call _teardownAnalysers() here — keep buses connected so
      // re-enabling during active playback works without a song restart.
      return;
    }

    // Retrofit AnalyserNodes onto any buses that were created while the
    // feature was disabled (i.e. channels already playing mid-song).
    for (const [chId, bus] of this._channelBuses) {
      this._attachAnalyser(chId, bus);
    }

    // Apply fftSize / smoothingTimeConstant changes to all live AnalyserNodes.
    // fftSize also requires the read-buffer to be reallocated to match the new
    // frequencyBinCount (= fftSize / 2 for frequency data, fftSize for time-domain).
    if (analyserParamsChanged) {
      for (const [chId, analyser] of this._channelAnalysers) {
        try { analyser.fftSize = this._analyserFftSize; } catch (_) {}
        try { analyser.smoothingTimeConstant = this._analyserSmoothing; } catch (_) {}
        // Reallocate the read-buffer to match the (possibly changed) fftSize.
        this._analyserBuffers.set(chId, new Float32Array(this._analyserFftSize) as Float32Array<ArrayBuffer>);
        // Decimated output buffer size depends on _emittedSampleCount, not fftSize —
        // but reallocate anyway to ensure the pair stays consistent.
        this._decimatedBuffers.set(chId, new Float32Array(this._emittedSampleCount) as Float32Array<ArrayBuffer>);
      }
    }

    // Restart the sampling loop when the timer interval changed (uiUpdateHz),
    // or when first enabling. Only start if playback is actually active —
    // if called before playAST(), playAST() will start the loop itself.
    if (this._isPlaying && !this._isPaused) {
      if (intervalChanged || !this._analyserTimer) {
        // _startAnalyserSampling stops any existing timer before starting a new
        // one, so calling it here is always safe even when the loop is running.
        this._stopAnalyserSampling();
        this._startAnalyserSampling();
      }
    }
  }

  /**
   * Return the most-recent analyser buffer for a channel (pull-based consumers).
   * Returns null when the analyser is disabled or the channel hasn't been set up.
   */
  public getChannelAnalyserData(channelId: number): { samples: Float32Array<ArrayBuffer>; sampleRateHint: number } | null {
    const analyser = this._channelAnalysers.get(channelId);
    const buf = this._analyserBuffers.get(channelId);
    const out = this._decimatedBuffers.get(channelId);
    if (!analyser || !buf || !out) return null;
    analyser.getFloatTimeDomainData(buf);
    decimateInto(buf, out);
    return { samples: out, sampleRateHint: this.ctx.sampleRate };
  }

  /**
   * Get or create the per-channel bus GainNode for the given channel.
   * The AnalyserNode and its buffer are only created/connected when
   * _enableAnalyser is true, keeping the path zero-overhead by default.
   */
  private _getChannelBus(chId: number): GainNode {
    let bus = this._channelBuses.get(chId);
    if (!bus) {
      bus = (this.ctx as any).createGain() as GainNode;
      bus.gain.value = 1;
      bus.connect(this.masterGain || (this.ctx as any).destination);
      this._channelBuses.set(chId, bus);
      // Only wire the AnalyserNode when the feature is opted in.
      if (this._enableAnalyser) {
        this._attachAnalyser(chId, bus);
      }
    }
    return bus;
  }

  /**
   * Create and wire an AnalyserNode tap onto an existing bus.
   * Safe to call multiple times — skips channels that already have one.
   */
  private _attachAnalyser(chId: number, bus: GainNode): void {
    if (this._channelAnalysers.has(chId)) return;
    const analyser = (this.ctx as any).createAnalyser() as AnalyserNode;
    analyser.fftSize = this._analyserFftSize;
    analyser.smoothingTimeConstant = this._analyserSmoothing;
    bus.connect(analyser);
    this._channelAnalysers.set(chId, analyser);
    this._analyserBuffers.set(chId, new Float32Array(this._analyserFftSize) as Float32Array<ArrayBuffer>);
    this._decimatedBuffers.set(chId, new Float32Array(this._emittedSampleCount) as Float32Array<ArrayBuffer>);
  }

  /**
   * Set the volume (0–1) for a specific channel by id.
   * Adjusts the per-channel bus gain, which is applied after the instrument
   * envelope — equivalent to the channel fader on a mixing desk.
   * Has no effect when the channel bus does not yet exist (e.g. before playback starts).
   */
  setChannelVolume(channelId: number, volume: number): void {
       const bus = this._channelBuses.get(channelId);
    if (bus) {
      bus.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), this.ctx.currentTime);
    }
  }

  /**
   * Return the AudioNode that should be used as the destination for a channel.
   * Notes always route through a per-channel bus GainNode so that per-channel
   * volume (set via `setChannelVolume`) is applied after the instrument envelope.
   * The AnalyserNode tap is only wired to the bus when `_enableAnalyser` is true.
   */
  private _getChannelDest(chId: number): AudioNode {
    return this._getChannelBus(chId);
  }

  /** Start the throttled sampling loop that emits onChannelWaveform events. */
  private _startAnalyserSampling(): void {
    // Stop any existing timer first — this method may be called to restart
    // the loop after a config change (e.g. uiUpdateHz), so we must not assume
    // the timer is absent.
    this._stopAnalyserSampling();
    const intervalMs = Math.max(16, Math.round(1000 / this._uiUpdateHz));
    this._analyserTimer = setInterval(() => {
      if (this._isPaused) return;
      if (typeof document !== 'undefined' && (document as any).hidden) return;
      for (const [chId, analyser] of this._channelAnalysers) {
        const buf = this._analyserBuffers.get(chId);
        if (!buf) continue;
        analyser.getFloatTimeDomainData(buf);
        const out = this._decimatedBuffers.get(chId);
        if (!out) continue;
        decimateInto(buf, out);
        if (this.onChannelWaveform) {
          try {
            this.onChannelWaveform({
              channelId: chId,
              timestamp: Date.now(),
              samples: out,
              format: 'float32',
              sampleCount: this._emittedSampleCount,
              sampleRateHint: this.ctx.sampleRate,
            });
          } catch (_) {}
        }
      }
    }, intervalMs);
  }

  /** Stop the sampling loop (called on pause/stop). */
  private _stopAnalyserSampling(): void {
    if (this._analyserTimer) {
      clearInterval(this._analyserTimer);
      this._analyserTimer = null;
    }
  }

  /** Disconnect and destroy all analyser/channel-bus nodes. */
  private _teardownAnalysers(): void {
    this._stopAnalyserSampling();
    for (const [, analyser] of this._channelAnalysers) {
      try { analyser.disconnect(); } catch (_) {}
    }
    for (const [, bus] of this._channelBuses) {
      try { bus.disconnect(); } catch (_) {}
    }
    this._channelAnalysers.clear();
    this._channelBuses.clear();
    this._analyserBuffers.clear();
    this._decimatedBuffers.clear();
  }

  /** Clock for the pass that is sounding, or null when nothing is playing. */
  getPlaybackPass(): PlaybackPassClock | null {
    this._promoteElapsedPendingPass();
    return this._playbackPass ? { ...this._playbackPass } : null;
  }

  /** Current time on the audio clock this player schedules against. */
  getAudioCurrentTime(): number {
    return this.ctx.currentTime;
  }

  /** Move a pending pass into `_playbackPass` once its startTime is reached. */
  private _promoteElapsedPendingPass(): void {
    if (this._pendingPlaybackPass && this.ctx.currentTime >= this._pendingPlaybackPass.startTime) {
      this._playbackPass = this._pendingPlaybackPass;
      this._pendingPlaybackPass = null;
    }
  }

  private _rememberPlaybackPass(ast: AST, startTime: number): void {
    const bpm = ast && typeof ast.bpm === 'number' && ast.bpm > 0 ? ast.bpm : this.bpmDefault;
    const eventLengths = (ast.channels || []).map((ch: { events?: unknown }) => {
      const events = ch.events;
      return Array.isArray(events) ? events.length : 0;
    });
    const fromEvents = eventLengths.length > 0 ? Math.max(...eventLengths) : 0;
    const pass: PlaybackPassClock = {
      startTime,
      stepSeconds: 60 / bpm / 4,
      lengthSteps: this._passLengthSteps > 0 ? this._passLengthSteps : fromEvents,
    };
    // Promote any elapsed pending pass first so a later pre-schedule cannot
    // discard the pass that is already sounding when getPlaybackPass was not polled.
    this._promoteElapsedPendingPass();
    // Pre-schedule arms the next loop before the boundary; keep the sounding
    // pass until the audio clock reaches the pending startTime.
    if (this._playbackPass && startTime > this.ctx.currentTime) {
      this._pendingPlaybackPass = pass;
      return;
    }
    this._playbackPass = pass;
    this._pendingPlaybackPass = null;
  }

  stop() {
    // Clear paused flag
    this._isPaused = false;
    this._isPlaying = false;

    if (this._preScheduleTimer) {
      try { clearTimeout(this._preScheduleTimer); } catch (e) {}
      this._preScheduleTimer = null;
    }
    if (this._repeatTimer) {
      try { clearTimeout(this._repeatTimer); } catch (e) {}
      this._repeatTimer = null;
    }
    if (this._completionTimer) {
      try { clearTimeout(this._completionTimer); } catch (e) {}
      this._completionTimer = null;
    }

    // Reset pause/resume tracking
    this._completionTimeoutMs = 0;
    this._playbackStartTimestamp = 0;
    this._pauseTimestamp = 0;
    this._isRepeatMode = false;
    this._currentAST = null;
    this._passLengthSteps = 0;
    this._playbackPass = null;
    this._pendingPlaybackPass = null;

    if (this.scheduler) {
      this.scheduler.clear();
      this.scheduler.stop();
    }

    // Clean up plugin channel backends and ScriptProcessorNode
    if (this._pluginProcessor) {
      try { this._pluginProcessor.disconnect(); } catch (e) {}
      this._pluginProcessor = null;
    }
    for (const b of this._pluginBackends) { try { b.reset(); } catch (e) {} }
    this._pluginBackends = [];

    // Clear effect state (e.g., portamento frequency tracking)
    clearEffectState();
    clearHeldPulseVoices();
    this._pulsePortHoldUntil.clear();
    this._lastNoteFreqByChannel.clear();

    // Tear down per-channel analysers and buses
    this._teardownAnalysers();

    for (const entry of this.activeNodes) {
      try { if (entry.node && typeof entry.node.stop === 'function') entry.node.stop(); } catch (e) {}
      try { if (entry.node && typeof entry.node.disconnect === 'function') entry.node.disconnect(); } catch (e) {}
    }
    this.activeNodes = [];
    try {
      const buffered = (this as any)._buffered as any;
      if (buffered && typeof buffered.drainScheduledNodes === 'function') {
        const nodes = buffered.drainScheduledNodes();
        for (const n of nodes) {
          try { if (n.src && typeof n.src.stop === 'function') n.src.stop(); } catch (_) {}
          try { if (n.src && typeof n.src.disconnect === 'function') n.src.disconnect(); } catch (_) {}
          try { if (n.gain && typeof n.gain.disconnect === 'function') n.gain.disconnect(); } catch (_) {}
        }
      }
    } catch (e) {}
  }

  toggleChannelMute(chId: number) {
    if (this.muted.has(chId)) this.muted.delete(chId);
    else this.muted.add(chId);
  }

  toggleChannelSolo(chId: number) {
    if (this.solo === chId) this.solo = null;
    else this.solo = chId;
  }

  stopChannel(chId: number) {
    const keep: Array<{ node: any; chId: number }> = [];
    for (const entry of this.activeNodes) {
      if (entry.chId === chId) {
        try { if (entry.node && typeof entry.node.stop === 'function') entry.node.stop(); } catch (e) {}
        try { if (entry.node && typeof entry.node.disconnect === 'function') entry.node.disconnect(); } catch (e) {}
      } else {
        keep.push(entry);
      }
    }
    this.activeNodes = keep;
    try {
      const buffered = (this as any)._buffered as any;
      if (buffered && typeof buffered.stop === 'function') {
        buffered.stop(chId);
      }
    } catch (e) {}
  }
}

export default Player;
