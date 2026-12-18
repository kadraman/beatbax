/**
 * Arrangement-slice playback — build a synthetic `.bax` that plays one
 * time-aligned column of the Pattern Grid (overlapping pats/seqs across
 * channels) without rewriting the editor buffer.
 *
 * @module editor/arrangement-slice
 */

import { getIdentifierAtColumn } from './cursor-ident.js';

/** Channel/play directives removed when building synthetic playback source. */
export const SYNTHETIC_STRIP_LINES_RE =
  /^\s*(?:channel\s+\d+\s*=>|play(?:\s|$))/;

/** Drop channel/play lines; keep everything else (subpat rows, metadata, comments, …). */
export function stripChannelAndPlayLines(lines: string[]): string[] {
  return lines.filter((line) => !SYNTHETIC_STRIP_LINES_RE.test(line));
}

export interface ArrangementSliceAnchor {
  channelId: number;
  /** Inclusive start step of the clicked block. */
  startStep: number;
  /** Exclusive end step of the clicked block. */
  endStep: number;
  seqName: string | null;
  patName: string;
  /** 0-based index of the top-level channel seq/pat item (e.g. second `lead_seq`). */
  channelItemIndex?: number | null;
  /**
   * Which pass of a top-level `name*N` this anchor is.
   * Omitted when the anchor covers every pass of that item.
   */
  repeatIndex?: number | null;
}

export interface ArrangementSliceOptions {
  /** Emit `play auto repeat` instead of `play`. */
  loop?: boolean;
}

export interface ArrangementSliceResult {
  source: string;
  window: { startStep: number; endStep: number };
  /** True when at least one overlapping pat extends past the clicked window. */
  misaligned: boolean;
  warning?: string;
}

export interface SectionFocusChannelRef {
  channelId: number;
  inst: string;
  seqName: string;
}

/** Stable identity for rebinding section focus after song edits. */
export interface SectionFocusIdentity {
  /** Normalized headword from a `# --- Section …` comment (e.g. `intro`). */
  headword?: string | null;
  /** Primary seq on the focused channel, when known. */
  seqName?: string | null;
  /** Top-level channel item, when the focused pass must survive a rebind. */
  channelItemIndex?: number | null;
  /** Pass of a top-level `name*N`, when focus is one pass rather than the whole item. */
  repeatIndex?: number | null;
}

/** UI/editor metadata for an arrangement section focus (Pattern Grid + Monaco). */
export interface SectionFocusInfo {
  window: { startStep: number; endStep: number };
  /** Human-readable section title from comment or primary seq name. */
  sectionLabel: string;
  /** Normalized headword for rebinding after edits; null when no section comment. */
  sectionHeadword?: string | null;
  /** 1-based line of the section comment when found. */
  commentLine?: number;
  /** Per-channel seq refs included in this section slice. */
  channels: SectionFocusChannelRef[];
  /** 1-based lines of `seq name = …` definitions to highlight. */
  seqDefinitionLines: number[];
  /** Seq on the clicked channel, when known. */
  primarySeqName: string | null;
  /** Top-level channel seq/pat item for this section (0-based), when known. */
  channelItemIndex?: number | null;
  /** Pass of a top-level `name*N` (0-based). Omitted when focus covers every pass. */
  repeatIndex?: number | null;
  /**
   * True when the anchor is a single clicked block inside a larger channel item:
   * the window is the block's own span (not the whole item), so focus
   * highlighting is bounded to that window instead of the whole item.
   */
  blockTether?: boolean;
}

interface SliceChannelPick {
  channelId: number;
  inst: string;
  kind: 'seq' | 'pats';
  refs: string[];
  misaligned: boolean;
}

export interface TimedSegment {
  channelId: number;
  patName: string;
  seqName: string | null;
  /** Top-level channel item index (`seq a a` → 0, 1). Null when unknown (event path). */
  channelItemIndex: number | null;
  /** Pass within a top-level `name*N` (0 when the token is not repeated). */
  repeatIndex: number;
  startStep: number;
  endStep: number;
}

interface SliceSegment {
  patName: string;
  seqName: string | null;
  channelItemIndex: number | null;
  /** Pass within a top-level `name*N` (0 when the token is not repeated). */
  repeatIndex: number;
  count: number;
}

interface ChannelTimeline {
  channelId: number;
  inst: string | null;
  segments: TimedSegment[];
}

// ── Segment helpers (aligned with Desktop Pattern Grid) ─────────────────────

function parseRepeatSpec(token: string): { base: string; repeat: number } {
  const t = token.trim();
  const rep = t.match(/^(.+?)\s*\*\s*(\d+)$/);
  if (!rep) return { base: t, repeat: 1 };
  const repeat = Math.max(1, parseInt(rep[2], 10) || 1);
  return { base: rep[1].trim(), repeat };
}

function tokenToPatternName(token: string): string {
  const t = token.trim();
  if (!t) return '';
  const { base } = parseRepeatSpec(t);
  return base.split(':')[0].trim();
}

function tokenConsumesStep(token: string): boolean {
  const t = token.trim();
  if (!t) return false;
  return !/^inst(?:\s|\()/i.test(t);
}

function tokenStepDuration(token: string): number {
  if (!tokenConsumesStep(token)) return 0;
  const match = token.trim().match(/:(\d+)(?:\s*)$/);
  return match ? Math.max(1, parseInt(match[1], 10) || 1) : 1;
}

function patternEventStepDuration(event: any): number {
  const kind = String(event?.kind ?? '');
  if (kind === 'inline-inst' || kind === 'temp-inst') return 0;
  const raw = typeof event?.raw === 'string' ? event.raw : typeof event?.value === 'string' ? event.value : '';
  if (raw && !tokenConsumesStep(raw)) return 0;
  return Math.max(1, Number(event?.duration) || 1);
}

function buildPatternDurations(ast: any, pats: Record<string, string[]>): Record<string, number> {
  const durations: Record<string, number> = {};
  const patternEvents: Record<string, any[]> | undefined = ast?.patternEvents;

  for (const [name, tokens] of Object.entries(pats)) {
    const events = patternEvents?.[name];
    if (Array.isArray(events) && events.length > 0) {
      durations[name] = Math.max(1, events.reduce((acc, event) => acc + patternEventStepDuration(event), 0));
      continue;
    }
    durations[name] = Math.max(1, tokens.reduce((acc, token) => acc + tokenStepDuration(String(token)), 0));
  }

  return durations;
}

function getPatternDuration(
  patName: string,
  patternDurations: Record<string, number>,
  pats: Record<string, string[]>,
): number {
  return patternDurations[patName] ?? Math.max(1, pats[patName]?.length ?? 1);
}

function buildSegmentsFromEvents(events: any[]): SliceSegment[] {
  const segs: SliceSegment[] = [];
  let cur: SliceSegment | null = null;
  for (const ev of events) {
    const prevPat: string = cur ? cur.patName : '?';
    const prevSeq: string | null = cur ? cur.seqName : null;
    const pat: string = ev.sourcePattern ?? prevPat;
    const seq: string | null = ev.sourceSequence ?? prevSeq;
    if (!cur || pat !== cur.patName || seq !== cur.seqName) {
      cur = { patName: pat, seqName: seq, channelItemIndex: null, repeatIndex: 0, count: 1 };
      segs.push(cur);
    } else {
      cur.count++;
    }
  }
  return segs;
}

/** Map a top-level channel seq name to its 0-based item index. */
function channelItemIndexForSeqName(
  ast: any | undefined,
  channelId: number,
  seqName: string | null,
): number | null {
  if (!seqName || !ast) return null;
  const astChannel = (ast?.channels ?? []).find((c: any) => (c?.id ?? 0) === channelId);
  const tokens = getAstChannelSpecTokens(astChannel);
  for (let i = 0; i < tokens.length; i++) {
    if (tokenToPatternName(tokens[i]) === seqName) return i;
  }
  return null;
}

function stampSegmentChannelItemIndexes(
  segments: SliceSegment[],
  channelId: number,
  ast?: any,
): SliceSegment[] {
  if (!ast) return segments;
  return segments.map((seg) => {
    if (seg.channelItemIndex != null) return seg;
    const idx = channelItemIndexForSeqName(ast, channelId, seg.seqName);
    return idx != null ? { ...seg, channelItemIndex: idx } : seg;
  });
}

/**
 * Channel lines are split on whitespace before repeat parsing, so
 * `lead_seq * 3` arrives as `lead_seq`, `*`, `3`. Glue a repeat suffix
 * back onto the name it modifies. A glued `chorus*2` beside another name
 * stays its own item.
 */
function groupChannelSeqTokens(tokens: string[]): string[] {
  const flat = tokens.flatMap((token) => token.split(',')).map((token) => token.trim()).filter(Boolean);
  const items: string[] = [];
  for (let i = 0; i < flat.length; i++) {
    const token = flat[i];
    const next = flat[i + 1];
    const after = flat[i + 2];
    if (next === '*' && after && /^\d+$/.test(after)) {
      items.push(`${token} * ${after}`);
      i += 2;
      continue;
    }
    if (next && /^\*\d+$/.test(next)) {
      items.push(`${token}${next}`);
      i += 1;
      continue;
    }
    if (/\*$/.test(token) && next && /^\d+$/.test(next)) {
      items.push(`${token}${next}`);
      i += 1;
      continue;
    }
    items.push(token);
  }
  return items;
}

export function getAstChannelSpecTokens(astChannel: any): string[] {
  const seqSpec: string[] | undefined = astChannel?.seqSpecTokens;
  if (Array.isArray(seqSpec) && seqSpec.length > 0) {
    return groupChannelSeqTokens(seqSpec.map((s) => String(s)).map((s) => s.trim()).filter(Boolean));
  }
  if (typeof astChannel?.seq === 'string' && astChannel.seq.trim()) {
    return groupChannelSeqTokens(astChannel.seq.split(/\s+/));
  }
  if (typeof astChannel?.pat === 'string' && astChannel.pat.trim()) {
    return groupChannelSeqTokens(astChannel.pat.split(/\s+/));
  }
  return [];
}

function splitTopLevel(s: string, sep = ':'): string[] {
  const out: string[] = [];
  let cur = '';
  let inS = false;
  let inD = false;
  let bracket = 0;
  let paren = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'" && !inD) { inS = !inS; cur += ch; continue; }
    if (ch === '"' && !inS) { inD = !inD; cur += ch; continue; }
    if (inS || inD) { cur += ch; continue; }
    if (ch === '[') { bracket++; cur += ch; continue; }
    if (ch === ']') { if (bracket > 0) bracket--; cur += ch; continue; }
    if (ch === '(') { paren++; cur += ch; continue; }
    if (ch === ')') { if (paren > 0) paren--; cur += ch; continue; }
    if (ch === sep && bracket === 0 && paren === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function applyStepCountMods(steps: number, mods: string[]): number {
  let count = steps;
  for (const mod of mods) {
    if (/^pal(?:indrome)?$/i.test(mod)) {
      count = count <= 1 ? count : count * 2 - 1;
      continue;
    }
    const mSlow = mod.match(/^slow(?:\((\d+)\))?$/i);
    if (mSlow) {
      count *= mSlow[1] ? parseInt(mSlow[1], 10) : 2;
      continue;
    }
    const mFast = mod.match(/^fast(?:\((\d+)\))?$/i);
    if (mFast) {
      const factor = mFast[1] ? parseInt(mFast[1], 10) : 2;
      count = Math.max(1, Math.ceil(count / factor));
    }
  }
  return Math.max(1, count);
}

function countRefItemSteps(
  refToken: string,
  astSeqs: Record<string, any>,
  pats: Record<string, string[]>,
  patternDurations: Record<string, number>,
  visiting: Set<string>,
): number {
  const trimmed = refToken.trim();
  if (!trimmed) return 0;

  let repeat = 1;
  let realItem = trimmed;
  const mRep = realItem.match(/^(.+?)\s*\*\s*(\d+)$/);
  if (mRep) {
    realItem = mRep[1].trim();
    repeat = Math.max(1, parseInt(mRep[2], 10) || 1);
  }

  const parts = splitTopLevel(realItem, ':');
  const base = parts[0].trim();
  const mods = parts.slice(1);
  if (!base || visiting.has(base)) return 0;

  let innerSteps = 0;
  if (Array.isArray(pats[base])) {
    innerSteps = getPatternDuration(base, patternDurations, pats);
  } else if (Array.isArray(astSeqs?.[base])) {
    visiting.add(base);
    for (const item of astSeqs[base]) {
      const inner = typeof item === 'string'
        ? item
        : String(item?.raw ?? item?.name ?? item?.pattern ?? item?.ref ?? '');
      if (!inner.trim()) continue;
      innerSteps += countRefItemSteps(inner, astSeqs, pats, patternDurations, visiting);
    }
    visiting.delete(base);
  } else {
    innerSteps = 1;
  }

  return repeat * applyStepCountMods(innerSteps, mods);
}

function refTokenHasTransforms(refToken: string): boolean {
  const { base } = parseRepeatSpec(refToken.trim());
  return splitTopLevel(base, ':').length > 1;
}

function countExpandedRefSteps(
  refToken: string,
  astSeqs: Record<string, any>,
  pats: Record<string, string[]>,
  patternDurations: Record<string, number>,
): number {
  return countRefItemSteps(refToken, astSeqs, pats, patternDurations, new Set<string>());
}

function expandRefToPatternSegments(
  refToken: string,
  astSeqs: Record<string, any>,
  pats: Record<string, string[]>,
  patternDurations: Record<string, number>,
  channelItemIndex: number | null,
  repeatIndex: number,
  rootSeqName: string | null,
  out: SliceSegment[],
  visiting: Set<string>,
): void {
  const { base, repeat } = parseRepeatSpec(refToken);
  const baseName = splitTopLevel(base.trim(), ':')[0].trim();
  if (!baseName) return;

  const seqItems = astSeqs?.[baseName];
  if (Array.isArray(seqItems) && !refTokenHasTransforms(refToken)) {
    if (visiting.has(baseName)) return;
    visiting.add(baseName);
    for (let r = 0; r < repeat; r++) {
      for (const item of seqItems) {
        const inner = typeof item === 'string'
          ? item
          : String(item?.raw ?? item?.name ?? item?.pattern ?? item?.ref ?? '');
        if (!inner.trim()) continue;
        const itemRepeat = typeof item === 'object' && item !== null
          ? Math.max(1, Number(item.repeat) || 1)
          : 1;
        for (let ir = 0; ir < itemRepeat; ir++) {
          expandRefToPatternSegments(
            inner, astSeqs, pats, patternDurations, channelItemIndex, repeatIndex, rootSeqName ?? baseName, out, visiting,
          );
        }
      }
    }
    visiting.delete(baseName);
    return;
  }

  const patName = tokenToPatternName(base);
  const units = countExpandedRefSteps(refToken, astSeqs, pats, patternDurations);
  for (let r = 0; r < repeat; r++) {
    out.push({ patName, seqName: rootSeqName, channelItemIndex, repeatIndex, count: units });
  }
}

function buildSegmentsFromAstChannel(
  astChannel: any,
  ast: any,
  pats: Record<string, string[]>,
  patternDurations: Record<string, number>,
): SliceSegment[] {
  const tokens = getAstChannelSpecTokens(astChannel);
  if (tokens.length === 0) return [];

  const segs: SliceSegment[] = [];
  const astSeqs: Record<string, any> = ast?.seqs ?? {};
  for (let itemIndex = 0; itemIndex < tokens.length; itemIndex++) {
    const token = tokens[itemIndex];
    const { base, repeat } = parseRepeatSpec(token);
    const refName = tokenToPatternName(token);
    const rootSeqName = Array.isArray(astSeqs[refName]) ? refName : null;
    for (let pass = 0; pass < repeat; pass++) {
      expandRefToPatternSegments(
        base,
        astSeqs,
        pats,
        patternDurations,
        itemIndex,
        pass,
        rootSeqName,
        segs,
        new Set<string>(),
      );
    }
  }
  return segs;
}

function splitRepeatedPatternRuns(
  segs: SliceSegment[],
  pats: Record<string, string[]>,
  patternDurations: Record<string, number>,
): SliceSegment[] {
  const out: SliceSegment[] = [];
  for (const seg of segs) {
    const patLen = getPatternDuration(seg.patName, patternDurations, pats);
    const shouldSplit = patLen > 0 && seg.count > patLen && seg.count % patLen === 0;
    if (!shouldSplit) {
      out.push(seg);
      continue;
    }
    const repeats = seg.count / patLen;
    for (let i = 0; i < repeats; i++) {
      out.push({ ...seg, count: patLen });
    }
  }
  return out;
}

function getSegmentDisplayUnits(seg: SliceSegment): number {
  return Math.max(1, seg.count);
}

/** Parse `channel N => inst NAME …` lines → channel id → instrument. */
export function parseChannelInstruments(fullSource: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const line of fullSource.split('\n')) {
    const m = line.match(/^\s*channel\s+(\d+)\s*=>\s*inst\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (m) map.set(Number(m[1]), m[2]);
  }
  return map;
}

/**
 * Build per-channel timed segments from the same rules as the Pattern Grid.
 */
export function buildChannelTimelines(
  fullSource: string,
  song: any,
  ast?: any,
): ChannelTimeline[] {
  const channels: any[] = song?.channels ?? [];
  const pats: Record<string, string[]> = song?.pats ?? {};
  const patternDurations = buildPatternDurations(ast, pats);
  const instByChannel = parseChannelInstruments(fullSource);

  return channels.map((ch) => {
    const channelId = Number(ch?.id ?? 0);
    const events: any[] = ch.events ?? [];
    const astChannel = (ast?.channels ?? []).find((c: any) => (c?.id ?? 0) === channelId);
    const astSegs = astChannel ? buildSegmentsFromAstChannel(astChannel, ast, pats, patternDurations) : [];
    const rawSegs = astSegs.length > 0
      ? astSegs
      : splitRepeatedPatternRuns(buildSegmentsFromEvents(events), pats, patternDurations);
    const segs = stampSegmentChannelItemIndexes(rawSegs, channelId, ast);

    let cursor = 0;
    const timed: TimedSegment[] = segs.map((seg) => {
      const units = getSegmentDisplayUnits(seg);
      const startStep = cursor;
      const endStep = cursor + Math.max(1, units);
      cursor = endStep;
      return {
        channelId,
        patName: seg.patName,
        seqName: seg.seqName,
        channelItemIndex: seg.channelItemIndex,
        repeatIndex: seg.repeatIndex,
        startStep,
        endStep,
      };
    });

    return {
      channelId,
      inst: instByChannel.get(channelId)
        ?? (typeof ch?.defaultInstrument === 'string' ? ch.defaultInstrument : null)
        ?? (typeof astChannel?.inst === 'string' ? astChannel.inst : null),
      segments: timed,
    };
  });
}

/**
 * Step inside `patternName` when the song playhead is at `songStep`.
 * Uses the occurrence that contains that step (latest start, then lowest channel).
 * Returns null when that pattern is not sounding.
 */
export function trackerStepAtSongStep(
  patternName: string,
  songStep: number,
  timelines: ReadonlyArray<Pick<ChannelTimeline, 'channelId' | 'segments'>>,
): number | null {
  if (!patternName || !Number.isFinite(songStep)) return null;
  const step = Math.floor(songStep);
  if (step < 0) return null;
  let best: { start: number; channelId: number; offset: number } | null = null;
  for (const row of timelines) {
    for (const seg of row.segments) {
      if (seg.patName !== patternName) continue;
      if (step < seg.startStep || step >= seg.endStep) continue;
      const offset = step - seg.startStep;
      if (
        !best
        || seg.startStep > best.start
        || (seg.startStep === best.start && row.channelId < best.channelId)
      ) {
        best = { start: seg.startStep, channelId: row.channelId, offset };
      }
    }
  }
  return best ? best.offset : null;
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function spanForChannelItem(
  segments: TimedSegment[],
  channelItemIndex: number,
  repeatIndex?: number | null,
): { startStep: number; endStep: number } | null {
  const matching = segments.filter((s) =>
    s.channelItemIndex === channelItemIndex
    && (repeatIndex == null || (s.repeatIndex ?? 0) === repeatIndex),
  );
  if (matching.length === 0) return null;
  return {
    startStep: matching[0].startStep,
    endStep: matching[matching.length - 1].endStep,
  };
}

function repeatCountForChannelItem(segments: TimedSegment[], channelItemIndex: number): number {
  const passes = new Set(
    segments
      .filter((s) => s.channelItemIndex === channelItemIndex)
      .map((s) => s.repeatIndex),
  );
  return Math.max(1, passes.size);
}

function seqRefForPasses(seqName: string, passes: number): string {
  return passes > 1 ? `${seqName}*${passes}` : seqName;
}

/**
 * Resolve the slice window for an anchor. A clicked block keeps its own
 * [startStep, endStep) when that lies inside the containing top-level channel
 * item's span; section-lane / cursor anchors already carry the full item span,
 * so the window expands to that item only when the anchor's own range does not.
 */
export function resolveSliceWindow(
  timelines: ChannelTimeline[],
  anchor: ArrangementSliceAnchor,
): { startStep: number; endStep: number } {
  const row = timelines.find((t) => t.channelId === anchor.channelId);
  if (!row || !anchor.seqName) {
    return { startStep: anchor.startStep, endStep: Math.max(anchor.startStep + 1, anchor.endStep) };
  }

  if (anchor.channelItemIndex != null) {
    const span = spanForChannelItem(row.segments, anchor.channelItemIndex, anchor.repeatIndex);
    if (span) {
      // A clicked block anchor carries its own [startStep, endStep) inside the
      // containing item — keep that window (spec 113: All Channels covers the
      // tethered block, not the whole section). Section-lane/cursor anchors
      // already carry the full item span, so this only narrows block anchors.
      const ownEnd = Math.max(anchor.startStep + 1, anchor.endStep);
      if (anchor.startStep >= span.startStep && ownEnd <= span.endStep) {
        return { startStep: anchor.startStep, endStep: ownEnd };
      }
      return span;
    }
  }

  const mid = (anchor.startStep + anchor.endStep) / 2;
  const hit = row.segments.find(
    (s) => s.startStep <= mid && mid < s.endStep
      && (anchor.channelItemIndex != null
        ? s.channelItemIndex === anchor.channelItemIndex
        : s.seqName === anchor.seqName),
  );
  if (!hit) {
    return { startStep: anchor.startStep, endStep: Math.max(anchor.startStep + 1, anchor.endStep) };
  }

  if (hit.channelItemIndex != null) {
    const span = spanForChannelItem(row.segments, hit.channelItemIndex, hit.repeatIndex);
    if (span) return span;
  }

  // Legacy fallback: contiguous run of the same seqName containing the hit.
  let startIdx = row.segments.indexOf(hit);
  let endIdx = startIdx;
  while (startIdx > 0 && row.segments[startIdx - 1].seqName === anchor.seqName) startIdx--;
  while (endIdx < row.segments.length - 1 && row.segments[endIdx + 1].seqName === anchor.seqName) endIdx++;

  return {
    startStep: row.segments[startIdx].startStep,
    endStep: row.segments[endIdx].endStep,
  };
}

function contiguousChannelItemSpan(
  segments: TimedSegment[],
  channelItemIndex: number,
  _pointStep: number,
  repeatIndex?: number | null,
): { startStep: number; endStep: number } | null {
  return spanForChannelItem(segments, channelItemIndex, repeatIndex);
}

function contiguousSeqSpan(
  segments: TimedSegment[],
  seqName: string,
  pointStep: number,
): { startStep: number; endStep: number } | null {
  const hit = segments.find(
    (s) => s.seqName === seqName && s.startStep <= pointStep && pointStep < s.endStep,
  );
  if (!hit) return null;
  if (hit.channelItemIndex != null) {
    return spanForChannelItem(segments, hit.channelItemIndex, hit.repeatIndex);
  }
  let startIdx = segments.indexOf(hit);
  let endIdx = startIdx;
  while (startIdx > 0 && segments[startIdx - 1].seqName === seqName) startIdx--;
  while (endIdx < segments.length - 1 && segments[endIdx + 1].seqName === seqName) endIdx++;
  return {
    startStep: segments[startIdx].startStep,
    endStep: segments[endIdx].endStep,
  };
}

function pickChannelRef(
  segments: TimedSegment[],
  overlapping: TimedSegment[],
  window: { startStep: number; endStep: number },
): { kind: 'seq' | 'pats'; refs: string[]; misaligned: boolean } {
  const mid = (window.startStep + window.endStep) / 2;

  const tryExactChannelItem = (
    channelItemIndex: number,
    seqName: string,
    repeatIndex?: number | null,
  ): { kind: 'seq'; refs: string[]; misaligned: false } | null => {
    const span = contiguousChannelItemSpan(segments, channelItemIndex, window.startStep, repeatIndex)
      ?? spanForChannelItem(segments, channelItemIndex, repeatIndex);
    if (
      span
      && span.startStep === window.startStep
      && span.endStep === window.endStep
    ) {
      const passes = repeatIndex == null
        ? repeatCountForChannelItem(segments, channelItemIndex)
        : 1;
      return { kind: 'seq', refs: [seqRefForPasses(seqName, passes)], misaligned: false };
    }
    return null;
  };

  const tryExactSeq = (
    seqName: string,
    pointStep: number,
  ): { kind: 'seq'; refs: string[]; misaligned: false } | null => {
    const span = contiguousSeqSpan(segments, seqName, pointStep);
    if (
      span
      && span.startStep === window.startStep
      && span.endStep === window.endStep
    ) {
      return { kind: 'seq', refs: [seqName], misaligned: false };
    }
    return null;
  };

  // Reuse a whole seq only when its span exactly matches the slice window.
  // Synthetic channels restart at t=0, so a longer seq would replay intro/tail.
  const atMid = overlapping.find((s) => s.startStep <= mid && mid < s.endStep);
  if (atMid?.seqName && atMid.channelItemIndex != null) {
    const picked = tryExactChannelItem(atMid.channelItemIndex, atMid.seqName, atMid.repeatIndex);
    if (picked) return picked;
  }
  if (atMid?.seqName) {
    const picked = tryExactSeq(atMid.seqName, mid);
    if (picked) return picked;
  }

  const itemIndexes = [...new Set(
    overlapping.map((s) => s.channelItemIndex).filter((idx): idx is number => idx != null),
  )];
  if (itemIndexes.length === 1) {
    const itemIndex = itemIndexes[0];
    const seg = overlapping.find((s) => s.channelItemIndex === itemIndex);
    if (seg?.seqName) {
      const picked = tryExactChannelItem(itemIndex, seg.seqName);
      if (picked) return picked;
    }
  }

  const seqNames = [...new Set(overlapping.map((s) => s.seqName).filter((n): n is string => !!n))];
  if (seqNames.length === 1) {
    const picked = tryExactSeq(seqNames[0], window.startStep);
    if (picked) return picked;
  }

  // Pats whose center lies inside the window (ignore thin overhangs).
  const centered = overlapping.filter((s) => {
    const segMid = (s.startStep + s.endStep) / 2;
    return window.startStep <= segMid && segMid < window.endStep;
  });
  const pats = (centered.length > 0 ? centered : overlapping).map((s) => s.patName);
  const misaligned = overlapping.some(
    (s) => s.startStep < window.startStep || s.endStep > window.endStep,
  );
  return { kind: 'pats', refs: pats, misaligned };
}

function firstDeclaredInstrument(fullSource: string): string | null {
  for (const line of fullSource.split('\n')) {
    const m = line.match(/^\s*inst\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (m) return m[1];
  }
  return null;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findSeqDefinitionLine(fullSource: string, seqName: string): number | null {
  const lines = fullSource.split('\n');
  const re = new RegExp(`^\\s*seq\\s+${escapeRegex(seqName)}\\s*=`);
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) return i + 1;
  }
  return null;
}

/** Expand seed seq lines to the full contiguous `seq … =` block in source order. */
export function expandContiguousSeqDefinitionLines(
  fullSource: string,
  seedLines: number[],
  maxLines?: number,
  allowedSeqNames?: Iterable<string>,
): number[] {
  if (seedLines.length === 0) return seedLines;
  const lines = fullSource.split('\n');
  const allowed = allowedSeqNames ? new Set(allowedSeqNames) : null;
  let start = Math.min(...seedLines);
  let end = Math.max(...seedLines);

  for (let i = start - 2; i >= 0; i--) {
    const line = lines[i];
    if (/^\s*#\s*---\s*Section/i.test(line)) break;
    if (/^\s*seq\s+/i.test(line)) {
      const name = seqNameFromDefinitionLine(line);
      if (allowed && name && !allowed.has(name)) break;
      start = i + 1;
    } else break;
  }

  for (let i = end; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#\s*---\s*Section/i.test(line)) break;
    if (/^\s*seq\s+/i.test(line)) {
      const name = seqNameFromDefinitionLine(line);
      if (allowed && name && !allowed.has(name)) break;
      end = i + 1;
    } else if (line.trim() === '') continue;
    else break;
  }

  const out: number[] = [];
  for (let line = start; line <= end; line++) {
    const text = lines[line - 1];
    if (!/^\s*seq\s+/i.test(text)) continue;
    const name = seqNameFromDefinitionLine(text);
    if (allowed && name && !allowed.has(name)) break;
    out.push(line);
    if (maxLines != null && out.length >= maxLines) break;
  }
  return out;
}

function inferChannelItemIndexFromSource(
  fullSource: string,
  channelId: number,
  seqName: string | null,
): number | null {
  if (!seqName) return null;
  const channelRe = new RegExp(`^\\s*channel\\s+${channelId}\\s*=>\\s*inst\\s+\\S+\\s+seq\\s+(.+)`, 'i');
  for (const line of fullSource.split('\n')) {
    const match = line.match(channelRe);
    if (!match) continue;
    const tokens = groupChannelSeqTokens(match[1].trim().split(/\s+/));
    for (let i = 0; i < tokens.length; i++) {
      if (tokenToPatternName(tokens[i]) === seqName) return i;
    }
  }
  return null;
}

function resolveSeqDefinitionLines(
  fullSource: string,
  phaseSeqNames: string[],
  channels: SectionFocusChannelRef[],
  fallbackSeqNames: string[],
  channelItemIndex: number | null,
): number[] {
  const names = phaseSeqNames.length > 0
    ? [...new Set(phaseSeqNames)]
    : [...new Set([
      ...fallbackSeqNames,
      ...channels.map((ch) => ch.seqName),
    ].filter(Boolean))];

  const expectedCount = Math.max(
    names.length,
    channels.length,
    channelItemIndex != null ? collectPhaseSeqNamesFromSource(fullSource, channelItemIndex).length : 0,
    1,
  );

  const directLines = findSeqDefinitionLines(fullSource, names);
  if (directLines.length >= expectedCount) {
    return directLines.slice(0, expectedCount);
  }

  const seedLines = directLines.length > 0
    ? directLines
    : (names[0] ? [findSeqDefinitionLine(fullSource, names[0])].filter((line): line is number => line !== null) : []);

  if (seedLines.length === 0) return [];

  return expandContiguousSeqDefinitionLines(
    fullSource,
    seedLines,
    expectedCount,
    names.length > 0 ? names : undefined,
  );
}

/** Seq names from `channel N => … seq …` lines at a top-level item index. */
export function collectPhaseSeqNamesFromSource(
  fullSource: string,
  phaseIndex: number,
): string[] {
  const names: string[] = [];
  for (const line of fullSource.split('\n')) {
    const match = line.match(/^\s*channel\s+\d+\s*=>\s*inst\s+\S+\s+seq\s+(.+)/i);
    if (!match) continue;
    const tokens = groupChannelSeqTokens(match[1].trim().split(/\s+/));
    if (phaseIndex >= tokens.length) continue;
    const name = tokenToPatternName(tokens[phaseIndex]);
    if (name) names.push(name);
  }
  return names;
}

function collectPhaseSeqChannelsFromSource(
  fullSource: string,
  phaseIndex: number,
): SectionFocusChannelRef[] {
  const instByChannel = parseChannelInstruments(fullSource);
  const refs: SectionFocusChannelRef[] = [];
  for (const line of fullSource.split('\n')) {
    const match = line.match(/^\s*channel\s+(\d+)\s*=>\s*inst\s+(\S+)\s+seq\s+(.+)/i);
    if (!match) continue;
    const channelId = Number(match[1]);
    const tokens = groupChannelSeqTokens(match[3].trim().split(/\s+/));
    if (phaseIndex >= tokens.length) continue;
    const seqName = tokenToPatternName(tokens[phaseIndex]);
    if (!seqName) continue;
    refs.push({
      channelId,
      inst: instByChannel.get(channelId) ?? match[2],
      seqName,
    });
  }
  return refs.sort((a, b) => a.channelId - b.channelId);
}

/** Extract a stable headword from a section comment label for identity matching. */
export function normalizeSectionHeadword(label: string): string {
  const trimmed = label.trim();
  const beforeParen = trimmed.split('(')[0] ?? trimmed;
  const beforeDash = beforeParen.split('—')[0]?.split('–')[0] ?? beforeParen;
  return beforeDash.trim().toLowerCase();
}

/** Derive rebind identity from resolved section-focus metadata. */
export function deriveSectionFocusIdentity(info: SectionFocusInfo): SectionFocusIdentity {
  return {
    headword: info.sectionHeadword ?? null,
    seqName: info.primarySeqName,
    channelItemIndex: info.channelItemIndex,
    repeatIndex: info.repeatIndex,
  };
}

/** Nearest `# --- Section …` (or generic `# --- … ---`) comment directly above a seq/section line. */
export function findSectionCommentAbove(
  fullSource: string,
  aboveLine: number,
): { label: string; line: number } | null {
  const lines = fullSource.split('\n');
  for (let i = aboveLine - 2; i >= 0; i--) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;

    // Stop at a prior seq/section definition — do not attach a distant section header.
    if (/^\s*seq\s+/i.test(line)) return null;
    if (/^\s*section\s+/i.test(line)) return null;

    const section = line.match(/^\s*#\s*---\s*Section\s+\d+:\s*(.+)$/i);
    if (section) {
      const label = section[1].replace(/\s*---\s*$/, '').trim();
      return { label, line: i + 1 };
    }

    const generic = line.match(/^\s*#\s*---\s*(.+?)\s*---\s*$/);
    if (generic && !/^Section\s+\d+:/i.test(generic[1])) {
      return { label: generic[1].trim(), line: i + 1 };
    }

    // Non-section comment or other content blocks the search.
    if (/^\s*#/.test(line)) continue;
    return null;
  }
  return null;
}

/** Authored `section <name>` identifiers in source order. */
export function listAuthoredSectionNames(fullSource: string): string[] {
  const names: string[] = [];
  for (const line of fullSource.split('\n')) {
    const match = line.match(/^\s*section\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
    if (match) names.push(match[1]);
  }
  return names;
}

/**
 * Map expanded `intro_mel` / authored section keys to the section name.
 * Prefers `ast.sections`; falls back to scanning source (SongModel ASTs omit sections).
 */
export function sectionNameFromGeneratedSeq(
  seqName: string | null | undefined,
  ast: any | undefined,
  fullSource?: string,
): string | null {
  if (!seqName) return null;
  const fromAst = ast?.sections ? Object.keys(ast.sections as Record<string, unknown>) : [];
  const fromSource = fullSource && fromAst.length === 0
    ? listAuthoredSectionNames(fullSource)
    : [];
  const sections = fromAst.length > 0 ? fromAst : fromSource;
  if (sections.length === 0) return null;
  const sorted = [...sections].sort((a, b) => b.length - a.length);
  for (const name of sorted) {
    if (seqName === name || seqName.startsWith(`${name}_`)) return name;
  }
  return null;
}

/** 1-based lines covering `section <name> { … }` or `section <name> use …`. */
export function findSectionDeclarationLines(
  fullSource: string,
  sectionName: string,
): number[] {
  const lines = fullSource.split('\n');
  const startRe = new RegExp(`^\\s*section\\s+${escapeRegex(sectionName)}\\b`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i])) {
      start = i;
      break;
    }
  }
  if (start < 0) return [];

  const startLine = lines[start];
  // Beginner one-liner without a block.
  if (!startLine.includes('{')) {
    return [start + 1];
  }

  let depth = 0;
  const out: number[] = [];
  for (let i = start; i < lines.length; i++) {
    out.push(i + 1);
    for (const ch of lines[i]) {
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
    }
    if (depth <= 0 && i > start) break;
    // `section name {` may open and not close on the same line; keep scanning.
    if (depth <= 0 && lines[i].includes('{') && lines[i].includes('}')) break;
  }
  return out;
}

function collectSliceChannelPicks(
  timelines: ChannelTimeline[],
  window: { startStep: number; endStep: number },
  fallbackInst: string | null,
): SliceChannelPick[] {
  const picks: SliceChannelPick[] = [];
  for (const row of timelines) {
    const overlapping = row.segments.filter((s) =>
      overlaps(s.startStep, s.endStep, window.startStep, window.endStep),
    );
    if (overlapping.length === 0) continue;

    const inst = row.inst ?? fallbackInst;
    if (!inst) continue;

    const picked = pickChannelRef(row.segments, overlapping, window);
    picks.push({
      channelId: row.channelId,
      inst,
      kind: picked.kind,
      refs: picked.refs,
      misaligned: picked.misaligned,
    });
  }
  return picks.sort((a, b) => a.channelId - b.channelId);
}

/**
 * Resolve section-focus metadata for Pattern Grid + editor highlighting.
 */
export function resolveSectionFocus(
  fullSource: string,
  song: any,
  ast: any | undefined,
  anchor: ArrangementSliceAnchor,
): SectionFocusInfo | null {
  const timelines = buildChannelTimelines(fullSource, song, ast);
  if (timelines.length === 0) return null;

  const window = resolveSliceWindow(timelines, anchor);
  if (window.endStep <= window.startStep) return null;

  // A clicked block anchor carries its own span strictly inside the containing
  // channel item — mark the focus as block-tethered so highlighting stays on
  // that block instead of the whole section (spec 113 tethered window).
  const anchorRow = anchor.channelItemIndex != null
    ? timelines.find((t) => t.channelId === anchor.channelId)
    : null;
  const itemSpan = anchorRow && anchor.channelItemIndex != null
    ? spanForChannelItem(anchorRow.segments, anchor.channelItemIndex, anchor.repeatIndex)
    : null;
  const anchorEnd = Math.max(anchor.startStep + 1, anchor.endStep);
  const blockTether = !!itemSpan
    && anchor.startStep >= itemSpan.startStep
    && anchorEnd <= itemSpan.endStep
    && (anchor.startStep > itemSpan.startStep || anchorEnd < itemSpan.endStep);

  const channelItemIndex = anchor.channelItemIndex ?? (() => {
    const row = timelines.find((t) => t.channelId === anchor.channelId);
    if (!row) return null;
    const mid = (window.startStep + window.endStep) / 2;
    const hit = row.segments.find((s) => s.startStep <= mid && mid < s.endStep);
    return hit?.channelItemIndex ?? null;
  })()
    ?? channelItemIndexForSeqName(ast, anchor.channelId, anchor.seqName)
    ?? inferChannelItemIndexFromSource(fullSource, anchor.channelId, anchor.seqName);

  const fallbackInst = firstDeclaredInstrument(fullSource);
  const picks = collectSliceChannelPicks(timelines, window, fallbackInst);
  if (picks.length === 0) return null;

  const instByChannel = parseChannelInstruments(fullSource);

  let channels: SectionFocusChannelRef[] = picks.map((pick) => ({
    channelId: pick.channelId,
    inst: pick.inst,
    seqName: pick.kind === 'seq' ? pick.refs[0] : pick.refs.join(' '),
  }));

  if (channelItemIndex != null && ast) {
    const phaseSeqs = collectPhaseSeqNames(ast, channelItemIndex);
    if (phaseSeqs.length > 0) {
      channels = (ast.channels ?? [])
        .map((ch: any) => {
          const channelId = Number(ch?.id ?? 0);
          const tokens = getAstChannelSpecTokens(ch);
          if (channelItemIndex >= tokens.length) return null;
          const seqName = tokenToPatternName(tokens[channelItemIndex]);
          const inst = instByChannel.get(channelId)
            ?? picks.find((pick) => pick.channelId === channelId)?.inst
            ?? fallbackInst;
          if (!inst || !seqName) return null;
          return { channelId, inst, seqName };
        })
        .filter((ch: SectionFocusChannelRef | null): ch is SectionFocusChannelRef => ch !== null)
        .sort((a: SectionFocusChannelRef, b: SectionFocusChannelRef) => a.channelId - b.channelId);
    }
  }

  if (channelItemIndex != null) {
    const sourceChannels = collectPhaseSeqChannelsFromSource(fullSource, channelItemIndex);
    if (sourceChannels.length > channels.length) {
      channels = sourceChannels;
    }
  }

  const namedSeqsFromPicks = picks
    .filter((pick) => pick.kind === 'seq')
    .map((pick) => pick.refs[0]);

  const phaseSeqNames = channelItemIndex != null
    ? [...new Set([
      ...collectPhaseSeqNames(ast, channelItemIndex),
      ...collectPhaseSeqNamesFromSource(fullSource, channelItemIndex),
    ])]
    : [];

  const namedSeqs = phaseSeqNames.length > 0
    ? phaseSeqNames
    : namedSeqsFromPicks;

  const primarySeqName = anchor.seqName
    ?? picks.find((pick) => pick.channelId === anchor.channelId && pick.kind === 'seq')?.refs[0]
    ?? namedSeqs[0]
    ?? null;

  let seqDefinitionLines = resolveSeqDefinitionLines(
    fullSource,
    phaseSeqNames,
    channels,
    namedSeqsFromPicks,
    channelItemIndex,
  );

  // Spec 008: expanded `<section>_<role>` seqs have no `seq … =` lines — focus the
  // authored `section <name> { … }` block instead.
  if (seqDefinitionLines.length === 0) {
    const authoredSection =
      sectionNameFromGeneratedSeq(primarySeqName, ast, fullSource)
      ?? (channelItemIndex != null
        ? sectionNameFromGeneratedSeq(
          collectPhaseSeqNames(ast, channelItemIndex)[0],
          ast,
          fullSource,
        )
        : null);
    if (authoredSection) {
      seqDefinitionLines = findSectionDeclarationLines(fullSource, authoredSection);
    }
  }

  const blockStartLine = seqDefinitionLines.length > 0
    ? Math.min(...seqDefinitionLines)
    : (primarySeqName ? findSeqDefinitionLine(fullSource, primarySeqName) : null);

  const comment = blockStartLine ? findSectionCommentAbove(fullSource, blockStartLine) : null;
  const authoredSectionName = sectionNameFromGeneratedSeq(primarySeqName, ast, fullSource);
  const sectionLabel = comment?.label ?? authoredSectionName ?? primarySeqName ?? 'Section';
  const sectionHeadword = comment
    ? normalizeSectionHeadword(comment.label)
    : (authoredSectionName ? normalizeSectionHeadword(authoredSectionName) : null);

  return {
    window,
    sectionLabel,
    sectionHeadword,
    commentLine: comment?.line,
    channels,
    seqDefinitionLines,
    primarySeqName,
    channelItemIndex,
    repeatIndex: anchor.repeatIndex,
    blockTether,
  };
}

/** Whether a timed grid segment belongs to the active section focus. */
export function segmentMatchesSectionFocus(
  seg: {
    channelItemIndex: number | null;
    repeatIndex?: number | null;
    startStep: number;
    endStep: number;
  },
  focus: Pick<SectionFocusInfo, 'channelItemIndex' | 'repeatIndex' | 'window' | 'blockTether'>,
): boolean {
  if (focus.channelItemIndex != null) {
    if (seg.channelItemIndex !== focus.channelItemIndex) return false;
    if (focus.repeatIndex != null && (seg.repeatIndex ?? 0) !== focus.repeatIndex) return false;
    // A block-tethered focus (window = the clicked block) is bounded to the
    // window; section focus keeps matching the whole item across channels.
    if (focus.blockTether) {
      return seg.startStep < focus.window.endStep && focus.window.startStep < seg.endStep;
    }
    return true;
  }
  return seg.startStep < focus.window.endStep && focus.window.startStep < seg.endStep;
}

/**
 * Build a synthetic BeatBax source that plays only the arrangement slice
 * overlapping the anchored Pattern Grid block.
 */
export function buildArrangementSliceSource(
  fullSource: string,
  song: any,
  ast: any | undefined,
  anchor: ArrangementSliceAnchor,
  options: ArrangementSliceOptions = {},
): ArrangementSliceResult | null {
  const timelines = buildChannelTimelines(fullSource, song, ast);
  if (timelines.length === 0) return null;

  const window = resolveSliceWindow(timelines, anchor);
  if (window.endStep <= window.startStep) return null;

  const baseLines = stripChannelAndPlayLines(fullSource.split('\n'));
  const fallbackInst = firstDeclaredInstrument(fullSource);
  const newLines = [...baseLines];

  const picks = collectSliceChannelPicks(timelines, window, fallbackInst);
  if (picks.length === 0) return null;

  let anyMisaligned = false;
  for (const pick of picks) {
    if (pick.misaligned) anyMisaligned = true;
    if (pick.kind === 'seq') {
      newLines.push(`channel ${pick.channelId} => inst ${pick.inst} seq ${pick.refs[0]}`);
    } else {
      const synthName = `__slice_ch${pick.channelId}__`;
      newLines.push(`seq ${synthName} = ${pick.refs.join(' ')}`);
      newLines.push(`channel ${pick.channelId} => inst ${pick.inst} seq ${synthName}`);
    }
  }

  newLines.push(options.loop ? 'play auto repeat' : 'play');

  return {
    source: newLines.join('\n'),
    window,
    misaligned: anyMisaligned,
    warning: anyMisaligned
      ? 'Slice includes whole patterns that extend past this section (step trim comes with seek/loop).'
      : undefined,
  };
}

/**
 * Resolve an arrangement-slice anchor from a pat/seq name (cursor / command).
 * Uses the first timeline occurrence of that name as a seq, else as a pat.
 */
export function findArrangementSliceAnchorBySeqName(
  fullSource: string,
  song: any,
  ast: any | undefined,
  seqName: string,
  channelItemIndex?: number | null,
  repeatIndex?: number | null,
): ArrangementSliceAnchor | null {
  const timelines = buildChannelTimelines(fullSource, song, ast);
  for (const row of timelines) {
    for (const seg of row.segments) {
      if (seg.seqName !== seqName) continue;
      if (channelItemIndex != null && seg.channelItemIndex !== channelItemIndex) continue;
      if (repeatIndex != null && (seg.repeatIndex ?? 0) !== repeatIndex) continue;
      const span = seg.channelItemIndex != null
        ? spanForChannelItem(row.segments, seg.channelItemIndex, repeatIndex ?? seg.repeatIndex)
        : { startStep: seg.startStep, endStep: seg.endStep };
      if (!span) continue;
      return {
        channelId: row.channelId,
        startStep: span.startStep,
        endStep: span.endStep,
        seqName,
        patName: seg.patName,
        channelItemIndex: seg.channelItemIndex,
        repeatIndex: repeatIndex ?? seg.repeatIndex,
      };
    }
  }
  return null;
}

const SEQ_DEF_LINE_RE = /^\s*seq\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/i;
const SECTION_HEADER_RE = /^\s*#\s*---\s*Section\s+\d+:/i;
const CHANNEL_LINE_RE = /^\s*channel\s+\d+\s*=>/i;

function seqNameFromDefinitionLine(line: string): string | null {
  const match = line.match(SEQ_DEF_LINE_RE);
  return match?.[1] ?? null;
}

function scanSeqNameFromLines(lines: string[], startIndex: number, direction: 1 | -1): string | null {
  if (direction === -1) {
    for (let i = startIndex; i >= 0; i--) {
      const line = lines[i];
      if (SECTION_HEADER_RE.test(line) || CHANNEL_LINE_RE.test(line)) break;
      const seqName = seqNameFromDefinitionLine(line);
      if (seqName) return seqName;
    }
    return null;
  }

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    if (CHANNEL_LINE_RE.test(line)) break;
    if (i > startIndex && SECTION_HEADER_RE.test(line)) break;
    const seqName = seqNameFromDefinitionLine(line);
    if (seqName) return seqName;
  }
  return null;
}

function seqNameNearCursorLine(lines: string[], lineNumber: number): string | null {
  const index = lineNumber - 1;
  return scanSeqNameFromLines(lines, index, -1) ?? scanSeqNameFromLines(lines, index, 1);
}

function channelSpecTokensFromLine(line: string): string[] | null {
  const seqMatch = line.match(/^\s*channel\s+\d+\s*=>\s*inst\s+\S+\s+seq\s+(.+)$/i);
  if (seqMatch) {
    return groupChannelSeqTokens(seqMatch[1].split(/\s+/));
  }
  const patMatch = line.match(/^\s*channel\s+\d+\s*=>\s*inst\s+\S+\s+pat\s+(.+)$/i);
  if (patMatch) {
    return groupChannelSeqTokens(patMatch[1].split(/\s+/));
  }
  return null;
}

function channelIdFromLine(line: string): number | null {
  const match = line.match(/^\s*channel\s+(\d+)\s*=>/i);
  return match ? Number(match[1]) : null;
}

function channelItemIndexAtColumn(line: string, column: number): number | null {
  const tokens = channelSpecTokensFromLine(line);
  if (!tokens || tokens.length === 0) return null;

  const keywordMatch = line.match(/\b(?:seq|pat)\s+/i);
  if (!keywordMatch || keywordMatch.index == null) return null;
  const refsStart = keywordMatch.index + keywordMatch[0].length;
  if (column < refsStart) return null;

  let searchFrom = refsStart;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const tokenStart = line.indexOf(token, searchFrom);
    if (tokenStart < 0) continue;
    const tokenEnd = tokenStart + token.length;
    if (column >= tokenStart && column <= tokenEnd) return i;
    searchFrom = tokenEnd;
  }
  return null;
}

function findArrangementSliceAnchorByChannelItem(
  timelines: ChannelTimeline[],
  channelId: number,
  channelItemIndex: number,
): ArrangementSliceAnchor | null {
  const row = timelines.find((t) => t.channelId === channelId);
  if (!row) return null;
  const hit = row.segments.find((s) => s.channelItemIndex === channelItemIndex);
  if (!hit) return null;
  const span = spanForChannelItem(row.segments, channelItemIndex);
  if (!span) return null;
  return {
    channelId,
    startStep: span.startStep,
    endStep: span.endStep,
    seqName: hit.seqName,
    patName: hit.patName,
    channelItemIndex,
  };
}

function seqRefAtColumnOnChannelLine(line: string, column: number): string | null {
  const seqMatch = line.match(/\bseq\s+/i);
  if (!seqMatch || seqMatch.index == null) return null;
  const refsStart = seqMatch.index + seqMatch[0].length;
  return getIdentifierAtColumn(line.slice(refsStart), column - refsStart);
}

function patRefAtColumnOnChannelLine(line: string, column: number): string | null {
  const patMatch = line.match(/\bpat\s+/i);
  if (!patMatch || patMatch.index == null) return null;
  const refsStart = patMatch.index + patMatch[0].length;
  return getIdentifierAtColumn(line.slice(refsStart), column - refsStart);
}

/**
 * Resolve which seq/pat name F6 should use from editor cursor position.
 * Prefers the enclosing seq definition or channel timeline ref over global name lookup.
 */
export function resolveArrangementHintAtCursor(
  fullSource: string,
  lineNumber: number,
  column: number,
): { seqName?: string; fallbackName?: string; channelItemIndex?: number } | null {
  const lines = fullSource.split('\n');
  const line = lines[lineNumber - 1];
  if (!line) return null;

  const seqOnLine = seqNameFromDefinitionLine(line);
  if (seqOnLine) return { seqName: seqOnLine };

  if (SECTION_HEADER_RE.test(line)) {
    const seqName = scanSeqNameFromLines(lines, lineNumber, 1);
    if (seqName) return { seqName };
  }

  if (CHANNEL_LINE_RE.test(line)) {
    const itemIndex = channelItemIndexAtColumn(line, column);
    const channelItemIndex = itemIndex ?? undefined;
    const seqRef = seqRefAtColumnOnChannelLine(line, column);
    if (seqRef) return { seqName: seqRef, channelItemIndex };
    const patRef = patRefAtColumnOnChannelLine(line, column);
    if (patRef) return { fallbackName: patRef, channelItemIndex };
  }

  const nearbySeq = seqNameNearCursorLine(lines, lineNumber);
  if (nearbySeq) return { seqName: nearbySeq };

  const fallbackName = getIdentifierAtColumn(line, column);
  return fallbackName ? { fallbackName } : null;
}

/** Cursor-aware arrangement anchor (avoids first global match for reused pat names). */
export function findArrangementSliceAnchorAtCursor(
  fullSource: string,
  song: any,
  ast: any | undefined,
  lineNumber: number,
  column: number,
): ArrangementSliceAnchor | null {
  const hint = resolveArrangementHintAtCursor(fullSource, lineNumber, column);
  if (!hint) return null;

  const timelines = buildChannelTimelines(fullSource, song, ast);

  if (CHANNEL_LINE_RE.test(fullSource.split('\n')[lineNumber - 1] ?? '')) {
    const line = fullSource.split('\n')[lineNumber - 1];
    const channelId = channelIdFromLine(line);
    const itemIndex = channelItemIndexAtColumn(line, column);
    if (channelId != null && itemIndex != null) {
      const byItem = findArrangementSliceAnchorByChannelItem(timelines, channelId, itemIndex);
      if (byItem) return byItem;
    }
  }

  if (hint.seqName) {
    const bySeq = findArrangementSliceAnchorBySeqName(
      fullSource,
      song,
      ast,
      hint.seqName,
      hint.channelItemIndex,
    );
    if (bySeq) return bySeq;
  }

  if (hint.fallbackName) {
    return findArrangementSliceAnchorByName(fullSource, song, ast, hint.fallbackName);
  }

  return null;
}

export function findArrangementSliceAnchorByName(
  fullSource: string,
  song: any,
  ast: any | undefined,
  name: string,
): ArrangementSliceAnchor | null {
  const bySeq = findArrangementSliceAnchorBySeqName(fullSource, song, ast, name);
  if (bySeq) return bySeq;

  // Spec 008: authored section name → first expanded `<section>_<role>` on a timeline.
  const timelines = buildChannelTimelines(fullSource, song, ast);
  for (const row of timelines) {
    for (const seg of row.segments) {
      if (seg.seqName && sectionNameFromGeneratedSeq(seg.seqName, ast, fullSource) === name) {
        const span = seg.channelItemIndex != null
          ? spanForChannelItem(row.segments, seg.channelItemIndex)
          : { startStep: seg.startStep, endStep: seg.endStep };
        if (!span) continue;
        return {
          channelId: row.channelId,
          startStep: span.startStep,
          endStep: span.endStep,
          seqName: seg.seqName,
          patName: seg.patName,
          channelItemIndex: seg.channelItemIndex,
        };
      }
    }
  }

  for (const row of timelines) {
    for (const seg of row.segments) {
      if (seg.patName === name) {
        return {
          channelId: row.channelId,
          startStep: seg.startStep,
          endStep: seg.endStep,
          seqName: seg.seqName,
          patName: name,
        };
      }
    }
  }
  return null;
}

/**
 * Rebind section focus after song edits: match comment headword first, then seq name.
 */
export function findArrangementSliceAnchorBySectionIdentity(
  fullSource: string,
  song: any,
  ast: any | undefined,
  identity: SectionFocusIdentity,
): ArrangementSliceAnchor | null {
  const headword = identity.headword?.trim()
    ? normalizeSectionHeadword(identity.headword)
    : null;
  const seqName = identity.seqName?.trim() || null;

  if (headword) {
    const sections = listArrangementSections(fullSource, song, ast);
    for (const section of sections) {
      if (!section.seqName) continue;
      // Classic `seq … =` lines, or spec 008 `section <name> { … }` (no generated seq lines).
      const authoredSection = sectionNameFromGeneratedSeq(section.seqName, ast, fullSource);
      const blockStart =
        findSeqDefinitionLine(fullSource, section.seqName)
        ?? (authoredSection
          ? (findSectionDeclarationLines(fullSource, authoredSection)[0] ?? null)
          : null);
      if (!blockStart) continue;
      const comment = findSectionCommentAbove(fullSource, blockStart);
      if (!comment) continue;
      if (normalizeSectionHeadword(comment.label) !== headword) continue;
      if ((identity.repeatIndex ?? 0) > 0 && section.repeatIndex !== identity.repeatIndex) continue;
      return {
        channelId: section.channelId,
        startStep: section.startStep,
        endStep: section.endStep,
        seqName: section.seqName,
        patName: section.patName,
        channelItemIndex: section.channelItemIndex,
        repeatIndex: section.repeatIndex,
      };
    }
  }

  if (seqName) {
    return findArrangementSliceAnchorBySeqName(
      fullSource,
      song,
      ast,
      seqName,
      identity.channelItemIndex,
      identity.repeatIndex,
    );
  }

  return null;
}

export interface ArrangementSectionBlock {
  key: string;
  label: string;
  seqName: string | null;
  patName: string;
  channelId: number;
  startStep: number;
  endStep: number;
  channelItemIndex: number | null;
  /** Pass of a top-level `name*N` (0 when the token is not repeated). */
  repeatIndex: number;
}

export function sectionGroupKey(seg: {
  seqName: string | null;
  patName: string;
  channelItemIndex: number | null;
  repeatIndex?: number | null;
}): string {
  const repeatSuffix = (seg.repeatIndex ?? 0) > 0 ? `:r${seg.repeatIndex}` : '';
  if (seg.channelItemIndex != null) {
    return seg.seqName
      ? `seq:${seg.seqName}:${seg.channelItemIndex}${repeatSuffix}`
      : `pat:${seg.patName}:${seg.channelItemIndex}${repeatSuffix}`;
  }
  const base = seg.seqName ? `seq:${seg.seqName}` : `pat:${seg.patName}`;
  return `${base}${repeatSuffix}`;
}

/** Stable per-occurrence id (React keys, section lists). Includes timeline position. */
export function sectionBlockKey(groupKey: string, startStep: number): string {
  return `${groupKey}@s${startStep}`;
}

/**
 * Collapsed sequence-level section blocks for the Pattern Grid strip (reference channel).
 */
export function listArrangementSections(
  fullSource: string,
  song: any,
  ast: any | undefined,
): ArrangementSectionBlock[] {
  const timelines = buildChannelTimelines(fullSource, song, ast);
  const refRow = timelines.find((row) => row.segments.some((seg) => seg.seqName)) ?? timelines[0];
  if (!refRow) return [];

  const blocks: ArrangementSectionBlock[] = [];
  let current: ArrangementSectionBlock | null = null;
  let currentGroupKey: string | null = null;

  for (const seg of refRow.segments) {
    const groupKey = sectionGroupKey(seg);
    if (current && currentGroupKey === groupKey) {
      current.endStep = seg.endStep;
      continue;
    }
    if (current) blocks.push(current);
    currentGroupKey = groupKey;
    // Spec 008: Pattern Grid strip uses the authored `section <name>` id, not the comment.
    const authoredSection = sectionNameFromGeneratedSeq(seg.seqName, ast, fullSource);
    current = {
      key: sectionBlockKey(groupKey, seg.startStep),
      label: authoredSection ?? seg.seqName ?? seg.patName,
      seqName: seg.seqName,
      patName: seg.patName,
      channelId: refRow.channelId,
      startStep: seg.startStep,
      endStep: seg.endStep,
      channelItemIndex: seg.channelItemIndex,
      repeatIndex: seg.repeatIndex,
    };
  }

  if (current) blocks.push(current);
  return blocks;
}

function findSectionIndex(
  sections: ArrangementSectionBlock[],
  window: { startStep: number; endStep: number },
): number {
  const exact = sections.findIndex(
    (section) => section.startStep === window.startStep && section.endStep === window.endStep,
  );
  if (exact >= 0) return exact;
  return sections.findIndex(
    (section) => section.startStep <= window.startStep && window.startStep < section.endStep,
  );
}

/** Previous or next section anchor relative to the active focus window. */
export function findAdjacentSectionAnchor(
  sections: ArrangementSectionBlock[],
  window: { startStep: number; endStep: number },
  direction: 'prev' | 'next',
): ArrangementSliceAnchor | null {
  if (sections.length === 0) return null;
  const index = findSectionIndex(sections, window);
  if (index < 0) return null;
  const targetIndex = direction === 'prev' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= sections.length) return null;
  const block = sections[targetIndex];
  return {
    channelId: block.channelId,
    startStep: block.startStep,
    endStep: block.endStep,
    seqName: block.seqName,
    patName: block.patName,
    channelItemIndex: block.channelItemIndex,
    repeatIndex: block.repeatIndex,
  };
}

export type ArrangementLayout = 'structured' | 'phased' | 'monolithic' | 'mixed';

function hasStructuredSectionHeaders(fullSource: string): boolean {
  return fullSource.split('\n').some((line) => SECTION_HEADER_RE.test(line));
}

function channelSeqTokenCounts(ast: any): number[] {
  const channels: any[] = ast?.channels ?? [];
  return channels
    .map((ch) => getAstChannelSpecTokens(ch).length)
    .filter((count) => count > 0);
}

/** Classify how channel seq tokens are arranged for section-focus UX hints. */
export function detectArrangementLayout(fullSource: string, ast?: any): ArrangementLayout {
  if (!ast?.channels?.length) return 'monolithic';

  // Spec 008: authored section/form expands to aligned channel seq lists — treat as structured
  // when more than one section is declared (single-section form is still a one-column timeline).
  const authoredSections = ast?.sections ? Object.keys(ast.sections) : [];
  const authoredForms = ast?.forms ? Object.keys(ast.forms) : [];
  if (authoredSections.length > 1 || (authoredForms.length > 0 && authoredSections.length > 1)) {
    return 'structured';
  }
  if (authoredSections.length === 1 && /^\s*section\s+\w+/m.test(fullSource)) {
    // One section covering the whole song — still monolithic for focus UX.
    return 'monolithic';
  }

  const counts = channelSeqTokenCounts(ast);
  if (counts.length === 0) return 'monolithic';

  const unique = [...new Set(counts)];
  let base: ArrangementLayout;
  if (unique.length === 1) {
    base = unique[0] === 1 ? 'monolithic' : 'phased';
  } else {
    base = 'mixed';
  }

  // Headers annotate phased/mixed multi-seq songs; they do not upgrade monolithic layouts.
  if (hasStructuredSectionHeaders(fullSource) && base !== 'monolithic') {
    return 'structured';
  }
  return base;
}

/** Seq names on every channel at the same top-level channel item index. */
export function collectPhaseSeqNames(ast: any, phaseIndex: number): string[] {
  const channels: any[] = ast?.channels ?? [];
  const names: string[] = [];
  for (const ch of channels) {
    const tokens = getAstChannelSpecTokens(ch);
    if (phaseIndex >= tokens.length) continue;
    const name = tokenToPatternName(tokens[phaseIndex]);
    if (!name) continue;
    names.push(name);
  }
  return names;
}

/** 1-based line of the first `channel N =>` line, if any. */
export function findFirstChannelLine(fullSource: string): number | null {
  const lines = fullSource.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (CHANNEL_LINE_RE.test(lines[i])) return i + 1;
  }
  return null;
}

/** 1-based lines of `seq name = …` definitions in source order. */
export function findSeqDefinitionLines(fullSource: string, seqNames: string[]): number[] {
  return [...new Set(
    seqNames
      .map((name) => findSeqDefinitionLine(fullSource, name))
      .filter((line): line is number => line !== null),
  )].sort((a, b) => a - b);
}
