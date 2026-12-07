/**
 * Platform-agnostic definition writebacks for the 117 bank: duplicate, rename
 * and delete `pat` / `seq` definitions. Renames and deletes rewrite references
 * across nested sequences, section roles, Beginner `use` lists, aliases and
 * channel `seq` / `pat` lists without touching pattern bodies or instrument
 * lines.
 */

import type { AST, SequenceItem } from '@beatbax/engine';
import { listStatementSpans, type StatementSpan } from '@beatbax/engine/parser';
import { extractStatementText, insertPatternDefinition, lineColToOffset } from './pattern-editor-model.js';
import { suggestClonePatternName } from './pattern-naming.js';

export type DefinitionKind = 'pat' | 'seq';

export interface DefinitionWriteResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  /** New name for duplicate/rename. */
  name?: string;
}

interface ColumnEdit {
  line: number;
  col: number;
  len: number;
  text: string;
}

function newlineOf(source: string): string {
  return source.includes('\r\n') ? '\r\n' : '\n';
}

function splitLines(source: string): string[] {
  return source.split(/\r\n|\r|\n/);
}

/** Apply column edits (1-based line, 1-based column) descending by column. */
function applyColumnEdits(source: string, edits: ColumnEdit[]): string {
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const byLine = new Map<number, ColumnEdit[]>();
  for (const edit of edits) {
    if (edit.line < 1 || edit.line > lines.length) continue;
    const arr = byLine.get(edit.line) ?? [];
    arr.push(edit);
    byLine.set(edit.line, arr);
  }
  for (const [line, arr] of byLine) {
    arr.sort((a, b) => b.col - a.col);
    let text = lines[line - 1]!;
    for (const edit of arr) {
      const start = edit.col - 1;
      if (start < 0 || start + edit.len > text.length) continue;
      text = text.slice(0, start) + edit.text + text.slice(start + edit.len);
    }
    lines[line - 1] = text;
  }
  return lines.join(eol);
}

function findDefSpan(source: string, kind: DefinitionKind, name: string): StatementSpan | null {
  for (const span of listStatementSpans(source)) {
    if (span.kind === kind && span.name === name) return span;
  }
  return null;
}

function defBody(source: string, span: StatementSpan): string {
  const text = extractStatementText(source, span);
  const eq = text.indexOf('=');
  return eq < 0 ? '' : text.slice(eq + 1).trim();
}

function existingNames(source: string, kind: DefinitionKind): Set<string> {
  const names = new Set<string>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === kind) names.add(span.name);
  }
  return names;
}

function isIdentifier(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(name);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function suggestFreeName(base: string, existing: Set<string>): string {
  if (!existing.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

function itemRefEdits(items: SequenceItem[] | undefined, name: string, newName: string): ColumnEdit[] {
  const edits: ColumnEdit[] = [];
  for (const item of items ?? []) {
    if (item.name !== name || !item.loc) continue;
    edits.push({ line: item.loc.start.line, col: item.loc.start.column, len: name.length, text: newName });
  }
  return edits;
}

/** Channel `seq`/`pat` list token edits (source-aware). */
function channelRefEdits(source: string, ast: AST, name: string, newName: string): ColumnEdit[] {
  const edits: ColumnEdit[] = [];
  for (const channel of ast.channels ?? []) {
    if (!channel.loc) continue;
    const start = lineColToOffset(source, channel.loc.start.line, channel.loc.start.column);
    const end = lineColToOffset(source, channel.loc.end.line, channel.loc.end.column);
    const stmt = source.slice(start, end);
    const arrow = stmt.indexOf('=>');
    if (arrow < 0) continue;
    const rhs = stmt.slice(arrow + 2);
    const kw = rhs.match(/(?:^|\s)(seq|pat)\s+/);
    if (!kw || kw.index === undefined) continue;
    const listStart = kw.index + kw[0].length;
    const listText = rhs.slice(listStart).split(/#|\/\//)[0]!;
    const re = new RegExp(`\\b${escapeRegex(name)}\\b(?![A-Za-z0-9_-])`, 'g');
    let match: RegExpExecArray | null;
    while ((match = re.exec(listText)) !== null) {
      const col = channel.loc.start.column + arrow + 2 + listStart + match.index;
      edits.push({ line: channel.loc.start.line, col, len: name.length, text: newName });
    }
  }
  return edits;
}


function allRefEdits(source: string, ast: AST, name: string, newName: string): ColumnEdit[] {
  const edits: ColumnEdit[] = [];
  for (const items of Object.values(ast.sequenceItems ?? {})) {
    edits.push(...itemRefEdits(items, name, newName));
  }
  for (const section of Object.values(ast.sections ?? {})) {
    for (const role of section.roles ?? []) {
      edits.push(...itemRefEdits(role.items, name, newName));
    }
  }
  for (const alias of Object.values(ast.aliases ?? {})) {
    edits.push(...itemRefEdits(alias.items, name, newName));
  }
  edits.push(...channelRefEdits(source, ast, name, newName));
  return edits;
}

/** Containers that reference `name` and would become empty if it were removed. */
function emptyContainers(ast: AST, name: string): string[] {
  const empty: string[] = [];
  for (const [seqName, items] of Object.entries(ast.sequenceItems ?? {})) {
    if (items.some((item) => item.name === name) && !items.some((item) => item.name !== name)) {
      empty.push(`seq '${seqName}'`);
    }
  }
  for (const [sectionName, section] of Object.entries(ast.sections ?? {})) {
    for (const role of section.roles ?? []) {
      if (role.items.some((item) => item.name === name) && !role.items.some((item) => item.name !== name)) {
        empty.push(`section '${sectionName}' role '${role.role}'`);
      }
    }
  }
  for (const [aliasName, alias] of Object.entries(ast.aliases ?? {})) {
    if (alias.items.some((item) => item.name === name) && !alias.items.some((item) => item.name !== name)) {
      empty.push(`alias '${aliasName}'`);
    }
  }
  return empty;
}

/** RHS name tokens for `seq` / `pat` clause list (empty list is the empty array). */
function channelListTokens(stmt: string): { tokens: string[] } {
  const arrow = stmt.indexOf('=>');
  const rhs = arrow < 0 ? '' : stmt.slice(arrow + 2);
  const kw = rhs.match(/(?:^|\s)(seq|pat)\s+/);
  if (!kw || kw.index === undefined) return { tokens: [] };
  const listStart = kw.index + kw[0].length;
  const listText = rhs.slice(listStart).split(/#|\/\//)[0]!.trim();
  return { tokens: listText ? listText.split(/[\s,]+/).filter(Boolean) : [] };
}

/** Channel containers that would become empty after deleting `name`. */
function emptyChannelContainers(source: string, ast: AST, name: string): string[] {
  const empty: string[] = [];
  for (const channel of ast.channels ?? []) {
    if (!channel.loc) continue;
    const start = lineColToOffset(source, channel.loc.start.line, channel.loc.start.column);
    const end = lineColToOffset(source, channel.loc.end.line, channel.loc.end.column);
    const tokens = channelListTokens(source.slice(start, end)).tokens;
    const base = (token: string) => token.split(':')[0]!.trim().replace(/\*\d+$/, '');
    if (tokens.some((token) => base(token) === name) && !tokens.some((token) => base(token) !== name)) {
      empty.push(`channel ${channel.id}`);
    }
  }
  return empty;
}

function removeLine(source: string, line: number): string {
  const lines = splitLines(source);
  if (line < 1 || line > lines.length) return source;
  lines.splice(line - 1, 1);
  return lines.join(newlineOf(source));
}

/**
 * Rename a `pat`/`seq` definition and every reference to it. The definition
 * body, pattern note tokens and instrument lines are not touched.
 */
export function renameDefinition(
  source: string,
  ast: AST,
  kind: DefinitionKind,
  name: string,
  newName: string,
): DefinitionWriteResult {
  const span = findDefSpan(source, kind, name);
  if (!span) return { ok: false, reason: `${kind} '${name}' is not defined.`, nextSource: source };
  const clean = newName.trim();
  if (!isIdentifier(clean)) {
    return { ok: false, reason: 'Name must start with a letter or underscore.', nextSource: source };
  }
  if (clean !== name && existingNames(source, kind).has(clean)) {
    return { ok: false, reason: `${kind} '${clean}' already exists.`, nextSource: source };
  }

  const stmt = extractStatementText(source, span);
  const head = stmt.match(/^(?:pat|seq)\s+[A-Za-z_][A-Za-z0-9_-]*/);
  const nameIndex = head ? head[0].lastIndexOf(name) : 0;
  const edits: ColumnEdit[] = [
    { line: span.loc.start.line, col: span.loc.start.column + nameIndex, len: name.length, text: clean },
    ...allRefEdits(source, ast, name, clean),
  ];
  return { ok: true, nextSource: applyColumnEdits(source, edits), name: clean };
}

/** Duplicate a `pat`/`seq` definition (unused copy; no reference is added). */
export function duplicateDefinition(
  source: string,
  ast: AST,
  kind: DefinitionKind,
  name: string,
  newName?: string,
): DefinitionWriteResult {
  const span = findDefSpan(source, kind, name);
  if (!span) return { ok: false, reason: `${kind} '${name}' is not defined.`, nextSource: source };
  const body = defBody(source, span) || '.';
  const existing = existingNames(source, kind);
  const clean = newName?.trim();
  const next = clean && isIdentifier(clean) ? clean : (kind === 'pat'
    ? suggestClonePatternName(name, existing)
    : suggestFreeName(name, existing));
  if (!isIdentifier(next)) {
    return { ok: false, reason: 'Name must start with a letter or underscore.', nextSource: source };
  }
  if (existing.has(next)) {
    return { ok: false, reason: `${kind} '${next}' already exists.`, nextSource: source };
  }

  if (kind === 'pat') {
    return { ok: true, nextSource: insertPatternDefinition(source, next, body), name: next };
  }

  const lines = splitLines(source);
  const insertAt = span.loc.end.line; // after the copied seq definition line
  const eol = newlineOf(source);
  lines.splice(insertAt, 0, `seq ${next} = ${body}`);
  return { ok: true, nextSource: lines.join(eol), name: next };
}

/**
 * Delete a `pat`/`seq` definition and its references. Refused (with reasons)
 * when any reference container would become empty.
 */
export function deleteDefinition(
  source: string,
  ast: AST,
  kind: DefinitionKind,
  name: string,
): DefinitionWriteResult {
  const span = findDefSpan(source, kind, name);
  if (!span) return { ok: false, reason: `${kind} '${name}' is not defined.`, nextSource: source };

  const empty = [...emptyContainers(ast, name), ...emptyChannelContainers(source, ast, name)];
  if (empty.length > 0) {
    return {
      ok: false,
      reason: `Deleting '${name}' would leave ${empty.join(', ')} empty.`,
      nextSource: source,
    };
  }

  const withRefsRemoved = applyColumnEdits(source, allRefEdits(source, ast, name, ''));
  return { ok: true, nextSource: removeLine(withRefsRemoved, span.loc.start.line) };
}

