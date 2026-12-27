import { playNoise } from '../../src/chips/gameboy/noise';
import { playWavetable } from '../../src/chips/gameboy/wave';
import { playPulse } from '../../src/chips/gameboy/pulse';

/**
 * Simulates a WebAudio AudioParam with late-scheduling clamping (issue #307).
 *
 * When events are scheduled at a time before currentTime, WebAudio clamps them
 * to currentTime. If setValueCurveAtTime is clamped to currentTime and a subsequent
 * setValueAtTime is also clamped to currentTime, the setValueAtTime lands inside
 * the curve window and throws NotSupportedError.
 */
function makeClampingAudioParam(currentTime: number) {
  const events: { type: string; time: number; duration?: number }[] = [];
  const clamp = (t: number) => Math.max(t, currentTime);

  const param = {
    value: 1,
    setValueAtTime: jest.fn((_v: number, time: number) => {
      const t = clamp(time);
      for (const e of events) {
        if (e.type === 'curve' && t >= e.time && t < e.time + (e.duration ?? 0)) {
          throw new DOMException(
            `setValueAtTime(${t}) overlaps setValueCurveAtTime(..., ${e.time}, ${e.duration})`,
            'NotSupportedError',
          );
        }
      }
      events.push({ type: 'setValueAtTime', time: t });
    }),
    setValueCurveAtTime: jest.fn((_curve: Float32Array, time: number, duration: number) => {
      const t = clamp(time);
      // Also check: does this curve overlap an existing setValueAtTime?
      for (const e of events) {
        if (e.type === 'setValueAtTime' && e.time >= t && e.time < t + duration) {
          throw new DOMException(
            `setValueCurveAtTime overlaps setValueAtTime`,
            'NotSupportedError',
          );
        }
      }
      events.push({ type: 'curve', time: t, duration });
    }),
    linearRampToValueAtTime: jest.fn((_v: number, time: number) => {
      events.push({ type: 'linearRamp', time: clamp(time) });
    }),
    exponentialRampToValueAtTime: jest.fn(),
    setTargetAtTime: jest.fn(),
    cancelScheduledValues: jest.fn((time: number) => {
      const t = clamp(time);
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].time >= t) events.splice(i, 1);
      }
    }),
    __events: events,
  };
  return param;
}

function makeCtx(gainParam: any, currentTime: number) {
  const ctx: any = {
    sampleRate: 44100,
    currentTime,
    destination: {},
    createBuffer: jest.fn((_ch: number, len: number) => ({
      getChannelData: jest.fn(() => new Float32Array(len)),
    })),
    createBufferSource: jest.fn(() => ({
      buffer: null,
      loop: false,
      playbackRate: { value: 1, setValueAtTime: jest.fn() },
      connect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
    })),
    createGain: jest.fn(() => ({
      gain: gainParam,
      connect: jest.fn(),
    })),
    createOscillator: jest.fn(() => ({
      setPeriodicWave: jest.fn(),
      frequency: makeClampingAudioParam(currentTime),
      connect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
    })),
    createPeriodicWave: jest.fn(() => ({})),
    createConstantSource: jest.fn(() => ({
      offset: makeClampingAudioParam(currentTime),
      connect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
    })),
  };
  return ctx;
}

describe('GB AudioParam overlap guard (issue #307)', () => {
  // currentTime=0.1 means any event scheduled at start=0 gets clamped to 0.1.
  // The curve [0.1, 0.1+curveDuration) and setValueAtTime at clamped 0.1 overlap.
  const LATE_CURRENT_TIME = 0.1;

  test('playNoise does not throw when late scheduling causes curve overlap', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    // start=0 is in the past relative to currentTime=0.1 → clamping triggers.
    const inst = { env: 'gb:12,down,1' };
    expect(() => playNoise(ctx, 0, 0.2, inst)).not.toThrow();
  });

  test('playWavetable does not throw when late scheduling causes curve overlap', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    const inst = { env: 'gb:12,down,1' };
    const table = new Array(32).fill(8);
    expect(() => playWavetable(ctx, 440, table, 0, 0.2, inst)).not.toThrow();
  });

  test('playPulse (bakeProgram path) does not throw on curve overlap', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    const inst = {
      env: 'gb:12,down,1',
      vol_env: '0:12 1:10 2:8 3:6',
    };
    expect(() => playPulse(ctx, 440, 0.5, 0, 0.2, inst)).not.toThrow();
  });

  test('playNoise catch fallback cancels the curve before re-scheduling', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    const inst = { env: 'gb:12,down,1' };
    playNoise(ctx, 0, 0.2, inst);

    expect(gainParam.cancelScheduledValues).toHaveBeenCalled();
  });

  test('playWavetable catch fallback cancels the curve before re-scheduling', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    const inst = { env: 'gb:12,down,1' };
    const table = new Array(32).fill(8);
    playWavetable(ctx, 440, table, 0, 0.2, inst);

    expect(gainParam.cancelScheduledValues).toHaveBeenCalled();
  });

  test('playNoise does not throw even when cancelScheduledValues also fails', () => {
    const gainParam = makeClampingAudioParam(LATE_CURRENT_TIME);
    // Make cancelScheduledValues throw too — the guard must still hold.
    gainParam.cancelScheduledValues.mockImplementation(() => {
      throw new DOMException('cancel failed', 'InvalidStateError');
    });
    const ctx = makeCtx(gainParam, LATE_CURRENT_TIME);

    const inst = { env: 'gb:12,down,1' };
    expect(() => playNoise(ctx, 0, 0.2, inst)).not.toThrow();
  });
});
