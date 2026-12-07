import { knobPagesForSelection } from '../src/editor/knob-model';

describe('knob-model', () => {
  test('pulse note pages include NOTE/VIB/ARP/BEND with schema/effect labels', () => {
    const pages = knobPagesForSelection('pulse-note', 'gameboy');
    const ids = pages.map((page) => page.id);
    expect(ids).toEqual(['NOTE', 'VIB', 'ARP', 'BEND']);

    const note = pages.find((page) => page.id === 'NOTE')!;
    expect(note.knobs.map((knob) => knob.label)).toEqual(['Pitch', 'Length', 'Instrument', 'Pan']);
    expect(note.knobs[3]!.effectId).toBe('pan');

    const vib = pages.find((page) => page.id === 'VIB')!;
    expect(vib.knobs.map((knob) => knob.label)).toEqual(['Depth', 'Rate', 'Waveform', 'Delay rows']);
    expect(vib.knobs[2]!.detents).toEqual(['triangle', 'sine', 'saw', 'sawup', 'sawdown', 'square']);
  });

  test('noise note NOTE page has no pitch knob', () => {
    const pages = knobPagesForSelection('noise-note', 'gameboy');
    const note = pages.find((page) => page.id === 'NOTE')!;
    expect(note.knobs.map((knob) => knob.label)).toEqual(['Length', 'Pan', 'Instrument']);
  });

  test('pulse instrument exposes SOUND and SWEEP pages from the schema', () => {
    const pages = knobPagesForSelection('pulse-instrument', 'gameboy');
    expect(pages.map((page) => page.id)).toContain('SOUND');
    expect(pages.map((page) => page.id)).toContain('SWEEP');
    const sound = pages.find((page) => page.id === 'SOUND')!;
    expect(sound.knobs.some((knob) => knob.property === 'duty')).toBe(true);
    expect(sound.knobs.every((knob) => knob.target === 'instrument')).toBe(true);
  });

  test('pattern page has Length and Instrument knobs', () => {
    const pages = knobPagesForSelection('pattern', 'gameboy');
    expect(pages.map((page) => page.id)).toEqual(['PATTERN']);
    expect(pages[0]!.knobs.map((knob) => knob.label)).toEqual(['Length', 'Instrument']);
  });

  test('non-Game-Boy instruments fall back to schema fields', () => {
    const pages = knobPagesForSelection('pulse-instrument', 'nes');
    expect(pages.some((page) => page.id === 'SOUND')).toBe(true);
    const sound = pages.find((page) => page.id === 'SOUND')!;
    expect(sound.knobs.length).toBeGreaterThan(0);
    expect(sound.knobs.every((knob) => knob.target === 'instrument')).toBe(true);
  });
});
