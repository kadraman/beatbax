/**
 * Song page playback projection (spec 139). Derives the live playback
 * indicators for the Desktop Song page from the same projections the page
 * already renders — display-only: no source writes, no AST/ISM/scheduler
 * changes, no new audio-engine APIs.
 *
 * Derivation (pure, deterministic in (source, song, ast, songStep)):
 *
 * 1. Section: `listArrangementSections` blocks in timeline order; the block
 *    whose [startStep, endStep) contains songStep supplies the authored
 *    section name.
 * 2. Form entry: the blocks are walked once against the first form's
 *    `sectionNames` (the form row the Song page renders) with an in-order
 *    pointer plus forward scan, so repeated sections map to the correct
 *    entry index. `channelItemIndex` is deliberately NOT used: on the
 *    events fallback path it is stamped with the FIRST occurrence index
 *    (verified against songs/features/multi_form_demo.bax, where the second
 *    `verse` block carries item index 1 instead of 3), while the block walk
 *    maps every verified fixture correctly — including consecutive repeats
 *    (`verse, verse`), which the AST path keeps as separate blocks with
 *    positional indexes. Known limitation: consecutive identical form
 *    entries whose blocks merge into one window (only possible on the
 *    events fallback path with generated-name collisions) map the whole
 *    merged window to the first entry.
 * 3. Channel patterns: `buildChannelTimelines`; per channel, the segment
 *    containing songStep. The chip name is matched against the role items
 *    the Song page renders for the playing section (spec 133): the
 *    segment's seqName when it is an authored item name (seq-backed role),
 *    else its patName (direct-pat role with a generated wrapper seq), else
 *    seqName ?? patName. Channels with no segment at songStep get no entry.
 * 4. Occurrence index (spec 139 amendment): the sounding segment's offset
 *    within the section block is walked against the role items' cumulative
 *    steps to find the exact item occurrence, then mapped through the
 *    whole-song chip timeline (`buildSongChannelChips`) to the global chip
 *    index the page renders — so a pattern used multiple times highlights
 *    only the sounding occurrence, not every chip with the same name.
 * 5. Sounding instrument (spec 139 amendment): the sounding item's
 *    `:inst(name)` override when present, else the channel's bound/default
 *    instrument.
 *
 * `createSongPagePlaybackDeriver` precomputes the context once (the
 * workspace caches it keyed on song identity) so the per-tick cost is a
 * binary search per channel plus object spread — no re-parse, no timeline
 * rebuild (FR-006). `deriveSongPagePlayback` is the one-shot convenience
 * wrapper around the same internals.
 */

import {
  buildChannelTimelines,
  listArrangementSections,
  type ArrangementSectionBlock,
  type TimedSegment,
} from './arrangement-slice.js';
import {
  buildSongChannelChips,
  formSectionNames,
  readSongPageModel,
  resolveRoleForChannel,
  type SongPageChip,
  type SongPageModel,
  type SongPageRole,
} from './song-page-model.js';

export interface SongPagePlayback {
  /** Authored name of the section sounding at songStep. */
  sectionName: string | null;
  /** Index into the first form's sectionNames (the form row the Song page
   *  renders), or null when no form is declared or the block does not map. */
  formEntryIndex: number | null;
  /** channelId → name of the pattern/sequence chip sounding at songStep
   *  (matches the chip labels spec 133 renders on each row). */
  channelPatterns: Record<number, string>;
  /** channelId → index into the row's whole-song chip list
   *  (`buildSongChannelChips`) of the sounding occurrence (spec 139
   *  amendment). Absent when the occurrence cannot be mapped. */
  channelPatternIndex: Record<number, number>;
  /** channelId → name of the instrument sounding at songStep: the item's
   *  `:inst(name)` override when present, else the channel's bound/default
   *  instrument (spec 139 amendment). */
  channelInstruments: Record<number, string>;
}

export type SongPagePlaybackDeriver = (songStep: number) => SongPagePlayback | null;

interface ChannelTimelineEntry {
  channelId: number;
  /** Channel's bound/default instrument (no item override applied). */
  inst: string | null;
  segments: TimedSegment[];
  /** Whole-song chip list the page renders for this channel. */
  chips: SongPageChip[];
  /** Chip index where each playback-order section entry begins. */
  entryStarts: number[];
}

interface SongPagePlaybackContext {
  blocks: ArrangementSectionBlock[];
  /** Form entry index per block (precomputed walk; null when unmapped). */
  blockFormEntries: Array<number | null>;
  /** Section names in playback order (parallel to every entryStarts). */
  chipOrder: string[];
  channels: ChannelTimelineEntry[];
  model: SongPageModel;
}

/**
 * In-order walk of the arrangement blocks against the form's sectionNames.
 * A block whose label matches the current pointer entry takes that entry;
 * otherwise the pointer scans forward to the next matching entry (form
 * entries the reference channel does not play are skipped). Blocks that
 * match nothing map to null.
 */
function computeBlockFormEntries(
  blocks: ArrangementSectionBlock[],
  formSectionNames: string[],
): Array<number | null> {
  const entries: Array<number | null> = [];
  let pointer = 0;
  for (const block of blocks) {
    let entry: number | null = null;
    if (pointer < formSectionNames.length && formSectionNames[pointer] === block.label) {
      entry = pointer;
      pointer += 1;
    } else {
      let scan = pointer;
      while (scan < formSectionNames.length && formSectionNames[scan] !== block.label) scan += 1;
      if (scan < formSectionNames.length) {
        entry = scan;
        pointer = scan + 1;
      }
    }
    entries.push(entry);
  }
  return entries;
}

/** Latest block with startStep <= step whose window contains step, else -1. */
function findBlockIndex(blocks: ArrangementSectionBlock[], step: number): number {
  let lo = 0;
  let hi = blocks.length - 1;
  let candidate = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (blocks[mid]!.startStep <= step) {
      candidate = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (candidate >= 0 && step < blocks[candidate]!.endStep) return candidate;
  return -1;
}

/** The segment containing step (segments are contiguous and ordered), else null. */
function findSegmentAt(segments: TimedSegment[], step: number): TimedSegment | null {
  let lo = 0;
  let hi = segments.length - 1;
  let candidate: TimedSegment | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid]!.startStep <= step) {
      candidate = segments[mid]!;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return candidate && step < candidate.endStep ? candidate : null;
}

/**
 * Chip name for a sounding segment, matched against the role items the Song
 * page renders for the playing section so the indicator lands on the exact
 * chip label (spec 139 T040). Seq-backed roles render the sequence name;
 * direct-pat roles render the pattern name even when the channel token is a
 * generated wrapper seq.
 */
function chipNameForSegment(
  segment: TimedSegment,
  role: SongPageRole | null,
): string {
  const itemNames = new Set((role?.items ?? []).map((item) => item.name));
  if (segment.seqName && itemNames.has(segment.seqName)) return segment.seqName;
  if (itemNames.has(segment.patName)) return segment.patName;
  return segment.seqName ?? segment.patName;
}

/**
 * Item occurrence sounding at `offset` within the section block (spec 139
 * amendment): walk the role items' cumulative steps. Exact range+name match
 * wins; a range-only match (timeline/model step misalignment) is the next
 * best positional guess; otherwise the first item with the chip name.
 */
function findItemIndexAt(
  role: SongPageRole | null,
  chipName: string,
  offset: number,
): number | null {
  if (!role || role.items.length === 0) return null;
  let cumulative = 0;
  let rangeMatch: number | null = null;
  let nameMatch: number | null = null;
  for (let i = 0; i < role.items.length; i++) {
    const item = role.items[i]!;
    const end = cumulative + Math.max(1, item.steps);
    if (item.name === chipName && nameMatch === null) nameMatch = i;
    if (offset >= cumulative && offset < end) {
      if (item.name === chipName) return i;
      if (rangeMatch === null) rangeMatch = i;
    }
    cumulative = end;
  }
  return rangeMatch ?? nameMatch;
}

function buildContext(source: string, song: unknown, ast: unknown): SongPagePlaybackContext | null {
  const model = readSongPageModel(source, ast);
  // Classic songs (no authored sections) show the empty state — no indicators.
  if (Object.keys(model.sections).length === 0) return null;
  const blocks = listArrangementSections(source, song, ast);
  if (blocks.length === 0) return null;
  const formName = Object.keys(model.forms)[0];
  const formSectionNamesList = formName ? (model.forms[formName]?.sectionNames ?? []) : [];
  const timelines = buildChannelTimelines(source, song, ast);
  const chipLists = buildSongChannelChips(
    model,
    timelines.map((row) => row.channelId),
  );
  return {
    blocks,
    blockFormEntries: computeBlockFormEntries(blocks, formSectionNamesList),
    chipOrder: formSectionNames(model),
    channels: timelines.map((row, index) => ({
      channelId: row.channelId,
      inst: row.inst ?? model.channelInstruments[row.channelId] ?? null,
      segments: row.segments,
      chips: chipLists[index]?.chips ?? [],
      entryStarts: chipLists[index]?.entryStarts ?? [],
    })),
    model,
  };
}

function deriveFromContext(ctx: SongPagePlaybackContext, songStep: number): SongPagePlayback | null {
  if (!Number.isFinite(songStep) || songStep < 0) return null;
  const blockIndex = findBlockIndex(ctx.blocks, songStep);
  if (blockIndex < 0) return null;
  const block = ctx.blocks[blockIndex]!;
  const channelPatterns: Record<number, string> = {};
  const channelPatternIndex: Record<number, number> = {};
  const channelInstruments: Record<number, string> = {};
  for (const channel of ctx.channels) {
    const segment = findSegmentAt(channel.segments, songStep);
    if (!segment) continue;
    const role = resolveRoleForChannel(ctx.model, block.label, channel.channelId);
    const chipName = chipNameForSegment(segment, role);
    channelPatterns[channel.channelId] = chipName;

    // Occurrence index (spec 139 amendment): offset walk within the block,
    // then map through the whole-song chip timeline.
    const offset = Math.max(0, segment.startStep - block.startStep);
    const itemIndex = findItemIndexAt(role, chipName, offset);
    if (itemIndex != null) {
      const formEntry = ctx.blockFormEntries[blockIndex] ?? null;
      let entryIndex = -1;
      if (formEntry != null && ctx.chipOrder[formEntry] === block.label) {
        entryIndex = formEntry;
      } else {
        // No form (or unmapped block): first playback-order entry for the section.
        entryIndex = ctx.chipOrder.indexOf(block.label);
      }
      if (entryIndex >= 0 && entryIndex < channel.entryStarts.length) {
        channelPatternIndex[channel.channelId] = channel.entryStarts[entryIndex]! + itemIndex;
      }
      // Sounding instrument: the item's :inst() override, else the channel default.
      const inst = role?.items[itemIndex]?.inst ?? channel.inst;
      if (inst) channelInstruments[channel.channelId] = inst;
    } else if (channel.inst) {
      channelInstruments[channel.channelId] = channel.inst;
    }
  }
  return {
    sectionName: block.label,
    formEntryIndex: ctx.blockFormEntries[blockIndex] ?? null,
    channelPatterns,
    channelPatternIndex,
    channelInstruments,
  };
}

/**
 * Precompute the derivation context once and return a per-step deriver.
 * Returns a deriver that always yields null for classic songs / songs
 * without a structured arrangement.
 */
export function createSongPagePlaybackDeriver(
  source: string,
  song: unknown,
  ast: unknown,
): SongPagePlaybackDeriver {
  let ctx: SongPagePlaybackContext | null = null;
  try {
    ctx = buildContext(source, song, ast);
  } catch {
    ctx = null;
  }
  if (!ctx) return () => null;
  const captured = ctx;
  return (songStep: number) => deriveFromContext(captured, songStep);
}

/**
 * One-shot derivation (task T010 signature). For hot paths (the 33 ms
 * playback:position tick) use `createSongPagePlaybackDeriver` and reuse the
 * returned deriver instead.
 */
export function deriveSongPagePlayback(
  source: string,
  song: unknown,
  ast: unknown,
  songStep: number,
): SongPagePlayback | null {
  return createSongPagePlaybackDeriver(source, song, ast)(songStep);
}
