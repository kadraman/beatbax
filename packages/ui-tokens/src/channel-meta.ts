export interface ChannelMeta {
  /** Short human-readable label shown in mixer and visualization UI. */
  label: string;
  /** CSS hex colour used for level bars, waveforms, and pattern blocks. */
  color: string;
  /** Human-readable description of the channel's synthesis capabilities. */
  description?: string;
}

export const CHANNEL_COLORS = {
  ch1: '#569cd6',
  ch2: '#9cdcfe',
  ch3: '#4ec9b0',
  ch4: '#ce9178',
  ch5: '#dcdcaa',
  ch6: '#c586c0',
  ch7: '#6a9955',
  ch8: '#f44747',
} as const;

const CHIP_CHANNEL_META: Record<string, ChannelMeta[]> = {
  gameboy: [
    { label: 'Pulse 1', color: CHANNEL_COLORS.ch1, description: 'Square wave with frequency sweep · lead melodies, harmonies' },
    { label: 'Pulse 2', color: CHANNEL_COLORS.ch2, description: 'Square wave (no sweep) · counterpoint, arpeggios' },
    { label: 'Wave', color: CHANNEL_COLORS.ch3, description: '32-sample wavetable · bass lines, sampled instruments' },
    { label: 'Noise', color: CHANNEL_COLORS.ch4, description: 'LFSR noise generator · percussion, sound effects' },
  ],
  gb: [],
  dmg: [],
  sms: [
    { label: 'Tone 1', color: CHANNEL_COLORS.ch1, description: 'Square wave · lead melodies' },
    { label: 'Tone 2', color: CHANNEL_COLORS.ch2, description: 'Square wave · harmony' },
    { label: 'Tone 3', color: CHANNEL_COLORS.ch3, description: 'Square wave · bass lines' },
    { label: 'Noise', color: CHANNEL_COLORS.ch4, description: 'LFSR noise · percussion, effects' },
  ],
  gg: [],
  gamegear: [],
  nes: [
    { label: 'Pulse 1', color: CHANNEL_COLORS.ch1, description: 'Square + sweep · lead melodies' },
    { label: 'Pulse 2', color: CHANNEL_COLORS.ch2, description: 'Square · harmony, arpeggios' },
    { label: 'Triangle', color: CHANNEL_COLORS.ch3, description: 'Triangle wave · bass lines' },
    { label: 'Noise', color: CHANNEL_COLORS.ch4, description: 'LFSR noise · percussion' },
    { label: 'DMC', color: CHANNEL_COLORS.ch5, description: 'Delta modulation samples · drums, voices' },
  ],
  famicom: [],
  sid: [
    { label: 'Voice 1', color: CHANNEL_COLORS.ch1 },
    { label: 'Voice 2', color: CHANNEL_COLORS.ch2 },
    { label: 'Voice 3', color: CHANNEL_COLORS.ch3 },
  ],
  genesis: [
    { label: 'FM 1', color: CHANNEL_COLORS.ch1 },
    { label: 'FM 2', color: CHANNEL_COLORS.ch2 },
    { label: 'FM 3', color: CHANNEL_COLORS.ch3 },
    { label: 'FM 4', color: CHANNEL_COLORS.ch4 },
    { label: 'FM 5', color: CHANNEL_COLORS.ch5 },
    { label: 'FM 6', color: CHANNEL_COLORS.ch6 },
    { label: 'PSG 1', color: CHANNEL_COLORS.ch7 },
    { label: 'PSG 2', color: CHANNEL_COLORS.ch8 },
    { label: 'PSG 3', color: '#b5cea8' },
    { label: 'Noise', color: '#4fc1ff' },
  ],
  snes: [
    { label: 'Ch 1', color: CHANNEL_COLORS.ch1 },
    { label: 'Ch 2', color: CHANNEL_COLORS.ch2 },
    { label: 'Ch 3', color: CHANNEL_COLORS.ch3 },
    { label: 'Ch 4', color: CHANNEL_COLORS.ch4 },
    { label: 'Ch 5', color: CHANNEL_COLORS.ch5 },
    { label: 'Ch 6', color: CHANNEL_COLORS.ch6 },
    { label: 'Ch 7', color: CHANNEL_COLORS.ch7 },
    { label: 'Ch 8', color: CHANNEL_COLORS.ch8 },
  ],
};

CHIP_CHANNEL_META.gb = CHIP_CHANNEL_META.gameboy;
CHIP_CHANNEL_META.dmg = CHIP_CHANNEL_META.gameboy;
CHIP_CHANNEL_META.gg = CHIP_CHANNEL_META.sms;
CHIP_CHANNEL_META.gamegear = CHIP_CHANNEL_META.sms;
CHIP_CHANNEL_META.famicom = CHIP_CHANNEL_META.nes;

const FALLBACK_COLOR_PALETTE: readonly string[] = [
  CHANNEL_COLORS.ch1, CHANNEL_COLORS.ch2, CHANNEL_COLORS.ch3, CHANNEL_COLORS.ch4,
  CHANNEL_COLORS.ch5, CHANNEL_COLORS.ch6, CHANNEL_COLORS.ch7, CHANNEL_COLORS.ch8,
  '#b5cea8', '#4fc1ff', '#e8c07d', '#a8cc8c',
];

function fallbackColor(channelId: number): string {
  return FALLBACK_COLOR_PALETTE[(channelId - 1) % FALLBACK_COLOR_PALETTE.length] ?? CHANNEL_COLORS.ch1;
}

function normalizeChip(chip: string): string {
  return (chip ?? 'gameboy').toLowerCase();
}

export function getChannelMeta(chip: string, channelId: number): ChannelMeta {
  const chipKey = normalizeChip(chip);
  const list = CHIP_CHANNEL_META[chipKey];
  if (list && list.length > 0) {
    const entry = list[channelId - 1];
    if (entry) return entry;
  }
  return { label: `Ch ${channelId}`, color: fallbackColor(channelId) };
}

export function getChannelColor(chip: string, channelId: number): string {
  return getChannelMeta(chip, channelId).color;
}

/**
 * All hardware channels for a chip (spec 133 decision 14 — vertical channel
 * list on the Song page). Returns empty array for unknown chips.
 */
export function getAllChannelMeta(chip: string): ChannelMeta[] {
  const chipKey = normalizeChip(chip);
  return CHIP_CHANNEL_META[chipKey] ?? [];
}
