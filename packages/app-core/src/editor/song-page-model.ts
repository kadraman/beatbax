/**
 * Song page projection (spec 117). Playback emits a resolved SongModel with
 * no `sections`. A strict reparse also throws when the text has any diagnostic,
 * which used to wipe the page and claim the song had no sections.
 *
 * Lengths are sixteenth-steps so the Song page can lay a section out in time.
 * A pattern's length is its expanded step count. A sequence's length is the
 * sum of its items. A `*N` repeat multiplies that length.
 */

import { parseWithPeggy } from '@beatbax/engine/parser';
import type { PatternEvent, SequenceItem } from '@beatbax/engine';
import { listAuthoredSectionNames } from './arrangement-slice.js';

export interface SongPageRoleItem {
  name: string;
  /** Sixteenth-steps this item occupies, including a `*N` repeat. */
  steps: number;
  /** -1 is a rest. Otherwise 0..1 pitch inside this item, downsampled. */
  contour: number[];
  kind: 'pat' | 'seq' | 'unknown';
  /**
   * Pattern occurrences inside a sequence item (repeat multipliers included,
   * nested sequences counted recursively, cycle-safe). Set only when
   * `kind === 'seq'`; renders the mockup-02 "N patterns · M steps" ref line.
   */
  patternCount?: number;
}

export interface SongPageRole {
  role: string;
  items: SongPageRoleItem[];
}

export interface SongPageSection {
  roles: SongPageRole[];
}

export interface SongPageForm {
  sectionNames: string[];
}

export interface SongPageModel {
  sections: Record<string, SongPageSection>;
  forms: Record<string, SongPageForm>;
  /** Role name to channel id, when a channel binds that role. */
  roleChannels: Record<string, number>;
  /** Role name to bound instrument name, when a channel binds one (read-only label, spec 133 decision 3). */
  roleInstruments: Record<string, string>;
  /** Channel id to bound instrument name (spec 133 decision 14 — vertical channel list). */
  channelInstruments: Record<number, string>;
  /** Channel id to bound role name (spec 133 decision 14). */
  channelRoles: Record<number, string>;
  /** All authored instrument names (spec 133 decision 14 — instrument dropdown). */
  instrumentNames: string[];
}

const EMPTY: SongPageModel = {
  sections: {},
  forms: {},
  roleChannels: {},
  roleInstruments: {},
  channelInstruments: {},
  channelRoles: {},
  instrumentNames: [],
};
const PITCH: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  if (value instanceof Map) return Object.fromEntries(value);
  return value as Record<string, unknown>;
}

function noteMidi(value: string): number | null {
  const match = /^([A-Ga-g])([#b])?(-?\d+)/.exec(value.trim());
  if (!match) return null;
  let semi = PITCH[match[1]!.toLowerCase()] ?? 0;
  if (match[2] === '#') semi += 1;
  if (match[2] === 'b') semi -= 1;
  return semi + (Number(match[3]) + 1) * 12;
}

function stepCount(events: readonly PatternEvent[]): number {
  let count = 0;
  for (const ev of events) {
    if (ev.kind === 'inline-inst' || ev.kind === 'temp-inst') continue;
    if (ev.kind === 'note' || ev.kind === 'rest') count += Math.max(1, Math.floor(ev.duration ?? 1));
    else count += 1;
  }
  return count;
}

/**
 * Pitch samples for a pattern (shared contour contract — specs 126/127,
 * decision 2026-12 "pitch contour everywhere"): notes map to MIDI pitch
 * normalized 0–1 within the pattern's own range, unpitched hits (drum
 * instrument tokens) sit at 0.5, rests and sustains are -1 gaps, and a
 * pattern with no pitched notes renders flat 0.45 samples.
 * Rests are -1. Hits sit in the middle.
 */
export function rawContour(events: readonly PatternEvent[]): number[] {
  const out: number[] = [];
  for (const ev of events) {
    if (ev.kind === 'inline-inst' || ev.kind === 'temp-inst') continue;
    const dur = ev.kind === 'note' || ev.kind === 'rest' ? Math.max(1, Math.floor(ev.duration ?? 1)) : 1;
    let sample = -1;
    if (ev.kind === 'note') sample = noteMidi(ev.value) ?? 0.5;
    else if (ev.kind === 'token') sample = 0.5;
    for (let i = 0; i < dur; i++) out.push(sample);
  }
  const notes = out.filter((n) => n > 1);
  if (notes.length === 0) return out.map((n) => (n < 0 ? -1 : 0.45));
  const min = Math.min(...notes);
  const max = Math.max(...notes);
  const span = Math.max(1, max - min);
  return out.map((n) => (n < 0 ? -1 : n <= 1 ? n : (n - min) / span));
}

export function downsample(values: number[], max: number): number[] {
  if (values.length <= max) return values;
  const out: number[] = [];
  const bucket = values.length / max;
  for (let i = 0; i < max; i++) {
    const slice = values.slice(Math.floor(i * bucket), Math.floor((i + 1) * bucket));
    const note = slice.find((n) => n >= 0);
    out.push(note ?? -1);
  }
  return out;
}

interface Detail {
  patternEvents: Record<string, PatternEvent[]>;
  sequenceItems: Record<string, SequenceItem[]>;
  sections: Record<string, { roles?: Array<{ role?: string; items?: SequenceItem[] }> }>;
}

function detailOf(ast: unknown): Detail {
  const record = asRecord(ast);
  return {
    patternEvents: (record?.patternEvents ?? {}) as Detail['patternEvents'],
    sequenceItems: (record?.sequenceItems ?? {}) as Detail['sequenceItems'],
    sections: (record?.sections ?? {}) as Detail['sections'],
  };
}

function measure(
  name: string,
  detail: Detail,
  stack: Set<string>,
): { steps: number; contour: number[]; kind: SongPageRoleItem['kind'] } {
  if (stack.has(name)) return { steps: 16, contour: [], kind: 'seq' };
  const events = detail.patternEvents[name];
  if (events && events.length > 0) {
    return {
      steps: Math.max(1, stepCount(events)),
      contour: downsample(rawContour(events), 36),
      kind: 'pat',
    };
  }
  const seq = detail.sequenceItems[name];
  if (Array.isArray(seq) && seq.length > 0) {
    stack.add(name);
    let steps = 0;
    const parts: number[] = [];
    for (const item of seq) {
      const child = measure(item.name, detail, stack);
      const repeat = Math.max(1, Math.floor(item.repeat ?? 1));
      steps += child.steps * repeat;
      for (let i = 0; i < repeat; i++) parts.push(...child.contour);
    }
    stack.delete(name);
    return { steps: Math.max(1, steps), contour: downsample(parts, 36), kind: 'seq' };
  }
  return { steps: 16, contour: [], kind: 'unknown' };
}

/**
 * Count pattern occurrences inside a sequence (spec 133 T002): repeat
 * multipliers included, nested sequences counted recursively, cycle-safe
 * (a cycle contributes 0 further patterns, matching `measure`'s guard).
 */
function countPatterns(name: string, detail: Detail, stack: Set<string>): number {
  if (stack.has(name)) return 0;
  if (detail.patternEvents[name]?.length) return 1;
  const seq = detail.sequenceItems[name];
  if (!Array.isArray(seq) || seq.length === 0) return 0;
  stack.add(name);
  let count = 0;
  for (const item of seq) {
    const repeat = Math.max(1, Math.floor(item.repeat ?? 1));
    count += countPatterns(item.name, detail, stack) * repeat;
  }
  stack.delete(name);
  return count;
}

function roleChannels(ast: unknown, source: string): Record<string, number> {
  const out: Record<string, number> = {};
  const channels = (asRecord(ast)?.channels ?? null) as Array<{ id?: number; role?: string }> | null;
  if (Array.isArray(channels)) {
    for (const channel of channels) {
      if (channel?.role && typeof channel.id === 'number') out[channel.role] = channel.id;
    }
  }
  if (Object.keys(out).length === 0) {
    const re = /channel\s+(\d+)\s*=>[^\n]*?\brole\s+([A-Za-z_][A-Za-z0-9_-]*)/g;
    for (const match of source.matchAll(re)) out[match[2]!] = Number(match[1]);
  }
  return out;
}

/**
 * Role name → bound instrument name (spec 133 T002, decision 3 — read-only
 * label on the role card). Extends the `roleChannels()` walk: AST `channels`
 * entries carry `inst`, with the same `channel N => inst X role Y` source-regex
 * fallback. Roles without a bound instrument are omitted.
 */
function roleInstruments(ast: unknown, source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const channels = (asRecord(ast)?.channels ?? null) as Array<{ inst?: string; role?: string }> | null;
  if (Array.isArray(channels)) {
    for (const channel of channels) {
      if (channel?.role && typeof channel.inst === 'string' && channel.inst) out[channel.role] = channel.inst;
    }
  }
  if (Object.keys(out).length === 0) {
    const re = /channel\s+\d+\s*=>[^\n]*?\binst\s+([A-Za-z_][A-Za-z0-9_-]*)[^\n]*?\brole\s+([A-Za-z_][A-Za-z0-9_-]*)/g;
    for (const match of source.matchAll(re)) out[match[2]!] = match[1]!;
  }
  return out;
}

/**
 * Channel id → bound instrument name (spec 133 decision 14 — vertical
 * channel list). Unlike `roleInstruments`, this captures channels with an
 * instrument but no role (e.g. `channel 4 => inst drum`).
 */
function channelInstruments(ast: unknown, source: string): Record<number, string> {
  const out: Record<number, string> = {};
  const channels = (asRecord(ast)?.channels ?? null) as Array<{ id?: number; inst?: string }> | null;
  if (Array.isArray(channels)) {
    for (const channel of channels) {
      if (typeof channel?.id === 'number' && typeof channel.inst === 'string' && channel.inst) {
        out[channel.id] = channel.inst;
      }
    }
  }
  if (Object.keys(out).length === 0) {
    const re = /channel\s+(\d+)\s*=>[^\n]*?\binst\s+([A-Za-z_][A-Za-z0-9_-]*)/g;
    for (const match of source.matchAll(re)) out[Number(match[1])] = match[2]!;
  }
  return out;
}

/**
 * Channel id → bound role name (spec 133 decision 14 — vertical channel
 * list). Inverse of `roleChannels`.
 */
function channelRoles(ast: unknown, source: string): Record<number, string> {
  const out: Record<number, string> = {};
  const channels = (asRecord(ast)?.channels ?? null) as Array<{ id?: number; role?: string }> | null;
  if (Array.isArray(channels)) {
    for (const channel of channels) {
      if (typeof channel?.id === 'number' && channel?.role) out[channel.id] = channel.role;
    }
  }
  if (Object.keys(out).length === 0) {
    const re = /channel\s+(\d+)\s*=>[^\n]*?\brole\s+([A-Za-z_][A-Za-z0-9_-]*)/g;
    for (const match of source.matchAll(re)) out[Number(match[1])] = match[2]!;
  }
  return out;
}

/**
 * All authored instrument names from the AST (spec 133 decision 14 —
 * instrument dropdown on the Song page).
 */
function instrumentNames(ast: unknown): string[] {
  const insts = asRecord(ast)?.insts;
  if (!insts) return [];
  return Object.keys(insts).sort();
}

function itemFrom(name: string, repeat: number, detail: Detail): SongPageRoleItem {
  const measured = measure(name, detail, new Set());
  const item: SongPageRoleItem = {
    name,
    steps: measured.steps * Math.max(1, repeat),
    contour: measured.contour,
    kind: measured.kind,
  };
  if (measured.kind === 'seq') {
    item.patternCount = countPatterns(name, detail, new Set()) * Math.max(1, repeat);
  }
  return item;
}

function coerce(ast: unknown): SongPageModel | null {
  const sections = asRecord((ast as { sections?: unknown } | null)?.sections);
  if (!sections || Object.keys(sections).length === 0) return null;
  const detail = detailOf(ast);
  const forms = asRecord((ast as { forms?: unknown } | null)?.forms) ?? {};
  const outForms: SongPageModel['forms'] = {};
  for (const [name, form] of Object.entries(forms)) {
    const names = (form as { sectionNames?: unknown })?.sectionNames;
    outForms[name] = {
      sectionNames: Array.isArray(names) ? names.map((entry) => String(entry)) : [],
    };
  }
  const outSections: SongPageModel['sections'] = {};
  for (const [name, section] of Object.entries(sections)) {
    const roles = (section as { roles?: unknown })?.roles;
    const astRoles = detail.sections[name]?.roles;
    outSections[name] = {
      roles: Array.isArray(roles)
        ? roles.map((role, roleIndex) => {
          const entry = role as { role?: unknown; items?: unknown };
          const roleName = String(entry.role ?? '');
          const astItems = astRoles?.find((candidate) => candidate.role === roleName)?.items
            ?? astRoles?.[roleIndex]?.items;
          const items = Array.isArray(astItems) && astItems.length > 0
            ? astItems
            : (Array.isArray(entry.items) ? entry.items as SequenceItem[] : []);
          return {
            role: roleName,
            items: items
              .map((item) => itemFrom(String(item?.name ?? ''), Math.max(1, Math.floor(item?.repeat ?? 1)), detail))
              .filter((item) => item.name),
          };
        })
        : [],
    };
  }
  return {
    sections: outSections,
    forms: outForms,
    roleChannels: {},
    roleInstruments: {},
    channelInstruments: {},
    channelRoles: {},
    instrumentNames: [],
  };
}

/** Sections and forms for the Song page. Prefers a real parse AST, then the source. */
export function readSongPageModel(source: string, ast: unknown): SongPageModel {
  const direct = coerce(ast);
  let parsed: unknown = null;
  const astHasSteps = Boolean(asRecord(ast)?.patternEvents);
  if ((!direct || !astHasSteps) && source.trim()) {
    try {
      parsed = parseWithPeggy(source).ast;
    } catch {
      parsed = null;
    }
  }
  const model = direct ?? coerce(parsed);
  if (!model) {
    const names = listAuthoredSectionNames(source);
    if (names.length === 0) return EMPTY;
    const sections: SongPageModel['sections'] = {};
    const detailAst = parsed ?? ast;
    for (const name of names) sections[name] = { roles: [] };
    return {
      sections,
      forms: {},
      roleChannels: roleChannels(detailAst, source),
      roleInstruments: roleInstruments(detailAst, source),
      channelInstruments: channelInstruments(detailAst, source),
      channelRoles: channelRoles(detailAst, source),
      instrumentNames: instrumentNames(detailAst),
    };
  }
  const detailAst = astHasSteps ? ast : (parsed ?? ast);
  if (!direct) {
    const fromParse = coerce(detailAst);
    if (fromParse) {
      fromParse.roleChannels = roleChannels(detailAst, source);
      fromParse.roleInstruments = roleInstruments(detailAst, source);
      fromParse.channelInstruments = channelInstruments(detailAst, source);
      fromParse.channelRoles = channelRoles(detailAst, source);
      fromParse.instrumentNames = instrumentNames(detailAst);
    }
    return fromParse ?? model;
  }
  if (parsed && !astHasSteps) {
    const enriched = coerce(parsed);
    if (enriched) {
      enriched.roleChannels = roleChannels(parsed, source);
      enriched.roleInstruments = roleInstruments(parsed, source);
      enriched.channelInstruments = channelInstruments(parsed, source);
      enriched.channelRoles = channelRoles(parsed, source);
      enriched.instrumentNames = instrumentNames(parsed);
      return enriched;
    }
  }
  model.roleChannels = roleChannels(detailAst, source);
  model.roleInstruments = roleInstruments(detailAst, source);
  model.channelInstruments = channelInstruments(detailAst, source);
  model.channelRoles = channelRoles(detailAst, source);
  model.instrumentNames = instrumentNames(detailAst);
  return model;
}
