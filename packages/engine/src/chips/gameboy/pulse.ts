import { freqFromRegister, registerFromFreq, GB_CLOCK } from './periodTables.js';
import {
  applyPortamentoToRegister,
  applyTickOffsetToFreq,
  createTickProgramCursor,
  lowerGameBoyInstrumentProgram,
  tickProgramHasDutyMotion,
  tickRowDutyFraction,
  tickRowVolume,
  type TickProgram,
} from './instrumentProgram.js';
import type { PulsePortamentoLink } from './pulsePortamento.js';
import {
  attachBipolarPulseDc,
  createBipolarPulsePeriodicWave,
  setBipolarPulseDcOffset,
} from '../pulseDc.js';

/**
 * Pulse PCM/WebAudio output scale tuned against hUGETracker WAV export.
 *
 * Calibrated so held pulse notes (e.g. env=12,flat → peak ≈ 12/15 × gain) match
 * hUGETracker on `gb_subpattern_macro_demo` (~0.20). Raw ±1 squares without this
 * scale sit ~2× above the DMG/hUGE mix on sustained tones.
 *
 * Web Audio PeriodicWave is AC-only; a ConstantSourceNode restores PCM DC
 * (`2d − 1`) into the same GainNode (#271).
 */
export const PULSE_OUTPUT_GAIN = 0.25;

interface HeldPulseVoice {
  osc: any;
  gainNode: any;
  gain: any;
  duty: number;
  /** Pulse-scaled gain held for notes that join this voice. */
  level: number;
  /** DC compensator for PeriodicWave; updated when duty changes. */
  dc: ReturnType<typeof attachBipolarPulseDc>;
}

const heldPulseVoices = new Map<number, HeldPulseVoice>();

/** Drop oscillators kept for a portamento run. Called when playback stops. */
export function clearHeldPulseVoices(): void {
  heldPulseVoices.clear();
}

/** Game Boy envelope gain at `dur` seconds, on the same scale as a normal pulse attack. */
function gbPulseGainAt(env: { initial?: number; direction?: string; period?: number }, dur: number): number {
  const initial = env.initial ?? 15;
  const initialVol = (initial / 15) * PULSE_OUTPUT_GAIN;
  if (!env.period || env.period <= 0) return Math.max(0.0001, initialVol);
  const stepPeriod = env.period * (65536 / GB_CLOCK);
  const steps = Math.max(0, Math.floor(dur / stepPeriod));
  let cur = initial;
  for (let i = 0; i < steps; i++) {
    if (env.direction === 'up') cur = Math.min(15, cur + 1);
    else cur = Math.max(0, cur - 1);
  }
  return Math.max(0.0001, (cur / 15) * PULSE_OUTPUT_GAIN);
}

function scaledPortamentoGain(flag: unknown, fallback: number): number {
  return typeof flag === 'number' ? Math.max(0.0001, flag * PULSE_OUTPUT_GAIN) : fallback;
}

function createPulsePeriodicWave(ctx: BaseAudioContext, duty = 0.5) {
  return createBipolarPulsePeriodicWave(ctx, duty);
}

/**
 * Hold `level` from before `start` so a GainNode's default of 1 cannot play
 * on the first samples. The envelope curve is still written at `start`.
 */
export function primeGain(ctx: any, gain: AudioParam, level: number, start: number): void {
  const now = typeof ctx?.currentTime === 'number' ? ctx.currentTime : 0;
  const sample = typeof ctx?.sampleRate === 'number' && ctx.sampleRate > 0 ? 1 / ctx.sampleRate : 1 / 44100;
  const at = start - sample;
  if (at >= now - 1e-9) {
    try {
      gain.setValueAtTime(level, Math.max(now, at));
      return;
    } catch { /* fall through */ }
  }
  try { (gain as any).value = level; } catch { /* ignore */ }
}

export function parseEnvelope(envStr: any) {
  if (!envStr) {
    return { mode: 'adsr', attack: 0.001, decay: 0.05, sustainLevel: 0.6, release: 0.02 };
  }
  // If an object is provided, accept ADSR objects as-is but
  // normalize known Game Boy-style object shapes (backwards/alternate formats).
  if (typeof envStr === 'object') {
    const obj: any = envStr;
    const isGbFormat = (obj.format && String(obj.format).toLowerCase() === 'gb') ||
      (obj.mode && String(obj.mode).toLowerCase() === 'gb') ||
      typeof obj.level !== 'undefined' || typeof obj.initial !== 'undefined';
    if (isGbFormat) {
      const initialRaw = obj.initial ?? obj.level ?? obj.value;
      const initial = Math.max(0, Math.min(15, Number.isFinite(Number(initialRaw)) ? Number(initialRaw) : 15));
      const dirStr = String(obj.direction ?? obj.dir ?? 'down').toLowerCase();
      let direction: 'up' | 'down' | 'flat';
      if (dirStr === 'up') direction = 'up';
      else if (dirStr === 'flat') direction = 'flat';
      else direction = 'down';
      const periodRaw = obj.period ?? obj.step ?? obj.periodRaw ?? 1;
      const period = (direction === 'flat') ? 0 : Math.max(0, Math.min(7, Number.isFinite(Number(periodRaw)) ? Number(periodRaw) : 1));
      return { mode: 'gb', initial, direction, period };
    }
    return obj;
  }
  const s = String(envStr).trim();
  const gbPrefixed = s.match(/^gb:\s*(\d{1,2})\s*,\s*(up|down|flat)(?:\s*,\s*(\d+))?$/i);
  const parts = s.split(',').map(p => p.trim()).filter(Boolean);
  const gbThree = parts.length >= 3 && /^\d{1,2}$/.test(parts[0]) && /^(up|down|flat)$/i.test(parts[1]);
  const gbTwo = parts.length >= 2 && /^\d{1,2}$/.test(parts[0]) && /^(up|down|flat)$/i.test(parts[1]);
  const gb = gbPrefixed || (gbThree ? parts : (gbTwo ? parts : null));
  if (gb) {
    const initial = Math.max(0, Math.min(15, parseInt((gbPrefixed ? gb[1] : parts[0]) as any, 10)));
    const directionStr = (gbPrefixed ? gb[2] : parts[1]).toLowerCase();
    let direction: 'up' | 'down' | 'flat';
    if (directionStr === 'up') direction = 'up';
    else if (directionStr === 'flat') direction = 'flat';
    else direction = 'down';
    const periodRaw = gbPrefixed ? gb[3] : parts[2];
    const period = (direction === 'flat') ? 0 : Math.max(0, Math.min(7, Number.isFinite(Number(periodRaw)) ? Number(periodRaw) : 1));
    return { mode: 'gb', initial, direction, period };
  }

  const res: any = { mode: 'adsr', attack: 0.001, decay: 0.05, sustainLevel: 0.6, release: 0.02 };
  const m = s.match(/(\d+)/);
  if (m) {
    const v = parseInt(m[1], 10);
    res.decay = Math.max(0.01, (16 - v) * 0.01);
    res.sustainLevel = 0.2 + (v / 15) * 0.8;
  }
  if (s.includes('down')) res.sustainLevel = 0.0;
  return res;
}

export function parseSweep(sweepStr: any) {
  if (!sweepStr) return null;

  // If already an object, validate/clamp and return
  if (typeof sweepStr === 'object') {
    const s: any = sweepStr;
    if (s.time === undefined || s.direction === undefined || s.shift === undefined) return null;
    const time = Math.max(0, Math.min(7, Number.isFinite(Number(s.time)) ? Number(s.time) : 0));
    const dirStr = String(s.direction).toLowerCase();
    const direction: 'up' | 'down' = (dirStr === 'down' || dirStr === 'dec' || dirStr === '1') ? 'down' : 'up';
    const shift = Math.max(0, Math.min(7, Number.isFinite(Number(s.shift)) ? Number(s.shift) : 0));
    return { time, direction, shift };
  }

  const parts = String(sweepStr).split(',').map(p => p.trim());
  if (parts.length < 3) return null;

  const timeRaw = parseInt(parts[0], 10);
  const time = Math.max(0, Math.min(7, isNaN(timeRaw) ? 0 : timeRaw));

  const dirStr = parts[1].toLowerCase();
  const direction: 'up' | 'down' = (dirStr === 'down' || dirStr === 'dec' || dirStr === '1') ? 'down' : 'up';

  const shiftRaw = parseInt(parts[2], 10);
  const shift = Math.max(0, Math.min(7, isNaN(shiftRaw) ? 0 : shiftRaw));

  return { time, direction, shift };
}

function applySweep(
  freqParam: AudioParam,
  initialFreq: number,
  start: number,
  dur: number,
  sweep: { time: number; direction: 'up' | 'down'; shift: number }
) {
  const sweepInterval = sweep.time / 128; // 128Hz intervals
  if (sweepInterval <= 0) return;

  const numSweeps = Math.floor(dur / sweepInterval);
  let currentReg = registerFromFreq(initialFreq);

  for (let i = 1; i <= numSweeps; i++) {
    const time = start + (i * sweepInterval);
    const delta = currentReg >> sweep.shift;

    if (sweep.direction === 'up') {
      // Pitch UP = Frequency INCREASE = Register INCREASE
      currentReg += delta;
    } else {
      // Pitch DOWN = Frequency DECREASE = Register DECREASE
      currentReg -= delta;
    }

    // Hardware constraints
    if (currentReg < 0) currentReg = 0;
    if (currentReg > 2047) {
      // Overflow silences the channel on real hardware
      freqParam.setValueAtTime(0, time);
      break;
    }

    const nextFreq = freqFromRegister(currentReg);
    freqParam.setValueAtTime(nextFreq, time);
  }
}

/**
 * Render a pulse into a buffer while advancing a Game Boy tick program
 * (arp_env / pitch_env offsets, duty_env → 9xx, vol_env → Cxy, 1xx/2xx).
 */
export function fillPulseBufferFromProgram(
  data: Float32Array,
  sr: number,
  baseFreq: number,
  initialDuty: number,
  program: TickProgram,
  useProgramVolume: boolean,
): void {
  let phase = 0;
  let duty = Math.max(0.01, Math.min(0.99, initialDuty));
  let currentOffset: number | null = 0;
  let lastTick = -1;
  let volScale = 1;
  let periodReg = registerFromFreq(baseFreq);
  let effFreq = freqFromRegister(periodReg);
  const cursor = createTickProgramCursor(program);

  const applyRow = (row: NonNullable<ReturnType<typeof cursor.rowAt>>) => {
    const d = tickRowDutyFraction(row);
    if (d !== null) duty = d;
    const off = row.offset === undefined ? null : row.offset;
    if (off !== null && off !== currentOffset) {
      currentOffset = off;
      periodReg = registerFromFreq(applyTickOffsetToFreq(baseFreq, currentOffset));
    }
    periodReg = applyPortamentoToRegister(periodReg, row);
    effFreq = freqFromRegister(periodReg);
    if (useProgramVolume) {
      const v = tickRowVolume(row);
      if (v !== null) volScale = v / 15;
    }
  };

  const r0 = cursor.rowAt(0);
  if (r0) {
    applyRow(r0);
    lastTick = 0;
  }

  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    const tick = Math.floor(t * 60);
    if (tick !== lastTick) {
      lastTick = tick;
      const row = cursor.rowAt(tick);
      if (row) applyRow(row);
    }

    let sample = 0;
    if (effFreq > 0 && effFreq < sr / 2) {
      phase += effFreq / sr;
      phase -= Math.floor(phase);
      sample = phase < duty ? 1.0 : -1.0;
    }
    data[i] = sample * (useProgramVolume ? volScale : 1) * PULSE_OUTPUT_GAIN;
  }
}

/**
 * Drive OscillatorNode.frequency from a tick program that does not change duty.
 * 1xx/2xx accumulate on the period register; empty rows hold the last period.
 */
function scheduleTickProgramPitch(
  freqParam: AudioParam,
  program: TickProgram,
  start: number,
  dur: number,
  baseFreq: number,
): void {
  const cursor = createTickProgramCursor(program);
  const ticks = Math.max(1, Math.ceil(dur * 60) + 1);
  let offset: number | null = 0;
  let periodReg = registerFromFreq(baseFreq);
  let lastFreq = Number.NaN;
  for (let tick = 0; tick < ticks; tick++) {
    const row = cursor.rowAt(tick);
    if (row) {
      if (row.offset !== null && row.offset !== undefined) {
        offset = row.offset;
        periodReg = registerFromFreq(applyTickOffsetToFreq(baseFreq, offset));
      }
      periodReg = applyPortamentoToRegister(periodReg, row);
    }
    const f = freqFromRegister(periodReg);
    if (f !== lastFreq) {
      try {
        freqParam.setValueAtTime(f, start + tick / 60);
      } catch (_) {}
      lastFreq = f;
    }
  }
}

export function playPulse(ctx: BaseAudioContext, freq: number, duty: number, start: number, dur: number, inst: any, scheduler?: any, destination?: AudioNode, link?: PulsePortamentoLink) {
  const program = lowerGameBoyInstrumentProgram(inst ?? {});
  const useProgram = program.enabled;
  const useProgramVolume = useProgram && program.rows.some((r) => tickRowVolume(r) !== null);
  const bakeDuty = useProgram && tickProgramHasDutyMotion(program);
  const bakeProgram = bakeDuty || useProgramVolume;

  // Naive ±1 squares alias and sound shrill vs PeriodicWave. Only bake when
  // duty or program volume actually changes; 1xx/2xx and pitch offsets ride
  // the oscillator.
  if (bakeProgram) {
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.ceil(dur * sr));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let aligned = freq;
    try {
      aligned = freqFromRegister(registerFromFreq(freq));
    } catch (_) {}
    fillPulseBufferFromProgram(data, sr, aligned, duty, program, useProgramVolume);

    const src = (ctx as any).createBufferSource();
    src.buffer = buf;
    (src as any).__basePlaybackRate = 1;
    (src as any)._baseFreq = aligned;
    const gain = (ctx as any).createGain();
    src.connect(gain);
    const pulseDest = destination || (ctx as any).destination;
    (gain as any).__beatbaxDest = pulseDest;
    gain.connect(pulseDest);

    const g = gain.gain;
    if (useProgramVolume) {
      g.setValueAtTime(1.0, start);
      g.setValueAtTime(1.0, start + dur);
      g.linearRampToValueAtTime(0.0001, start + dur + 0.005);
    } else {
      const env = parseEnvelope(inst && inst.env);
      if (env && env.mode === 'gb') {
        const initialVol = (env.initial ?? 15) / 15;
        const stepPeriod = (env.period ?? 1) * (65536 / GB_CLOCK);
        if (env.period && env.period > 0) {
          const maxSteps = Math.max(1, Math.floor(dur / stepPeriod));
          const vals: number[] = [];
          let cur = env.initial ?? 15;
          vals.push(cur / 15);
          for (let s = 1; s <= maxSteps; s++) {
            if (env.direction === 'up') cur = Math.min(15, cur + 1);
            else cur = Math.max(0, cur - 1);
            vals.push(cur / 15);
            if (cur === 0 || cur === 15) break;
          }
          const curve = new Float32Array(vals);
          const curveDuration = Math.max(0.001, (vals.length - 1) * stepPeriod);
          try { (g as any).setValueCurveAtTime(curve, start, curveDuration); } catch (_) {
            try { g.setValueAtTime(vals[0], start); } catch (_) {}
          }
          try { g.setValueAtTime(vals[vals.length - 1], start + dur); } catch (_) {}
          try { g.linearRampToValueAtTime(0.0001, start + dur + 0.005); } catch (_) {}
        } else {
          const hold = Math.max(0.0001, initialVol);
          g.setValueAtTime(hold, start);
          g.setValueAtTime(hold, start + dur);
          g.linearRampToValueAtTime(0.0001, start + dur + 0.005);
        }
      } else {
        g.setValueAtTime(1.0, start);
        g.setValueAtTime(1.0, start + dur);
        g.linearRampToValueAtTime(0.0001, start + dur + 0.005);
      }
    }

    try { src.start(start); } catch (_) { try { src.start(); } catch (_) {} }
    try { src.stop(start + dur + 0.02); } catch (_) {}
    return [src, gain];
  }

  if (link?.join && heldPulseVoices.has(link.channelId)) {
    const held = heldPulseVoices.get(link.channelId)!;
    if (held.duty !== duty) {
      try {
        held.osc.setPeriodicWave(createPulsePeriodicWave(ctx, duty));
        setBipolarPulseDcOffset(held.dc, duty, start);
        held.duty = duty;
      } catch (_) {}
    }
    try {
      const reg = registerFromFreq(freq);
      held.osc._baseFreq = freqFromRegister(reg);
    } catch (_) {
      held.osc._baseFreq = freq;
    }
    (held.gainNode as any).__portamento_voice_joined__ = true;
    if (!link.hold) {
      const fadeAt = start + dur;
      const fade = () => {
        try {
          const level = Math.max(0.0001, held.level || 0.0001);
          held.gain.setValueAtTime(level, fadeAt);
          held.gain.linearRampToValueAtTime(0.0001, fadeAt + 0.005);
        } catch (_) {}
      };
      // Write the release at schedule time. A later tick can miss `fadeAt` and
      // leave the voice at its held level (or at the default gain of 1).
      fade();
    }
    return [held.osc, held.gainNode];
  }

  const osc = (ctx as any).createOscillator();
  const gain = (ctx as any).createGain();
  const pw = createPulsePeriodicWave(ctx, duty);
  try { (osc as any).setPeriodicWave(pw); } catch (e) { try { (osc as any).type = 'square'; } catch (e2) {} }
  try {
    const reg = registerFromFreq(freq);
    const aligned = freqFromRegister(reg);
    // Use setValueAtTime instead of .value to avoid canceling later automations
    osc.frequency.setValueAtTime(aligned, start);
    // Store the base frequency for effects to use (since .value is not reliable before start time)
    (osc as any)._baseFreq = aligned;
    if (useProgram) {
      scheduleTickProgramPitch(osc.frequency, program, start, dur, aligned);
    }
  } catch (e) {
    osc.frequency.setValueAtTime(freq, start);
    (osc as any)._baseFreq = freq;
    if (useProgram) {
      scheduleTickProgramPitch(osc.frequency, program, start, dur, freq);
    }
  }

  // Apply sweep if present (Game Boy pulse1 only). Skip when a tick program
  // already owns pitch (1xx/2xx / offsets).
  const sweep = parseSweep(inst && inst.sweep);
  if (!useProgram && sweep && sweep.time > 0) {
    applySweep(osc.frequency, freq, start, dur, sweep);
  }

  osc.connect(gain);
  const pulseDest = destination || (ctx as any).destination;
  (gain as any).__beatbaxDest = pulseDest;
  gain.connect(pulseDest);
  const stopAt = (link?.voiceStopAt ?? (start + dur)) + 0.02;
  const dc = attachBipolarPulseDc(ctx, gain, duty, start, stopAt);

  const env = parseEnvelope(inst && inst.env);
  const g = gain.gain;
  const voice: HeldPulseVoice = {
    osc,
    gainNode: gain,
    gain: g,
    duty,
    level: PULSE_OUTPUT_GAIN,
    dc,
  };
  if (link) {
    (gain as any).__portamento_voice_joined__ = false;
    (gain as any).__portamento_voice_attack__ = true;
    (gain as any).__portamento_hold__ = !!link?.hold;
    heldPulseVoices.set(link.channelId, voice);
  }
  if (env && env.mode === 'gb') {
    const initialVol = ((env.initial ?? 15) / 15) * PULSE_OUTPUT_GAIN;
    const stepPeriod = (env.period ?? 1) * (65536 / GB_CLOCK);
    if (env.period && env.period > 0) {
      const maxSteps = Math.max(1, Math.floor(dur / stepPeriod));
      const vals: number[] = [];
      let cur = env.initial ?? 15;
      vals.push((cur / 15) * PULSE_OUTPUT_GAIN);
      for (let s = 1; s <= maxSteps; s++) {
        if (env.direction === 'up') cur = Math.min(15, cur + 1);
        else cur = Math.max(0, cur - 1);
        vals.push((cur / 15) * PULSE_OUTPUT_GAIN);
        if (cur === 0 || cur === 15) break;
      }
      const curve = new Float32Array(vals);
      const curveDuration = (vals.length - 1) * stepPeriod;

      // Helper used in every scheduling path below.
      // When the portamento effect has flagged __portamento_legato__ on this gain
      // node, replace the normal re-attacking envelope curve with a smooth gain
      // continuation so consecutive portamento notes don't produce audible attacks.
      function applyGainStart() {
        if (link?.hold) {
          const flat = Math.max(0.0001, initialVol);
          try {
            g.cancelScheduledValues(start);
            g.setValueAtTime(flat, start);
          } catch (_) {}
          return;
        }
        if ((g as any).__portamento_legato__) {
          const startG = scaledPortamentoGain((g as any).__portamento_gain_start__, initialVol);
          const endG = scaledPortamentoGain((g as any).__portamento_gain_end__, initialVol);
          try {
            g.cancelScheduledValues(start);
            g.setValueAtTime(Math.max(0.0001, startG), start);
            if (Math.abs(endG - startG) > 0.001 && curveDuration > 0) {
              g.linearRampToValueAtTime(Math.max(0.0001, endG), start + curveDuration);
            }
          } catch (_) {}
        } else {
          try { (g as any).setValueCurveAtTime(curve, start, curveDuration); } catch (e) { try { g.setValueAtTime(vals[0], start); } catch (_) {} }
        }
      }
      function applyGainEnd() {
        try {
          if (link?.hold) {
            const flat = Math.max(0.0001, initialVol);
            g.setValueAtTime(flat, start + dur);
            voice.level = flat;
            return;
          }
          const endG = (g as any).__portamento_legato__
            ? scaledPortamentoGain((g as any).__portamento_gain_end__, initialVol)
            : gbPulseGainAt(env, dur);
          g.setValueAtTime(endG, start + dur);
          voice.level = endG;
          if (!link?.hold) g.linearRampToValueAtTime(0.0001, start + dur + 0.005);
        } catch (e) {}
      }

      // Write the curve before osc.start. Deferring it to a scheduler tick lets
      // the audio thread pass `start` while gain is still the default 1.
      primeGain(ctx, g, Math.max(0.0001, initialVol), start);
      applyGainStart();
      applyGainEnd();
    } else {
      // GB envelope period 0 means constant volume at the initial level.
      const flat = Math.max(0.0001, initialVol);
      primeGain(ctx, g, flat, start);
      g.setValueAtTime(flat, start);
      g.setValueAtTime(flat, start + dur);
      voice.level = flat;
      if (!link?.hold) g.linearRampToValueAtTime(0.0001, start + dur + 0.005);
      // Cut runs before the audio thread, when getValueAtTime still returns
      // the default 1. Record the flat level so the ramp starts here.
      (g as any).__beatbaxGainSchedule = {
        start,
        dur,
        attack: 0,
        release: 0,
        constantGain: flat,
        initialGain: flat,
        finalGain: flat,
      };
    }
  } else {
    const peak = Math.max(0.0001, (env.attackLevel || 1.0) * PULSE_OUTPUT_GAIN);
    if (link?.hold) {
      g.setValueAtTime(peak, start);
      g.setValueAtTime(peak, start + dur);
      voice.level = peak;
    } else {
      const sustain = (env.sustainLevel ?? 0.5) * PULSE_OUTPUT_GAIN;
      primeGain(ctx, g, 0.0001, start);
      g.setValueAtTime(0.0001, start);
      g.exponentialRampToValueAtTime((env.attackLevel || 1.0) * PULSE_OUTPUT_GAIN, start + (env.attack || 0.001));
      g.setTargetAtTime(sustain, start + (env.attack || 0.001), env.decay || 0.1);
      voice.level = Math.max(0.0001, sustain);
      g.setTargetAtTime(0.0001, start + dur - (env.release || 0.02), env.release || 0.02);
    }
  }

  try { (osc as any).start(start); } catch (e) { try { (osc as any).start(); } catch (_) {} }
  try { (osc as any).stop(stopAt); } catch (e) {}
  return [osc, gain];
}

export default { playPulse };
