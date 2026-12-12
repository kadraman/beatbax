import { KNOB_LENGTH_DETENTS, knobPagesForSelection } from '../src/editor/knob-model';

describe('knob-model', () => {
  test('pulse note pages are NOTE/VIB/ARP/BEND with note-level knobs only', () => {
    const pages = knobPagesForSelection('pulse-note', 'gameboy');
    const ids = pages.map((page) => page.id);
    expect(ids).toEqual(['NOTE', 'VIB', 'ARP', 'BEND']);

    const note = pages.find((page) => page.id === 'NOTE')!;
    // Instrument sound is owned by the Instrument Editor, not the knob bar.
    expect(note.knobs.map((knob) => knob.label)).toEqual(['Pitch', 'Length', 'Pan']);
    expect(note.knobs.every((knob) => knob.target !== 'instrument')).toBe(true);
    // Game Boy pan routes hardware outputs L/C/R.
    expect(note.knobs[2]!.effectId).toBe('gb:pan');
    expect(note.knobs[2]!.detents).toEqual(['L', 'C', 'R']);

    const vib = pages.find((page) => page.id === 'VIB')!;
    expect(vib.knobs.map((knob) => knob.label)).toEqual(['Depth', 'Rate']);

    const arp = pages.find((page) => page.id === 'ARP')!;
    expect(arp.knobs.map((knob) => knob.id)).toEqual(['arp.offsets']); // one offsets param, not three

    const bend = pages.find((page) => page.id === 'BEND')!;
    expect(bend.knobs.map((knob) => knob.id)).toEqual(['bend.semitones']);
  });

  test('non-Game-Boy chips keep the numeric stereo pan effect', () => {
    const pages = knobPagesForSelection('pulse-note', 'genesis');
    const note = pages.find((page) => page.id === 'NOTE')!;
    const pan = note.knobs.find((k) => k.id === 'note.pan')!;
    expect(pan.effectId).toBe('pan');
    expect(pan.detents).toBeUndefined();
  });

  test('noise note NOTE page has no pitch knob', () => {
    const pages = knobPagesForSelection('noise-note', 'gameboy');
    const note = pages.find((page) => page.id === 'NOTE')!;
    expect(note.knobs.map((knob) => knob.label)).toEqual(['Length', 'Pan']);
  });

  test('instrument selections have no knob pages — the Instrument Editor owns sound', () => {
    expect(knobPagesForSelection('pulse-note', 'gameboy').every((p) => p.id !== 'SOUND' && p.id !== 'SWEEP')).toBe(true);
  });

  test('length knobs detent at whole steps 1..64 across the full turn', () => {
    for (const kind of ['pulse-note', 'noise-note', 'pattern'] as const) {
      const pages = knobPagesForSelection(kind, 'gameboy');
      for (const page of pages) {
        for (const knob of page.knobs) {
          if (knob.id === 'note.length' || knob.id === 'pat.length') {
            expect(knob.detents).toEqual(KNOB_LENGTH_DETENTS);
            expect(knob.detents).toHaveLength(64);
            const detents = knob.detents as string[];
            expect(detents[0]).toBe('1');
            expect(detents[63]).toBe('64');
          }
        }
      }
    }
  });

  test('pattern page has Length and Instrument knobs', () => {
    const pages = knobPagesForSelection('pattern', 'gameboy');
    expect(pages.map((page) => page.id)).toEqual(['PATTERN']);
    expect(pages[0]!.knobs.map((knob) => knob.label)).toEqual(['Length', 'Instrument']);
  });

  test('pattern page keeps Length and Instrument (pattern default)', () => {
    const pages = knobPagesForSelection('pattern', 'nes');
    expect(pages.map((page) => page.id)).toEqual(['PATTERN']);
    expect(pages[0]!.knobs.map((knob) => knob.id)).toEqual(['pat.length', 'pat.inst']);
  });
});
