/** @jest-environment node */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { convertMidiToBax, parseImportConfig, resolveConvertOptions } from '@beatbax/engine/import';
import { runMidiImport } from '../../cli/src/import-midi';
import {
  buildMidiConvertArgs, companionConfigName, nextRememberedValues, resolveMidiDialogFields,
  type MidiDialogEdits, type RememberedMidiValues,
} from '../src/import/midi-import-options';

describe('MIDI import dialog options', () => {
  it.each([
    ['Song.mid', 'Song.import.json'],
    ['Song.MIDI', 'Song.import.json'],
    ['my.song.mid', 'my.song.import.json'],
    ['Song', 'Song.import.json'],
    ['.song', '.song.import.json'],
  ])('finds the companion name for %s', (name, companion) => {
    expect(companionConfigName(name)).toBe(companion);
  });

  it('only displays engine defaults until a value is set', () => {
    const fields = resolveMidiDialogFields({ userSet: {}, remembered: {} });
    expect(fields.chip).toEqual({ value: undefined, source: 'default' });
    expect(fields.quantize).toEqual({ value: 'nearest', source: 'default' });
    expect(fields.grid).toEqual({ value: '1/16', source: 'default' });
    expect(fields.sectionBars).toEqual({ value: 8, source: 'default' });
    expect(fields.arrangement).toEqual({ value: 'seqs', source: 'default' });
    expect(buildMidiConvertArgs(fields)).toStrictEqual({});
  });

  it('resolves each field independently: user, config, remembered, default', () => {
    const remembered: RememberedMidiValues = {
      chip: 'gameboy', quantize: 'floor', grid: '1/8', arrangement: 'form', annotate: true, strict: true,
    };
    const config = parseImportConfig({
      chip: 'nes', quantize: { mode: 'nearest' }, arrangement: 'beginner', sectionBars: 4, title: 'From file', annotate: true, strict: true,
    });
    const userSet: MidiDialogEdits = { sectionBars: 0, annotate: false, title: '' };
    const fields = resolveMidiDialogFields({ userSet, config, remembered });
    expect(fields).toEqual({
      chip: { value: 'nes', source: 'config' },
      quantize: { value: 'nearest', source: 'config' },
      grid: { value: '1/8', source: 'remembered' },
      arrangement: { value: 'beginner', source: 'config' },
      sectionBars: { value: 0, source: 'user' },
      title: { value: '', source: 'user' },
      strict: { value: true, source: 'remembered' },
      annotate: { value: false, source: 'user' },
    });
    expect(buildMidiConvertArgs(fields, config)).toStrictEqual({
      config, grid: '1/8', sectionBars: 0, title: '', strict: true, annotate: false,
    });
    expect(resolveConvertOptions(buildMidiConvertArgs(fields, config))).toMatchObject({
      chip: 'nes', arrangement: 'beginner', sectionBars: 0, annotate: false, quantize: { mode: 'nearest', grid: '1/8' },
    });

    const cleared = resolveMidiDialogFields({ userSet, remembered });
    expect(cleared.chip).toEqual({ value: 'gameboy', source: 'remembered' });
    expect(cleared.quantize).toEqual({ value: 'floor', source: 'remembered' });
    expect(cleared.sectionBars).toEqual({ value: 0, source: 'user' });
    const replaced = resolveMidiDialogFields({ userSet: { chip: 'gameboy' }, remembered, config: parseImportConfig({ chip: 'nes' }) });
    expect(replaced.chip).toEqual({ value: 'gameboy', source: 'user' });
    expect(replaced.quantize).toEqual({ value: 'floor', source: 'remembered' });
    expect(replaced.title).toEqual({ value: undefined, source: 'default' });
  });

  it('remembers only explicit edits other than title', () => {
    const remembered = nextRememberedValues({ grid: '1/32' }, { quantize: 'floor', title: 'First import' });
    expect(remembered).toEqual({ grid: '1/32', quantize: 'floor' });
    const fields = resolveMidiDialogFields({ userSet: {}, remembered, config: parseImportConfig({ chip: 'nes' }) });
    expect(fields.chip.source).toBe('config');
    expect(nextRememberedValues(remembered, {})).toEqual({ grid: '1/32', quantize: 'floor' });
  });

  it('produces the same bytes as the CLI for the configured NES fixture', () => {
    const midi = resolve(__dirname, '../../engine/tests/fixtures/midi/f03-nes-kit.mid');
    const configPath = midi.replace(/\.mid$/, '.import.json');
    const config = parseImportConfig(JSON.parse(readFileSync(configPath, 'utf8')));
    const dir = mkdtempSync(join(tmpdir(), 'beatbax-midi-parity-'));
    const output = join(dir, 'cli.bax');
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const stderr = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      runMidiImport(midi, output, { chip: 'nes', config: configPath }, (message) => { throw new Error(message); });
      const fields = resolveMidiDialogFields({ userSet: {}, remembered: {}, config });
      const options = resolveConvertOptions(buildMidiConvertArgs(fields, config));
      const result = convertMidiToBax(readFileSync(midi), options, 'f03-nes-kit.mid');
      expect(Buffer.from(result.source)).toEqual(readFileSync(output));
    } finally {
      log.mockRestore();
      stderr.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
