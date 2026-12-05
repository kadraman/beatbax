/**
 * Deterministic .bax source emitter for MIDI conversion.
 */
import { emitKitLines, type MelodicKitNeed } from './kit.js';
import { beginnerRolesFor } from '../../expand/compositionExpand.js';
import { compressPlaylist } from './reuse.js';
import type {
  MidiConvertOptions,
  PatternDef,
  SequenceDef,
  ChipRole,
  GmFamily,
} from './types.js';
import type { ChannelPlan, ReuseResult, SectionSlice } from './reuse.js';
import type { AnnotationSource, ArrangementAnnotation } from './arrangement.js';

type EmitReuse = Omit<ReuseResult, 'sections'> & Partial<Pick<ReuseResult, 'sections'>>;

function formatPatBody(tokens: string[]): string {
  return tokens.join(' ');
}

function familyFromInstName(name: string): GmFamily {
  const m = /^(piano|guitar|bass|strings|pad|lead)/.exec(name);
  return (m?.[1] as GmFamily | undefined) ?? 'lead';
}

function collectMelodicNeeds(reuse: EmitReuse): MelodicKitNeed[] {
  const needs: MelodicKitNeed[] = [];
  const seen = new Set<string>();

  const add = (name: string, role: ChipRole, family: GmFamily) => {
    if (!name || seen.has(name)) return;
    if (['kick', 'snare', 'hihat', 'shaker', 'ghost', 'crash', 'kick_dmc', 'snare_dmc'].includes(name)) return;
    seen.add(name);
    needs.push({ name, role, family });
  };

  const patternByName = new Map(reuse.patterns.map((p) => [p.name, p]));
  const sequenceByName = new Map(reuse.sequences.map((s) => [s.name, s]));

  for (const ch of reuse.channelPlans) {
    if (ch.role === 'noise' || ch.role === 'dmc') continue;
    add(ch.defaultInstrument, ch.role, familyFromInstName(ch.defaultInstrument));

    for (const seqName of ch.sequenceNames) {
      const seq = sequenceByName.get(seqName);
      if (!seq) continue;
      for (const patName of seq.playlist) {
        const pat = patternByName.get(patName);
        if (!pat) continue;
        for (const tok of pat.tokens) {
          const m = /^inst\(([^)]+)\)$/.exec(tok);
          if (!m) continue;
          const name = m[1]!;
          add(name, ch.role, familyFromInstName(name));
        }
      }
    }
  }

  return needs;
}

const COMPOSITION_ROLES = {
  pulse1: 'mel',
  tone1: 'mel',
  pulse2: 'harm',
  tone2: 'harm',
  wave: 'bass',
  triangle: 'bass',
  tone3: 'bass',
  noise: 'perc',
  dmc: 'dmc',
} as const satisfies Record<ChipRole, string> & Record<string, string>;

/** Match physical lanes as well as Spec 008's accepted role arity. */
export function requireBeginnerProfile(chip: string, channels: readonly { role: string; channelIndex: number }[]): void {
  const expected = chip === 'gameboy' ? ['pulse1', 'pulse2', 'wave', 'noise']
    : chip === 'nes' ? ['pulse1', 'pulse2', 'triangle', 'noise']
    : chip === 'sms' ? ['tone1', 'tone2', 'tone3', 'noise']
    : [];
  if (chip === 'nes' && channels.length === 5) expected.push('dmc');

  if (!beginnerRolesFor(chip, channels.length) || channels.length !== expected.length ||
    !channels.every((channel, i) => channel.channelIndex === i + 1 && channel.role === expected[i])) {
    throw new Error(`Beginner arrangement is not available for the packed ${chip} channels; use arrangement 'form' instead.`);
  }
}

function sectionName(section: SectionSlice): string {
  return `bars_${section.barStart}_${section.barEnd}`;
}

function sectionHeader(section: SectionSlice, index: number): string {
  return `# --- Section ${index + 1}: Bars ${section.barStart}-${section.barEnd} ---`;
}

function validateCompositionNames(reuse: EmitReuse, sections: SectionSlice[], beginner: boolean): void {
  const used = new Set(reuse.patterns.map((pattern) => pattern.name));
  if (beginner) {
    for (const sequence of reuse.sequences) used.add(sequence.name);
  }

  const reserve = (name: string) => {
    if (used.has(name)) throw new Error(`MIDI arrangement name collision: '${name}' is already in use.`);
    used.add(name);
  };
  for (const section of sections) {
    const name = sectionName(section);
    reserve(name);
    for (const { channel } of section.lanes) reserve(`${name}_${COMPOSITION_ROLES[channel.role]}`);
  }
}

/** Classic emit keeps its ordering, whitespace, and original reuse input shape. */
function emitClassicArrangement(
  lines: string[],
  options: MidiConvertOptions,
  reuse: EmitReuse,
  channels: ChannelPlan[],
): void {
  lines.push('# --- sequences ---');
  const sectionCount = Math.max(1, reuse.sectionCount);
  const chunkSize = sectionCount === 1
    ? reuse.barsGenerated
    : Math.max(1, options.sectionBars > 0 ? options.sectionBars : reuse.barsGenerated);
  const bySection = new Map<number, SequenceDef[]>();
  for (const sequence of reuse.sequences) {
    const suffix = sectionCount > 1 ? /_s(\d+)_seq$/.exec(sequence.name) : null;
    const index = suffix ? Math.max(0, parseInt(suffix[1]!, 10) - 1) : 0;
    const entries = bySection.get(index) ?? [];
    entries.push(sequence);
    bySection.set(index, entries);
  }
  for (let index = 0; index < sectionCount; index++) {
    if (sectionCount > 1) {
      const barStart = index * chunkSize + 1;
      const barEnd = Math.min(reuse.barsGenerated, (index + 1) * chunkSize);
      lines.push(`# --- Section ${index + 1}: Bars ${barStart}-${barEnd} ---`);
    }
    const sequences = (bySection.get(index) ?? []).sort((a, b) => a.name.localeCompare(b.name));
    for (const sequence of sequences) lines.push(`seq ${sequence.name} = ${compressPlaylist(sequence.playlist).join(' ')}`);
    lines.push('');
  }
  lines.push('# --- channels ---');
  for (const ch of channels) {
    lines.push(`channel ${ch.channelIndex} => inst ${ch.defaultInstrument} seq ${ch.sequenceNames.join(' ')}`);
  }
}

function emitCompositionArrangement(
  lines: string[],
  options: MidiConvertOptions,
  reuse: EmitReuse,
  channels: ChannelPlan[],
): void {
  const beginner = options.arrangement === 'beginner';
  if (beginner) requireBeginnerProfile(options.chip, channels);
  if (channels.length === 0) throw new Error("Cannot emit arrangement 'form' without any packed channels.");
  const { sections } = reuse;
  if (!sections) throw new Error('MIDI composition arrangements require section slices from buildPatternsAndSequences.');
  validateCompositionNames(reuse, sections, beginner);

  if (beginner) {
    lines.push('# --- sequences ---');
    for (const section of sections) {
      const sorted = [...section.lanes].sort((a, b) => a.sequence.name.localeCompare(b.sequence.name));
      for (const lane of sorted) {
        lines.push(`seq ${lane.sequence.name} = ${lane.compressedPlaylist.join(' ')}`);
      }
    }
    lines.push('');
  }

  sections.forEach((section, index) => {
    const name = sectionName(section);
    lines.push(sectionHeader(section, index));
    if (beginner) {
      lines.push(`section ${name} use ${section.lanes.map(({ sequence }) => sequence.name).join(' ')}`);
    } else {
      lines.push(`section ${name} {`);
      for (const { channel, compressedPlaylist } of section.lanes) {
        lines.push(`  ${COMPOSITION_ROLES[channel.role]} = ${compressedPlaylist.join(' ')}`);
      }
      lines.push('}');
    }
    lines.push('');
  });
  lines.push(`form main = ${sections.map(sectionName).join(beginner ? ' > ' : ', ')}`, '');

  lines.push('# --- channels ---');
  if (beginner) {
    lines.push(`channel auto form main inst=${channels.map((ch) => ch.defaultInstrument).join('|')}`);
  } else {
    for (const ch of channels) {
      lines.push(`channel ${ch.channelIndex} => inst ${ch.defaultInstrument} role ${COMPOSITION_ROLES[ch.role]} form main`);
    }
  }
}

export const ARRANGEMENT_NOTES_BEGIN = '# >>> arrangement notes';
export const ARRANGEMENT_NOTES_END = '# <<< arrangement notes';

function formatBpm(bpm: number): string {
  return String(Math.round(bpm * 100) / 100);
}

function formatSource(s: AnnotationSource): string {
  const head = s.bars ? `${s.label} -> ${s.instrument}, ${s.bars}` : `${s.label} -> ${s.instrument}`;
  if (s.matched == null) return `${head}: kept ${s.kept}`;
  const reasons: string[] = [];
  if (s.laneOverlap) reasons.push(`lane_overlap ${s.laneOverlap}`);
  if (s.monoReduce) reasons.push(`mono_reduce ${s.monoReduce}`);
  if (s.pitchOutOfRange) reasons.push(`pitch_out_of_range ${s.pitchOutOfRange}`);
  const matched = s.matched + (s.pitchOutOfRange ?? 0);
  let line = `${head}: kept ${s.kept} of ${matched}`;
  if (reasons.length > 0) line += ` (dropped ${reasons.join(', ')})`;
  if (s.filtered) line += `; ignored by include/exclude ${s.filtered}`;
  return line;
}

/** Comment block describing where each channel's notes came from (spec FR-060). */
export function formatArrangementNotes(a: ArrangementAnnotation): string[] {
  const lines: string[] = [ARRANGEMENT_NOTES_BEGIN];
  for (const ch of a.channels) {
    lines.push(`# Channel ${ch.channelIndex} (${ch.role}):`);
    for (const s of ch.sources) lines.push(`#   ${formatSource(s)}`);
    if (ch.role === 'noise' && a.drumHitsDropped > 0) {
      lines.push(`#   drum hits dropped on noise: ${a.drumHitsDropped}`);
    }
  }
  if (a.unplaced.length > 0) {
    lines.push('# Mappings with no output:');
    for (const s of a.unplaced) lines.push(`#   ${formatSource(s)}`);
  }
  if (a.unmappedDropped.length > 0) {
    const parts = a.unmappedDropped.map((u) => `${u.label} (${u.notes} notes)`);
    lines.push(`# Dropped, matching no mapping: ${parts.join(', ')}`);
  }
  const t = a.timing;
  lines.push(
    `# Timing: tempo ${t.policy}, source ${formatBpm(t.sourceBpm)} bpm, written bpm ${Math.round(t.writtenBpm)} ` +
      `(ticksPerBeat ${t.ticksPerBeat})`,
  );
  const window =
    t.startBar == null && t.endBar == null ? 'whole song' : `bars ${t.startBar ?? 1}-${t.endBar ?? 'end'}`;
  lines.push(`# Window: ${window}; nudge ${t.nudge} sixteenth(s)`);
  lines.push(
    `# Ignored: ${t.ignoredTempos} tempo event(s), ${t.ignoredTimeSignatures} time signature event(s)`,
  );
  lines.push(ARRANGEMENT_NOTES_END);
  return lines;
}

export function emitBaxSource(args: {
  options: MidiConvertOptions;
  bpm: number;
  title: string;
  reuse: EmitReuse;
  midiBarComments?: boolean;
  annotation?: ArrangementAnnotation;
}): string {
  const { options, bpm, title, reuse } = args;
  const lines: string[] = [];

  if (args.annotation) {
    lines.push(...formatArrangementNotes(args.annotation));
    lines.push('');
  }
  lines.push(`# Generated by beatbax import midi`);
  lines.push(
    `# chip=${options.chip} quantize=${options.quantize.mode}/${options.quantize.grid}`
    + ` arrangement=${options.arrangement}`,
  );
  lines.push('');
  lines.push(`song name "${title.replace(/"/g, "'")}"`);
  lines.push(`chip ${options.chip}`);
  lines.push(`bpm ${Math.round(bpm)}`);
  lines.push('');

  lines.push('# --- instruments (GM family kit) ---');
  for (const inst of emitKitLines(options.chip, options, collectMelodicNeeds(reuse))) {
    lines.push(inst);
  }
  lines.push('');

  lines.push('# --- patterns ---');
  for (const p of reuse.patterns) {
    if (args.midiBarComments !== false) {
      lines.push(`# bar source index ${p.sourceBarIndex} hash=${p.hash}`);
    }
    lines.push(`pat ${p.name} = ${formatPatBody(p.tokens)}`);
  }
  lines.push('');

  const chans = [...reuse.channelPlans].sort((a, b) => a.channelIndex - b.channelIndex);
  if (options.arrangement === 'form' || options.arrangement === 'beginner') {
    emitCompositionArrangement(lines, options, reuse, chans);
  } else {
    emitClassicArrangement(lines, options, reuse, chans);
  }
  lines.push('');
  lines.push('play');
  lines.push('');

  return lines.join('\n');
}

export type { PatternDef, SequenceDef };
