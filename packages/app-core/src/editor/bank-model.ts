/**
 * Pure bank model for the 117 bank drawer.
 *
 * Lists authored patterns and sequences (plus generated `<section>_<role>`
 * sequences, read-only) with timeline usage counts, Unused detection, and an
 * all-rest silence flag. Usage follows the same occurrence model as the
 * Pattern Grid: each arranged channel reference is one root; nested sequence
 * and repetition expansions multiply the weight of the leaves they contain.
 */

import type { AST, SequenceItem } from '@beatbax/engine';
import { listStatementSpans, parse } from '@beatbax/engine/parser';
import { patternStepCount } from './pattern-editor-model.js';
import { collectLocalInstNames, instrumentUsageCounts } from './instrument-editor-writeback.js';

export interface PatternBankEntry {
  kind: 'pattern';
  name: string;
  /** Number of timeline occurrences after expanding nested sequences and repeats. */
  usageCount: number;
  /** True when every consuming step is a rest and there is at least one step. */
  silence: boolean;
  /** Expanded sixteenth-note step count (0 for an empty pattern). */
  lengthSteps: number;
}

export interface SequenceBankEntry {
  kind: 'sequence';
  name: string;
  /** Number of timeline occurrences after expanding nested sequences and repeats. */
  usageCount: number;
  /** Generated `<section>_<role>` sequence; read-only and tagged in the UI. */
  generated: boolean;
  readOnly: boolean;
  readOnlyReason?: string;
}

/**
 * One instrument in the drawer's Instruments group (spec 131 instrument
 * scope, pulled forward 2027-01-01 with the 128 Visual Mode redesign).
 */
export interface InstrumentBankEntry {
  kind: 'instrument';
  name: string;
  /** Raw type id from the `inst` definition (e.g. 'pulse1'); '' when unknown. */
  type: string;
  /** Channel `inst` refs + pattern INS markers (128 T000 projection). */
  usageCount: number;
  /** First channel bound to this instrument (drives the row colour), or null. */
  channelId: number | null;
  /** Defined outside this song (local:/github:/https: import) — read-only. */
  imported: boolean;
}

export interface BankModel {
  patterns: PatternBankEntry[];
  sequences: SequenceBankEntry[];
  instruments: InstrumentBankEntry[];
}

export interface PatternSilenceInfo {
  /** True when every step is a rest and there is at least one step (sustain-only is NOT silence). */
  silence: boolean;
  /** Expanded sixteenth-note step count (0 for an empty pattern). */
  lengthSteps: number;
}

/**
 * Per-authored-pattern silence/length lookup shared by the bank drawer, the
 * Pattern Grid blocks and the step editor (FR-009). Keyed by pattern name.
 */
export function collectPatternSilence(source: string, ast: AST | null | undefined): Map<string, PatternSilenceInfo> {
  const out = new Map<string, PatternSilenceInfo>();
  if (!ast) return out;
  for (const span of listStatementSpans(source)) {
    if (span.kind !== 'pat' || !span.name) continue;
    const events = ast.patternEvents?.[span.name];
    out.set(span.name, {
      silence: events ? isAllRest(events) : isAllRestFromTokens(ast.pats?.[span.name]),
      lengthSteps: events ? patternStepCount(events) : (ast.pats?.[span.name]?.length ?? 0),
    });
  }
  return out;
}

interface UsageEdge {
  name: string;
  repeat: number;
}

function tokenRepeat(token: string): { base: string; repeat: number } {
  const t = token.trim();
  const m = t.match(/^(.+?)\s*\*\s*(\d+)$/);
  if (!m) return { base: t, repeat: 1 };
  const repeat = Math.max(1, Math.floor(Number(m[2]) || 1));
  return { base: m[1].trim(), repeat };
}

/** Per-name sequence children (repeats preserved) from structured items or flat names. */
function buildSeqEdges(ast: AST): Map<string, UsageEdge[]> {
  const edges = new Map<string, UsageEdge[]>();
  const names = new Set<string>([
    ...Object.keys(ast.sequenceItems ?? {}),
    ...Object.keys(ast.seqs ?? {}),
  ]);
  for (const name of names) {
    const structured = ast.sequenceItems?.[name];
    if (Array.isArray(structured)) {
      edges.set(name, structured.map((item: SequenceItem) => ({
        name: item.name,
        repeat: Math.max(1, Math.floor(item.repeat ?? 1)),
      })));
      continue;
    }
    const flat = ast.seqs?.[name];
    if (Array.isArray(flat)) {
      edges.set(name, flat.map((token: string) => {
        const { base, repeat } = tokenRepeat(String(token));
        return { name: base.split(':')[0]!.trim(), repeat };
      }));
    }
  }
  return edges;
}

/** Authored sequence names, from statement spans. */
function authoredSeqNames(source: string): Set<string> {
  const names = new Set<string>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'seq') names.add(span.name);
  }
  return names;
}

/** Channel roots: each arranged occurrence is one root (repeats expanded). */
function channelRoots(ast: AST): string[] {
  const roots: string[] = [];
  for (const channel of ast.channels ?? []) {
    const tokens: string[] = Array.isArray((channel as unknown as { seqSpecTokens?: unknown }).seqSpecTokens)
      ? ((channel as unknown as { seqSpecTokens: string[] }).seqSpecTokens)
      : typeof channel.pat === 'string'
        ? channel.pat.split(/[\s,]+/).filter(Boolean)
        : [];
    for (const token of tokens) {
      const { base, repeat } = tokenRepeat(token);
      const name = base.split(':')[0]!.trim();
      if (!name) continue;
      for (let i = 0; i < repeat; i++) roots.push(name);
    }
  }
  return roots;
}

function isAllRest(events: readonly { kind?: string; value?: string }[] | undefined): boolean {
  if (!events || events.length === 0) return false;
  let sawStep = false;
  for (const ev of events) {
    const kind = String(ev.kind ?? '');
    if (kind === 'inline-inst' || kind === 'temp-inst') continue;
    sawStep = true;
    if (kind !== 'rest' || ev.value !== '.') return false;
  }
  return sawStep;
}

function isAllRestFromTokens(tokens: readonly string[] | undefined): boolean {
  if (!tokens || tokens.length === 0) return false;
  let sawStep = false;
  for (const token of tokens) {
    const t = String(token).trim();
    if (!t || /^inst(?:\s|\()/i.test(t)) continue;
    sawStep = true;
    if (t !== '.') return false;
  }
  return sawStep;
}

function hasPatternEvents(ast: unknown): ast is AST {
  if (!ast || typeof ast !== 'object') return false;
  const events = (ast as { patternEvents?: unknown }).patternEvents;
  return !!events && typeof events === 'object';
}

/**
 * The drawer is updated from parse:success, which also fires for a resolved
 * SongModel (no `patternEvents`, `pats`, or `seqs`). Use a real parse AST when
 * one was passed; otherwise parse the source. Returns null when there is
 * nothing to list, so a caller can keep the previous model.
 */
export function resolveBankAst(source: string, ast: unknown): AST | null {
  if (hasPatternEvents(ast)) return ast;
  if (!source.trim()) return null;
  try {
    return parse(source);
  } catch {
    return null;
  }
}

/**
 * Build the bank model for the current source and parsed AST. Deterministic:
 * entries are sorted by name, and usage is computed once per root occurrence.
 * A missing AST yields an empty model.
 */
export function buildBankModel(source: string, ast: AST | null | undefined): BankModel {
  if (!ast) return { patterns: [], sequences: [], instruments: [] };
  const edges = buildSeqEdges(ast);
  const authoredSeq = authoredSeqNames(source);
  const authoredPatterns = new Set<string>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') authoredPatterns.add(span.name);
  }

  const patternUsage = new Map<string, number>();
  const seqUsage = new Map<string, number>();

  const visit = (name: string, weight: number, visiting: Set<string>): void => {
    if (!name || weight <= 0) return;
    if (authoredPatterns.has(name) || !edges.has(name)) {
      patternUsage.set(name, (patternUsage.get(name) ?? 0) + weight);
      return;
    }
    if (visiting.has(name)) return;
    seqUsage.set(name, (seqUsage.get(name) ?? 0) + weight);
    visiting.add(name);
    for (const edge of edges.get(name) ?? []) {
      visit(edge.name, weight * edge.repeat, visiting);
    }
    visiting.delete(name);
  };

  for (const root of channelRoots(ast)) visit(root, 1, new Set());

  const allSeqNames = new Set<string>([
    ...Object.keys(ast.sequenceItems ?? {}),
    ...Object.keys(ast.seqs ?? {}),
  ]);
  const sequences: SequenceBankEntry[] = [...allSeqNames]
    .filter((name) => name)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const generated = !authoredSeq.has(name);
      return {
        kind: 'sequence' as const,
        name,
        usageCount: seqUsage.get(name) ?? 0,
        generated,
        readOnly: generated,
        readOnlyReason: generated ? 'Generated from a section role; edit the section instead.' : undefined,
      };
    });

  const silenceByName = collectPatternSilence(source, ast);
  const patterns: PatternBankEntry[] = [...authoredPatterns]
    .filter((name) => name)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const info = silenceByName.get(name) ?? { silence: false, lengthSteps: 0 };
      return {
        kind: 'pattern' as const,
        name,
        usageCount: patternUsage.get(name) ?? 0,
        silence: info.silence,
        lengthSteps: info.lengthSteps,
      };
    });

  // Instruments group (spec 131 instrument scope): every `inst` in the AST
  // with its type, usage (channel refs + INS markers via the shared 128 T000
  // projection), first bound channel (row colour) and imported (read-only)
  // flag from the local source.
  const instUsage = instrumentUsageCounts(ast, source);
  const localInstNames = collectLocalInstNames(source);
  const channelByInst = new Map<string, number>();
  for (const channel of ast.channels ?? []) {
    const c = channel as { id?: number; inst?: string };
    if (
      typeof c?.id === 'number'
      && typeof c.inst === 'string'
      && c.inst
      && !channelByInst.has(c.inst)
    ) {
      channelByInst.set(c.inst, c.id);
    }
  }
  const instDefs = (ast as { insts?: Record<string, { type?: unknown }> }).insts ?? {};
  const instruments: InstrumentBankEntry[] = Object.keys(instDefs)
    .filter((name) => name)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({
      kind: 'instrument' as const,
      name,
      type: String(instDefs[name]?.type ?? ''),
      usageCount: instUsage.get(name) ?? 0,
      channelId: channelByInst.get(name) ?? null,
      imported: !localInstNames.has(name),
    }));

  return { patterns, sequences, instruments };
}

