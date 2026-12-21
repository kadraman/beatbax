/**
 * @jest-environment jsdom
 */
import { TransportControls } from '../src/playback/transport-controls';
import type { PlaybackManager } from '../src/playback/playback-manager';
import type { EventBus } from '../src/utils/event-bus';

function makeHarness(merged: boolean) {
  const listeners = new Map<string, Array<(data?: unknown) => void>>();
  const eventBus = {
    on: (name: string, cb: (data?: unknown) => void) => {
      const list = listeners.get(name) ?? [];
      list.push(cb);
      listeners.set(name, list);
      return () => {};
    },
    emit: (name: string, data?: unknown) => {
      for (const cb of listeners.get(name) ?? []) cb(data);
    },
  } as unknown as EventBus;

  const playbackManager = {
    play: jest.fn(async () => {}),
    pause: jest.fn(async () => {}),
    resume: jest.fn(async () => {}),
    stop: jest.fn(() => {}),
    isPlaying: jest.fn(() => false),
  } as unknown as PlaybackManager;

  const play = document.createElement('button');
  const pause = document.createElement('button');
  const stop = document.createElement('button');
  const apply = document.createElement('button');
  document.body.append(play, pause, stop, apply);

  const controls = new TransportControls(
    {
      playButton: play,
      pauseButton: merged ? pause : pause,
      stopButton: stop,
      applyButton: apply,
      enableKeyboardShortcuts: false,
      ...(merged ? { mergedPlayPause: true } : {}),
    },
    playbackManager,
    eventBus,
    () => 'bpm 120\n',
  );

  const emit = (name: string) => {
    for (const cb of listeners.get(name) ?? []) cb(undefined);
  };
  return { controls, eventBus, emit, playbackManager, play, pause, stop, apply };
}

describe('TransportControls mergedPlayPause', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('single button reflects state via aria-label and data-transport-state', () => {
    const { controls, emit, play } = makeHarness(true);
    expect(play.getAttribute('aria-label')).toBe('Play');
    expect(play.dataset.transportState).toBe('stopped');
    expect(play.disabled).toBe(false);

    emit('playback:started');
    expect(play.getAttribute('aria-label')).toBe('Pause');
    expect(play.dataset.transportState).toBe('playing');

    emit('playback:paused');
    expect(play.getAttribute('aria-label')).toBe('Resume');
    expect(play.dataset.transportState).toBe('paused');

    emit('playback:stopped');
    expect(play.getAttribute('aria-label')).toBe('Play');
    expect(play.dataset.transportState).toBe('stopped');
    controls.dispose();
  });

  const userClick = (el: HTMLElement) => {
    // jsdom: isTrusted is always false for synthetic events, so simulate a
    // real mouse click with detail = 1 (programmatic .click() has detail 0).
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  };

  test('user click toggles play/pause/resume on the single button', async () => {
    const { controls, emit, playbackManager, play } = makeHarness(true);

    userClick(play); // stopped → play
    await Promise.resolve();
    expect(playbackManager.play).toHaveBeenCalledTimes(1);

    emit('playback:started');
    userClick(play); // playing → pause
    await Promise.resolve();
    expect(playbackManager.pause).toHaveBeenCalledTimes(1);

    emit('playback:paused');
    userClick(play); // paused → resume
    await Promise.resolve();
    expect(playbackManager.resume).toHaveBeenCalledTimes(1);
    controls.dispose();
  });

  test('programmatic play click while playing does not pause (regression: auto-play/menu re-click)', async () => {
    const { controls, emit, playbackManager, play, pause } = makeHarness(true);
    userClick(play);
    await Promise.resolve();
    emit('playback:started');
    // programmatic .click() (isTrusted=false): menu Play / F5 / auto-play
    play.click();
    await Promise.resolve();
    expect(playbackManager.play).toHaveBeenCalledTimes(1);
    expect(playbackManager.pause).not.toHaveBeenCalled();
    // programmatic pause via the detached pause proxy still pauses
    pause.click();
    await Promise.resolve();
    expect(playbackManager.pause).toHaveBeenCalledTimes(1);
    controls.dispose();
  });

  test('hasErrors disables the merged button only when stopped', () => {
    const { controls, emit, play } = makeHarness(true);
    controls.setHasErrors(true);
    expect(play.disabled).toBe(true);
    emit('playback:started');
    expect(play.disabled).toBe(false);
    controls.setHasErrors(false);
    controls.dispose();
  });

  test('two-button mode is unchanged when mergedPlayPause is not set', () => {
    const { controls, emit, play, pause } = makeHarness(false);
    expect(play.textContent).toBe('▶ Play');
    expect(pause.disabled).toBe(true);
    emit('playback:started');
    expect(play.disabled).toBe(true);
    expect(pause.disabled).toBe(false);
    expect(pause.textContent).toBe('⏸ Pause');
    controls.dispose();
  });
});
