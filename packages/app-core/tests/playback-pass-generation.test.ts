/**
 * Pass-generation guard (PR #291 review): a per-pass rebuild that is suspended
 * inside `resolveImports` must not publish its results over a newer playback
 * session. `play()`/`stop()` bump `_passGeneration`; `_replayPassWithFreshSource`
 * may only write `_range`, the cached playable/source and `state.ast` when its
 * generation is still current.
 */

import { Player } from '@beatbax/engine/audio/playback';
import { PlaybackManager } from '../src/playback/playback-manager';
import { EventBus } from '../src/utils/event-bus';

// Keep the originating source on the AST so tests can see which source a pass
// was built from. Sources containing IMPORT carry an import list, which makes
// the rebuild await `resolveImports` (the async point under test).
jest.mock('@beatbax/engine/parser', () => ({
  parse: jest.fn((source?: string) => {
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
      play: { repeat: true },
      imports: typeof source === 'string' && source.includes('IMPORT') ? [{ path: 'other.bax' }] : undefined,
      _source: source,
    };
  }),
}));

jest.mock('@beatbax/engine/song', () => ({
  resolveSong: jest.fn((ast: any) => ({ ...ast, channels: ast?.channels ?? [] })),
  resolveImports: jest.fn(async (ast: any) => ast),
}));

const RANGE_SONG_A = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat a = C4 C4 C4 C4',
  'seq s = a a a a',
  'channel 1 => inst lead seq s',
  'play',
  '# IMPORT',
].join('\n');

// A mid-loop edit of RANGE_SONG_A (still carries the IMPORT marker, so the
// rebuild awaits resolveImports).
const RANGE_SONG_A_EDITED = RANGE_SONG_A.replace('pat a = C4 C4 C4 C4', 'pat a = C4 E4 C4 C4');

const SONG_B = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1 duty=50 env=12,down',
  'pat a = C4 C4 C4 C4',
  'seq s = a a a a',
  'channel 1 => inst lead seq s',
  'play',
].join('\n');

const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('PlaybackManager pass generation (PR #291 review)', () => {
  let eventBus: EventBus;
  let manager: PlaybackManager;
  let playASTSpy: jest.SpyInstance;
  let playedAst: any;

  beforeEach(() => {
    const MockAudioContext = jest.fn().mockImplementation(() => ({}));
    (globalThis as any).AudioContext = MockAudioContext;
    (window as any).AudioContext = MockAudioContext;
    playedAst = null;
    playASTSpy = jest.spyOn(Player.prototype, 'playAST').mockImplementation(async (ast: any) => {
      playedAst = ast;
    });
    jest.spyOn(Player.prototype, 'stop').mockImplementation(() => {});
    eventBus = new EventBus();
    manager = new PlaybackManager(eventBus);
  });

  afterEach(() => {
    manager.stop();
    jest.restoreAllMocks();
    eventBus.clear();
  });

  it('does not let a rebuild suspended in resolveImports overwrite a newer session', async () => {
    const { resolveImports } = jest.requireMock('@beatbax/engine/song') as { resolveImports: jest.Mock };
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => { release = resolve; });
    let calls = 0;
    // The initial play resolves imports immediately; the per-pass rebuild (and
    // any later call) blocks on the gate so we control when it resumes.
    resolveImports.mockImplementation((ast: any) => (++calls === 1 ? Promise.resolve(ast) : gate.then(() => ast)));

    let current: string | null = RANGE_SONG_A;
    const provider = jest.fn(() => current);
    await manager.playRange(RANGE_SONG_A, { startStep: 0, endStep: 8, loop: true }, { passSourceProvider: provider });
    expect(manager.getActiveRange()).toEqual({ startStep: 0, endStep: 8, loop: true });
    expect(resolveImports).toHaveBeenCalledTimes(1);

    const player = manager.getPlayer() as any;
    // The pass ends with an edited source: the rebuild starts and suspends
    // inside resolveImports (the gate blocks every call after the first).
    current = RANGE_SONG_A_EDITED;
    player.onComplete!();
    await flush();
    expect(resolveImports).toHaveBeenCalledTimes(2);
    const passesAtSuspend = playASTSpy.mock.calls.length;

    // A different playback starts while the rebuild is still suspended. This
    // bumps the pass generation, so the suspended rebuild is now obsolete.
    await manager.play(SONG_B, { ephemeral: true });
    expect(manager.isPlaying()).toBe(true);
    expect(manager.getActiveRange()).toBeNull(); // whole-song playback of SONG_B
    const passesOfNewSession = playASTSpy.mock.calls.length;
    expect(playedAst._source).toBe(SONG_B);

    // The obsolete rebuild resumes now. It must not publish its range, cached
    // playable or AST over the new session, and must not sound another pass.
    release(undefined);
    await flush();

    expect(playASTSpy.mock.calls.length).toBe(passesOfNewSession); // no extra pass from the stale rebuild
    expect(playedAst._source).toBe(SONG_B); // still the new session's source
    expect(manager.getActiveRange()).toBeNull(); // the stale range was not written back
    expect(manager.getAST()?._source).toBe(SONG_B); // the stale AST was not published over state.ast
    expect(manager.isPlaying()).toBe(true);
    expect(passesAtSuspend).toBeGreaterThan(0);
  });
});
