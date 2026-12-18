/**
 * FR-012 (spec 118, T035): looped playback driven by `passSourceProvider`
 * re-resolves the source at every pass boundary, independent of transport
 * Live, so edits are heard on the next pass at the latest and the loop never
 * drops. With no provider, loop ranges keep repeating inside the engine
 * (covered by playback-range.test.ts).
 */

import { Player } from '@beatbax/engine/audio/playback';
import { PlaybackManager } from '../src/playback/playback-manager';
import { EventBus } from '../src/utils/event-bus';

// Keep the originating source on the AST so tests can see which source a pass
// was built from. 'BROKEN' simulates a mid-edit parse failure.
jest.mock('@beatbax/engine/parser', () => ({
  parse: jest.fn((source?: string) => {
    if (typeof source === 'string' && source.includes('BROKEN')) {
      throw new Error('Parse error: simulated mid-edit failure');
    }
    const channels = typeof source === 'string' && source.includes('channel 1')
      ? [{
          id: 1,
          defaultInstrument: 'lead',
          events: Array.from({ length: 16 }, () => ({ type: 'note', token: 'C4', sourcePattern: 'a', sourceSequence: 's' })),
        }]
      : [];
    return {
      pats: { a: ['C4', 'C4', 'C4', 'C4'] },
      patsOrder: ['a'],
      insts: {},
      seqs: { s: ['a', 'a', 'a', 'a'] },
      channels,
      bpm: 120,
      chip: 'gameboy',
      play: typeof source === 'string' && source.includes('repeat') ? { repeat: true } : undefined,
      _source: source,
    };
  }),
}));

jest.mock('@beatbax/engine/song', () => ({
  resolveSong: jest.fn((ast: any) => ({ ...ast, channels: ast?.channels ?? [] })),
  resolveImports: jest.fn(async (ast: any) => ast),
}));

const SLICE_V1 = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat a = C4 E4 G4 C5',
  'seq s = a',
  'channel 1 => inst lead seq s',
  'play auto repeat',
].join('\n');

const SLICE_V2 = SLICE_V1.replace('C4 E4 G4 C5', 'C4 E4 G4 D5');

const RANGE_SONG = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat a = C4 C4 C4 C4',
  'seq s = a a a a',
  'channel 1 => inst lead seq s',
  'play',
].join('\n');

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('PlaybackManager per-pass re-resolve (FR-012, spec 118)', () => {
  let eventBus: EventBus;
  let manager: PlaybackManager;
  let playASTSpy: jest.SpyInstance;
  let stopSpy: jest.SpyInstance;
  let playedAst: any;
  let playedOptions: any;

  beforeEach(() => {
    const MockAudioContext = jest.fn().mockImplementation(() => ({}));
    (globalThis as any).AudioContext = MockAudioContext;
    (window as any).AudioContext = MockAudioContext;
    playedAst = null;
    playedOptions = undefined;
    playASTSpy = jest.spyOn(Player.prototype, 'playAST').mockImplementation(async (ast: any, options?: any) => {
      playedAst = ast;
      playedOptions = options;
    });
    stopSpy = jest.spyOn(Player.prototype, 'stop').mockImplementation(() => {});
    eventBus = new EventBus();
    manager = new PlaybackManager(eventBus);
  });

  afterEach(() => {
    manager.stop();
    jest.restoreAllMocks();
    eventBus.clear();
  });

  it('re-resolves a looping slice each pass with transport Live off, without stopping the loop', async () => {
    let current: string | null = SLICE_V1;
    const provider = jest.fn(() => current);

    await manager.play(SLICE_V1, { ephemeral: true, passSourceProvider: provider });

    // Transport loop is off (Live off) — the provider alone drives the passes.
    expect(manager.getLoop()).toBe(false);
    expect(playedAst._source).toBe(SLICE_V1);
    // The engine gets a one-shot AST; the manager re-arms every pass.
    expect(playedAst.play.repeat).toBe(false);

    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    // Edit the source while the loop is playing, then let the pass end.
    current = SLICE_V2;
    player.onComplete!();
    await flush();

    expect(provider).toHaveBeenCalled();
    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    // The edit is heard on the next pass at the latest.
    expect(playedAst._source).toBe(SLICE_V2);
    expect(playedAst.play.repeat).toBe(false);
    // The loop never stopped.
    expect(manager.isPlaying()).toBe(true);
  });

  it('falls back to the last good pass when the edited source fails to parse, then recovers', async () => {
    let current: string | null = SLICE_V1;
    const provider = jest.fn(() => current);

    await manager.play(SLICE_V1, { ephemeral: true, passSourceProvider: provider });
    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    current = 'BROKEN mid-edit source';
    player.onComplete!();
    await flush();

    // Parse failed: the previous pass replays and the loop keeps going.
    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    expect(playedAst._source).toBe(SLICE_V1);
    expect(manager.isPlaying()).toBe(true);

    // A later valid edit is picked up on the following pass.
    current = SLICE_V2;
    player.onComplete!();
    await flush();

    expect(playedAst._source).toBe(SLICE_V2);
    expect(manager.isPlaying()).toBe(true);
  });

  it('returns null from the provider by replaying the last good pass', async () => {
    let current: string | null = SLICE_V1;
    const provider = jest.fn(() => current);

    await manager.play(SLICE_V1, { ephemeral: true, passSourceProvider: provider });
    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    current = null; // provider declines (e.g. focus was lost mid-pass)
    player.onComplete!();
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    expect(playedAst._source).toBe(SLICE_V1);
    expect(manager.isPlaying()).toBe(true);
  });

  it('re-slices a loop range from the edited document on every pass', async () => {
    let current: string | null = RANGE_SONG;
    const provider = jest.fn(() => current);

    await manager.playRange(RANGE_SONG, { startStep: 4, endStep: 8, loop: true }, { passSourceProvider: provider });

    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: true });
    expect(playedAst.play.repeat).toBe(false); // manager-driven, not engine repeat
    expect(playedOptions).toEqual({ lengthSteps: 4 });
    expect(playedAst.channels[0].events).toHaveLength(4);

    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    current = RANGE_SONG + '\n# edited while looping\n';
    player.onComplete!();
    await flush();

    expect(provider).toHaveBeenCalled();
    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    expect(playedAst._source).toBe(current);
    expect(playedAst.channels[0].events).toHaveLength(4);
    expect(playedOptions).toEqual({ lengthSteps: 4 });
    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: true });
    expect(manager.isPlaying()).toBe(true);
  });

  it('Stop during an in-flight pass rebuild does not sound another pass', async () => {
    const provider = jest.fn(() => SLICE_V1);
    await manager.play(SLICE_V1, { ephemeral: true, passSourceProvider: provider });
    const player = manager.getPlayer() as any;
    expect(playASTSpy.mock.calls.length).toBe(1);

    // A pass ends and Stop lands while the rebuild is still scheduling.
    player.onComplete!();
    manager.stop();
    await flush();

    // The rebuild attempted one more pass (playAST #2) and Stop undid it with a
    // second player.stop() — without the undo there would be only one stop call.
    expect(playASTSpy.mock.calls.length).toBe(2);
    expect(stopSpy.mock.calls.length).toBe(2);
    expect(manager.isPlaying()).toBe(false);

    // No further passes happen after Stop.
    player.onComplete?.();
    await flush();
    expect(playASTSpy.mock.calls.length).toBe(2);
  });

  it('does not rebuild passes when the play is not looped', async () => {
    let current: string | null = SLICE_V1.replace('play auto repeat', 'play');
    const provider = jest.fn(() => current);

    await manager.play(current, { ephemeral: true, passSourceProvider: provider });
    const player = manager.getPlayer() as any;

    current = SLICE_V2;
    player.onComplete!();
    await flush();

    expect(provider).not.toHaveBeenCalled();
    expect(manager.isPlaying()).toBe(false);
  });

  it('one-shot ephemeral range play stops at the window end even in a play repeat song', async () => {
    // SLICE_V1 has `play auto repeat` — a one-shot slice ("All channels",
    // non-loop) must still stop when its window ends, not restart the song.
    await manager.play(SLICE_V1, {
      ephemeral: true,
      range: { startStep: 4, endStep: 8, loop: false, snap: 'step' },
    });
    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: false });
    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    player.onComplete!();
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesBefore);
    expect(manager.isPlaying()).toBe(false);
  });

  it('ephemeral play with transport loop on and no passSourceProvider still loops on completion', async () => {
    // Regression: the ephemeral one-shot guard must not suppress the explicit
    // transport loop — only the implicit range/song-repeat continuation is
    // excluded for ephemeral plays. RANGE_SONG has no `play repeat`, so only
    // `_loop` can drive the restart.
    manager.setLoop(true);
    await manager.play(RANGE_SONG, { ephemeral: true });
    expect(manager.getLoop()).toBe(true);
    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    player.onComplete!();
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    expect(manager.isPlaying()).toBe(true);
  });

  it('ephemeral non-loop range with transport loop on repeats the preview window, not the whole song', async () => {
    // Regression (review finding): with no passSourceProvider, an ephemeral range
    // play + transport loop used to clear the range and restart the whole
    // resolved song on every pass.
    manager.setLoop(true);
    await manager.play(RANGE_SONG, {
      ephemeral: true,
      range: { startStep: 4, endStep: 8, loop: false, snap: 'step' },
    });
    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: false });
    expect(playedAst.channels[0].events).toHaveLength(4); // sliced to the window

    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    player.onComplete!();
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    // The range is retained and the replay is still the sliced window…
    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: false });
    expect(playedAst.channels[0].events).toHaveLength(4);
    expect(manager.isPlaying()).toBe(true);

    // …and again on the next pass.
    player.onComplete!();
    await flush();
    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 2);
    expect(manager.getActiveRange()).toEqual({ startStep: 4, endStep: 8, loop: false });
    expect(playedAst.channels[0].events).toHaveLength(4);
  });

  it('non-ephemeral range play in a play repeat song still continues as whole-song playback', async () => {
    await manager.play(SLICE_V1, { range: { startStep: 4, endStep: 8, loop: false, snap: 'step' } });
    const player = manager.getPlayer() as any;
    const passesBefore = playASTSpy.mock.calls.length;

    player.onComplete!();
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesBefore + 1);
    expect(manager.isPlaying()).toBe(true);
  });
});
