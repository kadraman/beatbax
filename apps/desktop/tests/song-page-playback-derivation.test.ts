/**
 * Spec 139 T020/T040: verify the song-page playback derivation against real
 * parsed songs (the app-core suite mocks the engine; this suite does not).
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { createSongPagePlaybackDeriver } from '@beatbax/app-core/editor/song-page-playback';

function deriveFor(source: string) {
  const ast = parse(source);
  const song = resolveSong(ast);
  return createSongPagePlaybackDeriver(source, song, ast);
}

describe('song-page playback derivation — real songs (spec 139 T020)', () => {
  it('maps every step of songs/features/multi_form_demo.bax to the bound form', () => {
    const source = readFileSync(
      path.resolve(__dirname, '../../../songs/features/multi_form_demo.bax'),
      'utf8',
    );
    const derive = deriveFor(source);
    // form main = intro, verse, chorus, verse, bridge — 4 steps per section.
    const expected: Array<[number, string, number, string]> = [
      [0, 'intro', 0, 'intro_mel'],
      [4, 'verse', 1, 'verse_mel'],
      [8, 'chorus', 2, 'chorus_mel'],
      [12, 'verse', 3, 'verse_mel'],
      [16, 'bridge', 4, 'bridge_mel'],
    ];
    for (const [step, sectionName, formEntryIndex, chip] of expected) {
      const state = derive(step);
      expect(state?.sectionName).toBe(sectionName);
      expect(state?.formEntryIndex).toBe(formEntryIndex);
      expect(state?.channelPatterns[1]).toBe(chip);
      expect(state?.channelPatterns[4]).toBe(chip.replace('_mel', '_perc'));
    }
    // The second verse maps to form entry 3 — not the first-occurrence item
    // index 1 stamped on the events fallback path (T002 decision).
    expect(derive(12)?.formEntryIndex).toBe(3);
    expect(derive(20)).toBeNull();
  });

  it('maps consecutive repeats (form main = verse, verse, chorus) to distinct entries', () => {
    const source = [
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1',
      'pat a = C4 E4 G4 C5',
      'pat b = D4 F4 A4 D5',
      'section verse {',
      '  mel = a',
      '}',
      'section chorus {',
      '  mel = b',
      '}',
      'form main = verse, verse, chorus',
      'channel 1 => inst lead role mel form main',
      'play',
      '',
    ].join('\n');
    const derive = deriveFor(source);
    expect(derive(0)).toMatchObject({ sectionName: 'verse', formEntryIndex: 0, channelPatterns: { 1: 'a' } });
    expect(derive(4)).toMatchObject({ sectionName: 'verse', formEntryIndex: 1, channelPatterns: { 1: 'a' } });
    expect(derive(8)).toMatchObject({ sectionName: 'chorus', formEntryIndex: 2, channelPatterns: { 1: 'b' } });
    expect(derive(12)).toBeNull();
  });

  it('names chips by the rendered role item: seq name for seq roles, pat name for direct-pat roles', () => {
    const source = [
      'chip gameboy',
      'bpm 120',
      'inst lead type=pulse1',
      'pat a = C4 E4 G4 C5',
      'pat b = D4 F4 A4 D5',
      'pat c = E4 G4 B4 E5',
      'seq verse_mel = a b',
      'section verse {',
      '  mel = verse_mel',
      '}',
      'section chorus {',
      '  mel = c',
      '}',
      'form main = verse, chorus, verse',
      'channel 1 => inst lead role mel form main',
      'play',
      '',
    ].join('\n');
    const derive = deriveFor(source);
    // Seq-backed role: one chip (verse_mel) across the whole 8-step window.
    expect(derive(0)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(4)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(0)?.formEntryIndex).toBe(0);
    expect(derive(4)?.formEntryIndex).toBe(0);
    // Direct-pat role: chip is the pattern name, not the generated wrapper.
    expect(derive(8)?.channelPatterns[1]).toBe('c');
    expect(derive(8)?.formEntryIndex).toBe(1);
    expect(derive(12)?.channelPatterns[1]).toBe('verse_mel');
    expect(derive(12)?.formEntryIndex).toBe(2);
  });

  it('returns null for a classic seq song', () => {
    const source = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq main = a',
      'channel 1 => seq main',
      'play',
      '',
    ].join('\n');
    expect(deriveFor(source)(0)).toBeNull();
  });

  it('maps sounding occurrences and instruments on songs/nes/iron_keep.bax (spec 139 amendment)', () => {
    const source = readFileSync(
      path.resolve(__dirname, '../../../songs/nes/iron_keep.bax'),
      'utf8',
    );
    const derive = deriveFor(source);
    // Whole-song chip list for channel 1 (form main = theme_a, theme_b,
    // bridge, reprise; 4 patterns each): indices 0-3 theme_a, 4-7 theme_b,
    // 8-11 bridge, 12-15 reprise.
    expect(derive(0)?.channelPatterns[1]).toBe('mel_a1');
    expect(derive(0)?.channelPatternIndex[1]).toBe(0);
    expect(derive(0)?.channelInstruments[1]).toBe('lead');
    // Second occurrence of the master pattern mel_a1 — same name, index 2.
    expect(derive(32)?.channelPatterns[1]).toBe('mel_a1');
    expect(derive(32)?.channelPatternIndex[1]).toBe(2);
    expect(derive(16)?.channelPatternIndex[1]).toBe(1);
    // Bridge: :inst(lead_vib) / :inst(chord_hi) transforms override the
    // channel defaults while the bridge plays.
    expect(derive(128)?.sectionName).toBe('bridge');
    expect(derive(128)?.channelPatternIndex[1]).toBe(8);
    expect(derive(128)?.channelInstruments[1]).toBe('lead_vib');
    expect(derive(128)?.channelInstruments[2]).toBe('chord_hi');
    expect(derive(144)?.channelPatternIndex[1]).toBe(9);
    // Reprise: back to the channel defaults, indices continue past bridge.
    expect(derive(192)?.sectionName).toBe('reprise');
    expect(derive(192)?.channelPatternIndex[1]).toBe(12);
    expect(derive(192)?.channelInstruments[1]).toBe('lead');
    expect(derive(192)?.channelInstruments[2]).toBe('chord');
  });
});
