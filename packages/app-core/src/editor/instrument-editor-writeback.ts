/**
 * Source writeback for a single `inst` line. Preserves trailing comments.
 */

import type { InstrumentNode } from '@beatbax/engine';
import { serializeInstrument } from '@beatbax/engine';
import { parse } from '@beatbax/engine/parser';
import {
  formatSubPatternSource,
  parseSubPatternRows,
  type SubPatternRowLike,
} from './subpat-format.js';

/**
 * Peggy `IdentChar` — `[A-Za-z0-9_\-]`. Word-boundary `\b` is wrong here because
 * `-` is not a JS word char, so names ending in `-` never get a trailing `\b`.
 */
const IDENT_CHAR = 'A-Za-z0-9_-';

/**
 * Prefer CRLF when the source already uses it. Joining with `\n` alone would
 * rewrite every line on Windows songs and jump the Monaco view (scroll, folds,
 * CodeLens) even for a one-line instrument edit.
 */
export function detectNewline(source: string): '\n' | '\r\n' {
  return source.includes('\r\n') ? '\r\n' : '\n';
}

export function joinSourceLines(lines: string[], source: string): string {
  return lines.join(detectNewline(source));
}

export function splitTrailingComment(line: string): { code: string; comment: string } {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[' || ch === '{') depth++;
    if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    if (ch === '#' && depth === 0) {
      return { code: line.slice(0, i).trimEnd(), comment: line.slice(i) };
    }
  }
  return { code: line, comment: '' };
}

export function collectLocalInstNames(source: string): Set<string> {
  const names = new Set<string>();
  for (const line of source.split(/\r?\n/)) {
    // Peggy Identifier; stop at first non-IdentChar (no `\b`).
    const m = line.match(new RegExp(`^\\s*inst\\s+([A-Za-z_][${IDENT_CHAR}]*)`));
    if (m) names.add(m[1]!);
  }
  return names;
}

/** `inst <name>` at line start; name ends at Peggy IdentChar boundary. */
function instDefNameRe(name: string): RegExp {
  return new RegExp(`^\\s*inst\\s+${escapeRegExp(name)}(?![${IDENT_CHAR}])`);
}

/** Whole-token match for an instrument identifier (not a prefix of a longer ident). */
function instNameTokenRe(name: string, flags = ''): RegExp {
  const esc = escapeRegExp(name);
  return new RegExp(`(?<![${IDENT_CHAR}])${esc}(?![${IDENT_CHAR}])`, flags);
}

/** Statement keywords that are not pat-shorthand (`name = …`). */
const STATEMENT_PREFIX_RE = /^(chip|bpm|volume|time|stepsPerBar|ticksPerStep|scale|song|import|inst|effect|subpat|pat|seq|channel|play|export)\b/;

function isPatternLine(code: string): boolean {
  const t = code.trimStart();
  if (/^pat\b/.test(t)) return true;
  if (STATEMENT_PREFIX_RE.test(t)) return false;
  return /^[A-Za-z_][A-Za-z0-9_-]*\s*=/.test(t);
}

/**
 * Rewrite only real instrument references: `inst name`, `inst(name)`, `inst(name,N)`,
 * and bare hit tokens in a pattern RHS. Skip declarations (`subpat name =`, `pat name =`,
 * `seq name =`), `subpat=` links, and quoted values.
 */
function rewriteInstrumentRefsInCode(code: string, oldName: string, newName: string): string {
  if (!oldName || oldName === newName) return code;
  if (isPatternLine(code)) {
    const { head, tail } = splitAtFirstUnquotedEquals(code);
    const nextHead = rewriteInstFormsInCode(head, oldName, newName);
    if (tail == null) return nextHead;
    return nextHead + rewriteInstFormsInCode(tail, oldName, newName, { bareHits: true });
  }
  return rewriteInstFormsInCode(code, oldName, newName);
}

function lineHasInstrumentRef(code: string, name: string): boolean {
  return rewriteInstrumentRefsInCode(code, name, `${name}_`) !== code;
}

function splitAtFirstUnquotedEquals(code: string): { head: string; tail: string | null } {
  let i = 0;
  while (i < code.length) {
    if (code.startsWith('"""', i)) {
      const end = code.indexOf('"""', i + 3);
      if (end < 0) return { head: code, tail: null };
      i = end + 3;
      continue;
    }
    const ch = code[i]!;
    if (ch === '"' || ch === "'") {
      const end = code.indexOf(ch, i + 1);
      if (end < 0) return { head: code, tail: null };
      i = end + 1;
      continue;
    }
    if (ch === '=') return { head: code.slice(0, i + 1), tail: code.slice(i + 1) };
    i += 1;
  }
  return { head: code, tail: null };
}

function rewriteInstFormsInCode(
  code: string,
  oldName: string,
  newName: string,
  opts?: { bareHits?: boolean },
): string {
  let out = '';
  let i = 0;
  let atLineStart = true;
  while (i < code.length) {
    if (code.startsWith('"""', i)) {
      const end = code.indexOf('"""', i + 3);
      if (end < 0) return out + code.slice(i);
      out += code.slice(i, end + 3);
      i = end + 3;
      atLineStart = false;
      continue;
    }
    const ch = code[i]!;
    if (ch === '"' || ch === "'") {
      const end = code.indexOf(ch, i + 1);
      if (end < 0) return out + code.slice(i);
      out += code.slice(i, end + 1);
      i = end + 1;
      atLineStart = false;
      continue;
    }
    let j = i + 1;
    while (j < code.length && code[j] !== '"' && code[j] !== "'" && !code.startsWith('"""', j)) j++;
    out += rewriteInstFormsUnquoted(code.slice(i, j), oldName, newName, {
      skipLeadingInstDef: atLineStart,
      bareHits: opts?.bareHits === true,
    });
    i = j;
    atLineStart = false;
  }
  return out;
}

function rewriteInstFormsUnquoted(
  text: string,
  oldName: string,
  newName: string,
  opts: { skipLeadingInstDef: boolean; bareHits: boolean },
): string {
  const esc = escapeRegExp(oldName);
  const bound = `(?![${IDENT_CHAR}])`;
  let next = text.replace(new RegExp(`\\binst\\((\\s*)${esc}${bound}`, 'g'), `inst($1${newName}`);
  next = next.replace(new RegExp(`\\binst(\\s+)${esc}${bound}`, 'g'), (match, ws: string, offset: number) => {
    const before = next.slice(0, offset);
    if (opts.skipLeadingInstDef && /^\s*$/.test(before)) return match;
    return `inst${ws}${newName}`;
  });
  if (opts.bareHits) {
    next = next.replace(instNameTokenRe(oldName, 'g'), newName);
  }
  return next;
}

export function findInstLineIndex(source: string, name: string): number {
  const lines = source.split(/\r?\n/);
  const re = instDefNameRe(name);
  return lines.findIndex((line) => re.test(line));
}

/** `subpat <name>` at line start; name ends at Peggy IdentChar boundary. */
function subpatDefNameRe(name: string): RegExp {
  return new RegExp(`^\\s*subpat\\s+${escapeRegExp(name)}(?![${IDENT_CHAR}])`);
}

export function findSubpatLineIndex(source: string, name: string): number {
  if (!name) return -1;
  const lines = source.split(/\r?\n/);
  const re = subpatDefNameRe(name);
  return lines.findIndex((line) => re.test(line));
}

export function collectLocalSubpatNames(source: string): Set<string> {
  const names = new Set<string>();
  const re = new RegExp(`^\\s*subpat\\s+([A-Za-z_][${IDENT_CHAR}]*)`);
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(re);
    if (match) names.add(match[1]!);
  }
  return names;
}

function isTopLevelStatement(trimmed: string): boolean {
  if (STATEMENT_PREFIX_RE.test(trimmed)) return true;
  return /^[A-Za-z_][A-Za-z0-9_-]*\s*=/.test(trimmed);
}

/** Exclusive end line of a `subpat` block. Stops before the next statement. */
function subpatBlockEnd(lines: string[], start: number): number {
  let end = start + 1;
  for (let i = start + 1; i < lines.length; i++) {
    const { code } = splitTrailingComment(lines[i] ?? '');
    const trimmed = code.trim();
    if (!trimmed) continue;
    if (isTopLevelStatement(trimmed)) break;
    end = i + 1;
  }
  return end;
}

/** One source line can hold several space- or comma-separated rows. A new line starts a new row. */
function rowsOnSubpatLine(code: string): SubPatternRowLike[] | null {
  const trimmed = code.trim();
  if (!trimmed) return [];
  return parseSubPatternRows(trimmed);
}

/** Rows currently stored in a `subpat` block, or null when the name or text cannot be read. */
export function readSubpatRows(source: string, name: string): SubPatternRowLike[] | null {
  const start = findSubpatLineIndex(source, name);
  if (start < 0) return null;
  const lines = source.split(/\r?\n/);
  const end = subpatBlockEnd(lines, start);
  const rows: SubPatternRowLike[] = [];
  const header = splitTrailingComment(lines[start] ?? '').code;
  const eq = header.indexOf('=');
  const inline = eq >= 0 ? header.slice(eq + 1) : '';
  const chunks = [inline];
  for (let i = start + 1; i < end; i++) chunks.push(splitTrailingComment(lines[i] ?? '').code);
  for (const chunk of chunks) {
    const part = rowsOnSubpatLine(chunk);
    if (!part) return null;
    rows.push(...part);
  }
  return rows;
}

function canonicalSubpatRows(rows: SubPatternRowLike[]): string {
  return formatSubPatternSource('row', rows);
}

/**
 * Replace an existing `subpat` block. Refuses a zero-row table (the parser rejects it).
 * A trailing comment on the `subpat name =` line is kept.
 */
export function replaceSubpatBlock(
  source: string,
  name: string,
  rows: SubPatternRowLike[],
): { next: string; ok: boolean } {
  if (!name || !rows.length) return { next: source, ok: false };
  const start = findSubpatLineIndex(source, name);
  if (start < 0) return { next: source, ok: false };
  const lines = source.split(/\r?\n/);
  const end = subpatBlockEnd(lines, start);
  const { comment } = splitTrailingComment(lines[start] ?? '');
  const formatted = formatSubPatternSource(name, rows).split('\n');
  if (comment && formatted[0]) formatted[0] = `${formatted[0]} ${comment}`;
  lines.splice(start, end - start, ...formatted);
  return { next: joinSourceLines(lines, source), ok: true };
}

/** Insert a new `subpat` block immediately above `beforeInst`, or above the first `inst`. */
export function insertSubpatBlock(
  source: string,
  name: string,
  rows: SubPatternRowLike[],
  beforeInst?: string,
): { next: string; ok: boolean } {
  if (!name || !isValidInstName(name) || !rows.length) return { next: source, ok: false };
  if (findSubpatLineIndex(source, name) >= 0) return { next: source, ok: false };
  const lines = source.split(/\r?\n/);
  let at = beforeInst ? findInstLineIndex(source, beforeInst) : -1;
  if (at < 0) at = lines.findIndex((line) => /^\s*inst\s+/.test(line));
  if (at < 0) at = lines.length;
  lines.splice(at, 0, ...formatSubPatternSource(name, rows).split('\n'));
  return { next: joinSourceLines(lines, source), ok: true };
}

/**
 * Insert or replace the named block so it matches `node.subpatRows`.
 * Leaves the block alone when `subpat` is unset, or when the file already matches.
 * Does not delete a block when `subpat` is cleared — callers drop `subpat=` via `replaceInstLine`.
 */
export function syncSubpatBlock(
  source: string,
  node: InstrumentNode,
  beforeInst?: string,
): { next: string; ok: boolean; error?: string } {
  const name = typeof node.subpat === 'string' ? node.subpat.trim() : '';
  if (!name) return { next: source, ok: true };
  const rows = Array.isArray(node.subpatRows) ? node.subpatRows as SubPatternRowLike[] : [];
  if (!rows.length) {
    return { next: source, ok: false, error: 'A subpattern needs at least one row.' };
  }
  if (findSubpatLineIndex(source, name) < 0) {
    return insertSubpatBlock(source, name, rows, beforeInst);
  }
  const existing = readSubpatRows(source, name);
  if (existing && canonicalSubpatRows(existing) === canonicalSubpatRows(rows)) {
    return { next: source, ok: true };
  }
  return replaceSubpatBlock(source, name, rows);
}

export function replaceInstLine(
  source: string,
  name: string,
  node: InstrumentNode,
  fieldOrder?: string[],
): { next: string; ok: boolean } {
  const lines = source.split(/\r?\n/);
  const idx = findInstLineIndex(source, name);
  if (idx < 0) return { next: source, ok: false };
  const { comment } = splitTrailingComment(lines[idx]!);
  const serialized = serializeInstrument(name, node, { fieldOrder });
  lines[idx] = comment ? `${serialized} ${comment}` : serialized;
  return { next: joinSourceLines(lines, source), ok: true };
}

export function insertInstLine(source: string, serialized: string, afterName?: string): string {
  const lines = source.split(/\r?\n/);
  if (afterName) {
    const idx = findInstLineIndex(source, afterName);
    if (idx >= 0) {
      lines.splice(idx + 1, 0, serialized);
      return joinSourceLines(lines, source);
    }
  }
  let lastInst = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*inst\s+/.test(lines[i]!)) lastInst = i;
  }
  if (lastInst >= 0) {
    lines.splice(lastInst + 1, 0, serialized);
    return joinSourceLines(lines, source);
  }
  let chipIdx = lines.findIndex((l) => /^\s*chip\s+/.test(l));
  if (chipIdx < 0) chipIdx = 0;
  lines.splice(chipIdx + 1, 0, serialized);
  return joinSourceLines(lines, source);
}

export function deleteInstLine(source: string, name: string): string {
  const lines = source.split(/\r?\n/);
  const idx = findInstLineIndex(source, name);
  if (idx < 0) return source;
  lines.splice(idx, 1);
  return joinSourceLines(lines, source);
}

/**
 * Insert a copy of the persisted `inst` definition under a unique name.
 * Uses the source line (not panel draft) so invalid withheld edits are not written.
 */
export function duplicateInstLine(
  source: string,
  name: string,
  existing?: Set<string>,
): { next: string; newName: string; body: string; ok: boolean } {
  const idx = findInstLineIndex(source, name);
  if (idx < 0) return { next: source, newName: name, body: '', ok: false };

  const names = existing ?? collectLocalInstNames(source);
  const lines = source.split(/\r?\n/);
  const { code } = splitTrailingComment(lines[idx]!);
  const newName = uniqueInstName(name, names);
  const nextCode = code.replace(
    new RegExp(`^(\\s*inst\\s+)${escapeRegExp(name)}(?![${IDENT_CHAR}])`),
    `$1${newName}`,
  );
  if (nextCode === code) return { next: source, newName: name, body: '', ok: false };

  const bodyMatch = nextCode.match(/^\s*inst\s+\S+\s+(.*)$/);
  const body = (bodyMatch?.[1] ?? '').trim();
  return {
    next: insertInstLine(source, nextCode.trim(), name),
    newName,
    body,
    ok: true,
  };
}

export function uniqueInstName(base: string, existing: Set<string>): string {
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** Peggy `Identifier` — `[A-Za-z_][A-Za-z0-9_\-]*` (grammar.peggy). */
const INST_NAME_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;

/** True when `name` is a valid `inst` identifier (Peggy Identifier). */
export function isValidInstName(name: string): boolean {
  return INST_NAME_RE.test(name);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Rename an `inst` definition. When `updateReferences` is true, also rewrites
 * instrument-reference syntax: channel `inst` clauses, inline `inst(…)` /
 * `inst name`, seq `:inst(name)`, and bare hit tokens in pattern bodies.
 * Declarations (`subpat`/`pat`/`seq`/`effect` names), `subpat=` links, quoted
 * values, and comments are left unchanged.
 */
export function renameInstrumentInSource(
  source: string,
  oldName: string,
  newName: string,
  options?: { updateReferences?: boolean },
): { next: string; ok: boolean } {
  if (!oldName || !newName || oldName === newName || !isValidInstName(newName)) {
    return { next: source, ok: false };
  }
  const idx = findInstLineIndex(source, oldName);
  if (idx < 0) return { next: source, ok: false };

  const lines = source.split(/\r?\n/);
  const { code: defCode, comment: defComment } = splitTrailingComment(lines[idx]!);
  const nextDef = defCode.replace(
    new RegExp(`^(\\s*inst\\s+)${escapeRegExp(oldName)}(?![${IDENT_CHAR}])`),
    `$1${newName}`,
  );
  // Fail closed if the def token did not rewrite (e.g. stale `\b` boundaries).
  if (nextDef === defCode) return { next: source, ok: false };
  lines[idx] = defComment ? `${nextDef} ${defComment}` : nextDef;

  if (options?.updateReferences) {
    for (let i = 0; i < lines.length; i++) {
      if (i === idx) continue;
      const { code, comment } = splitTrailingComment(lines[i]!);
      if (!code) continue; // full-line comment — leave unchanged
      const nextCode = rewriteInstrumentRefsInCode(code, oldName, newName);
      lines[i] = comment ? `${nextCode} ${comment}` : nextCode;
    }
  }

  return { next: joinSourceLines(lines, source), ok: true };
}

/**
 * True when `name` is used as instrument-reference syntax (channel `inst`
 * clauses, inline `inst(…)`, or bare hit tokens in pattern bodies).
 * The `inst` definition, other declarations, `subpat=` links, quoted values,
 * and comments do not count.
 */
export function instIsReferenced(source: string, name: string): boolean {
  if (!name) return false;
  for (const line of source.split(/\r?\n/)) {
    if (instDefNameRe(name).test(line)) continue;
    const { code } = splitTrailingComment(line);
    if (code && lineHasInstrumentRef(code, name)) return true;
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  return value as Record<string, unknown>;
}

/**
 * Used ×N per instrument name (spec 128 FR-007; shared with 131 T000 — build
 * once, consume in both). Counts channel `inst` bindings, pattern INS
 * markers (`inst name` / `inst(name[,N])` events) and bare hit tokens whose
 * value matches a known instrument name (Game Boy drum convention — without
 * these the drawer would tag referenced instruments "Unused" while the
 * delete gate still sees them). Channel refs come from the AST `channels`
 * array, with the same source-regex fallback as song-page-model's
 * `channelInstruments`. Pattern events come from `patternEvents`; when the
 * passed AST is a resolved SongModel without them (the instrument editor
 * prefers `resolvedAst`), the source is parsed so local pattern markers
 * still count. Instruments with no references are absent from the map; a
 * song without instruments yields an empty map.
 */
export function instrumentUsageCounts(ast: unknown, source: string): Map<string, number> {
  const counts = new Map<string, number>();
  const bump = (name: unknown): void => {
    if (typeof name !== 'string' || !name) return;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  };

  const suppliedRecord = asRecord(ast);
  let record = suppliedRecord;

  const channels = record?.channels;
  if (Array.isArray(channels) && channels.length > 0) {
    for (const channel of channels) {
      bump((channel as { inst?: unknown } | null)?.inst);
    }
  } else {
    for (const match of source.matchAll(/channel\s+\d+\s*=>[^\n]*?\binst\s+([A-Za-z_][A-Za-z0-9_-]*)/g)) {
      bump(match[1]);
    }
  }

  let patternEvents = record?.patternEvents;
  if ((!patternEvents || typeof patternEvents !== 'object') && source.trim()) {
    try {
      record = asRecord(parse(source));
      patternEvents = record?.patternEvents;
    } catch {
      patternEvents = null;
    }
  }
  // Bare hit tokens only count when they name a known instrument. The source
  // reparse above replaces `record`, so union the supplied AST's instrument
  // names too — a resolved SongModel carries imported instruments in `insts`
  // that have no local `inst` line, and bare hits referencing them must still
  // count.
  const knownNames = new Set<string>([
    ...Object.keys((suppliedRecord?.insts as Record<string, unknown> | undefined) ?? {}),
    ...Object.keys((record?.insts as Record<string, unknown> | undefined) ?? {}),
    ...collectLocalInstNames(source),
  ]);
  if (patternEvents && typeof patternEvents === 'object') {
    for (const events of Object.values(patternEvents)) {
      if (!Array.isArray(events)) continue;
      for (const ev of events) {
        const kind = (ev as { kind?: unknown } | null)?.kind;
        if (kind === 'inline-inst' || kind === 'temp-inst') {
          bump((ev as { name?: unknown } | null)?.name);
        } else if (kind === 'token') {
          const value = (ev as { value?: unknown } | null)?.value;
          if (typeof value === 'string' && knownNames.has(value)) bump(value);
        }
      }
    }
  }

  return counts;
}
