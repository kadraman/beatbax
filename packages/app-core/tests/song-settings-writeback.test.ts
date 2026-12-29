import {
  setChipRegionDirective,
  setScaleDirective,
  setStepsPerBarDirective,
  setVolumeDirective,
} from '../src/editor/song-settings-writeback';

describe('song-settings-writeback (spec 132)', () => {
  // ── stepsPerBar ──

  it('replaces an existing stepsPerBar value in place', () => {
    const src = 'chip gameboy\nstepsPerBar 4\nbpm 120\n';
    const res = setStepsPerBarDirective(src, 3);
    expect(res.ok).toBe(true);
    expect(res.nextSource).toBe('chip gameboy\nstepsPerBar 3\nbpm 120\n');
  });

  it('preserves indent and trailing comments on stepsPerBar', () => {
    const src = 'chip gameboy\n  stepsPerBar 4 # grouping\n';
    const res = setStepsPerBarDirective(src, 6);
    expect(res.nextSource).toBe('chip gameboy\n  stepsPerBar 6 # grouping\n');
  });

  it('updates the deprecated time alias in place, keeping its keyword', () => {
    const src = 'chip gameboy\ntime 3\n';
    const res = setStepsPerBarDirective(src, 5);
    expect(res.nextSource).toBe('chip gameboy\ntime 5\n');
  });

  it('prefers a stepsPerBar line over a time alias when both exist', () => {
    const src = 'chip gameboy\nstepsPerBar 4\ntime 3\n';
    const res = setStepsPerBarDirective(src, 6);
    expect(res.nextSource).toBe('chip gameboy\nstepsPerBar 6\ntime 3\n');
  });

  it('inserts stepsPerBar into the header block when absent', () => {
    const src = '# tune\nchip gameboy\nbpm 120\n\ninst lead type=pulse1\n';
    const res = setStepsPerBarDirective(src, 4);
    expect(res.nextSource).toBe('# tune\nchip gameboy\nbpm 120\nstepsPerBar 4\n\ninst lead type=pulse1\n');
  });

  it('is a no-op when the value is unchanged', () => {
    const src = 'chip gameboy\nstepsPerBar 4\n';
    const res = setStepsPerBarDirective(src, 4);
    expect(res.nextSource).toBe(src);
  });

  it('rejects non-positive or non-integer stepsPerBar', () => {
    expect(setStepsPerBarDirective('chip gameboy\n', 0).ok).toBe(false);
    expect(setStepsPerBarDirective('chip gameboy\n', 2.5).ok).toBe(false);
  });

  it('handles CRLF sources', () => {
    const src = 'chip gameboy\r\nstepsPerBar 4\r\n';
    const res = setStepsPerBarDirective(src, 3);
    expect(res.nextSource).toBe('chip gameboy\r\nstepsPerBar 3\r\n');
  });

  // ── scale ──

  it('replaces an existing scale directive', () => {
    const src = 'chip gameboy\nscale C major\n';
    const res = setScaleDirective(src, { root: 'D', mode: 'minor', enforcement: 'warn' });
    expect(res.nextSource).toBe('chip gameboy\nscale D minor\n');
  });

  it('writes error/off enforcement explicitly and omits warn', () => {
    const src = 'chip gameboy\nscale C major error\n';
    expect(setScaleDirective(src, { root: 'C', mode: 'major', enforcement: 'off' }).nextSource)
      .toBe('chip gameboy\nscale C major off\n');
    expect(setScaleDirective(src, { root: 'C', mode: 'major', enforcement: 'warn' }).nextSource)
      .toBe('chip gameboy\nscale C major\n');
  });

  it('preserves trailing comments on scale lines', () => {
    const src = 'chip gameboy\nscale C major # diatonic\n';
    const res = setScaleDirective(src, { root: 'A', mode: 'minor', enforcement: 'error' });
    expect(res.nextSource).toBe('chip gameboy\nscale A minor error # diatonic\n');
  });

  it('inserts a scale directive into the header block when absent', () => {
    const src = 'chip gameboy\nbpm 120\ninst lead type=pulse1\n';
    const res = setScaleDirective(src, { root: 'F#', mode: 'dorian', enforcement: 'warn' });
    expect(res.nextSource).toBe('chip gameboy\nbpm 120\nscale F# dorian\ninst lead type=pulse1\n');
  });

  it('rejects invalid scale roots, modes, and enforcement', () => {
    const src = 'chip gameboy\nscale C major\n';
    expect(setScaleDirective(src, { root: 'H', mode: 'major', enforcement: 'warn' }).ok).toBe(false);
    expect(setScaleDirective(src, { root: 'C', mode: 'not a mode', enforcement: 'warn' }).ok).toBe(false);
    expect(setScaleDirective(src, { root: 'C', mode: 'major', enforcement: 'loud' as never }).ok).toBe(false);
  });

  // ── chip region ──

  it('adds a region to a bare chip line', () => {
    const src = 'chip nes\nbpm 120\n';
    const res = setChipRegionDirective(src, 'pal');
    expect(res.nextSource).toBe('chip nes pal\nbpm 120\n');
  });

  it('replaces an existing region, preserving chip name and comment', () => {
    const src = 'chip sms ntsc # region\n';
    const res = setChipRegionDirective(src, 'pal');
    expect(res.nextSource).toBe('chip sms pal # region\n');
  });

  it('is a no-op when the region is unchanged', () => {
    const src = 'chip nes pal\n';
    expect(setChipRegionDirective(src, 'pal').nextSource).toBe(src);
  });

  it('fails when there is no chip directive', () => {
    const res = setChipRegionDirective('bpm 120\n', 'pal');
    expect(res.ok).toBe(false);
    expect(res.nextSource).toBe('bpm 120\n');
  });

  it('rejects regions other than ntsc/pal', () => {
    expect(setChipRegionDirective('chip nes\n', 'ntsc-j' as never).ok).toBe(false);
  });

  // ── volume ──

  it('replaces an existing volume value', () => {
    const src = 'chip gameboy\nvolume 1\n';
    const res = setVolumeDirective(src, 0.5);
    expect(res.nextSource).toBe('chip gameboy\nvolume 0.5\n');
  });

  it('inserts volume into the header block when absent', () => {
    const src = 'chip gameboy\nbpm 120\ninst lead type=pulse1\n';
    const res = setVolumeDirective(src, 0.75);
    expect(res.nextSource).toBe('chip gameboy\nbpm 120\nvolume 0.75\ninst lead type=pulse1\n');
  });

  it('clamps to 0..1 and rounds to two decimals', () => {
    const src = 'chip gameboy\nvolume 1\n';
    expect(setVolumeDirective(src, 1.4).nextSource).toBe('chip gameboy\nvolume 1\n');
    expect(setVolumeDirective(src, -0.2).nextSource).toBe('chip gameboy\nvolume 0\n');
    expect(setVolumeDirective(src, 0.333).nextSource).toBe('chip gameboy\nvolume 0.33\n');
  });

  it('preserves trailing comments on volume lines', () => {
    const src = 'chip gameboy\nvolume 0.5 # half\n';
    expect(setVolumeDirective(src, 0.25).nextSource).toBe('chip gameboy\nvolume 0.25 # half\n');
  });

  it('is a no-op when the volume is unchanged', () => {
    const src = 'chip gameboy\nvolume 0.5\n';
    expect(setVolumeDirective(src, 0.5).nextSource).toBe(src);
  });

  it('rejects non-finite volumes', () => {
    expect(setVolumeDirective('chip gameboy\n', NaN).ok).toBe(false);
  });

  // ── multiline metadata exclusion (review finding 1) ──

  it('does not match directive-like lines inside multiline song descriptions', () => {
    const src = 'song description """\nvolume 0.5\nsome text\n"""\nvolume 0.8\n';
    const res = setVolumeDirective(src, 0.3);
    expect(res.ok).toBe(true);
    // The volume inside the description must be unchanged; the real
    // volume directive is updated.
    expect(res.nextSource).toBe('song description """\nvolume 0.5\nsome text\n"""\nvolume 0.3\n');
  });

  it('does not match scale-like lines inside multiline song descriptions', () => {
    const src = 'song description """\nscale C major\n"""\nscale D minor\n';
    const res = setScaleDirective(src, { root: 'E', mode: 'dorian', enforcement: 'warn' });
    expect(res.nextSource).toBe('song description """\nscale C major\n"""\nscale E dorian\n');
  });

  it('does not match chip-like lines inside multiline song descriptions', () => {
    const src = 'song description """\nchip nes\n"""\nchip gameboy\n';
    const res = setChipRegionDirective(src, 'pal');
    expect(res.ok).toBe(true);
    expect(res.nextSource).toBe('song description """\nchip nes\n"""\nchip gameboy pal\n');
  });

  it('inserts new directives after multiline song descriptions, not inside them', () => {
    const src = 'song description """\nline one\nline two\n"""\nchip gameboy\ninst lead type=pulse1\n';
    const res = setVolumeDirective(src, 0.75);
    expect(res.nextSource).toBe('song description """\nline one\nline two\n"""\nchip gameboy\nvolume 0.75\ninst lead type=pulse1\n');
  });

  it('inserts new directives after multiline song tags', () => {
    const src = 'song tags """demo\nmetadata"""\nchip gameboy\ninst lead type=pulse1\n';
    const res = setStepsPerBarDirective(src, 4);
    expect(res.nextSource).toBe('song tags """demo\nmetadata"""\nchip gameboy\nstepsPerBar 4\ninst lead type=pulse1\n');
  });

  // ── sharp-root scale comment handling (review finding 2) ──

  it('round-trips sharp-root scales without trailing comments', () => {
    const src = 'chip gameboy\nscale F# major\n';
    const res = setScaleDirective(src, { root: 'D', mode: 'minor', enforcement: 'warn' });
    expect(res.nextSource).toBe('chip gameboy\nscale D minor\n');
  });

  it('round-trips sharp-root scales with trailing comments', () => {
    const src = 'chip gameboy\nscale F# major # upbeat\n';
    const res = setScaleDirective(src, { root: 'D', mode: 'minor', enforcement: 'warn' });
    expect(res.nextSource).toBe('chip gameboy\nscale D minor # upbeat\n');
  });

  it('round-trips flat-root scales with trailing comments', () => {
    const src = 'chip gameboy\nscale Bb major # warm\n';
    const res = setScaleDirective(src, { root: 'F#', mode: 'dorian', enforcement: 'error' });
    expect(res.nextSource).toBe('chip gameboy\nscale F# dorian error # warm\n');
  });

  it('preserves sharp-root scale when only enforcement changes', () => {
    const src = 'chip gameboy\nscale C# minor\n';
    const res = setScaleDirective(src, { root: 'C#', mode: 'minor', enforcement: 'off' });
    expect(res.nextSource).toBe('chip gameboy\nscale C# minor off\n');
  });
});
