/**
 * Platform-agnostic writeback for `song <key> "<value>"` metadata lines
 * (spec 124). Mirrors the New Song Wizard's quoting (`JSON.stringify`) and
 * tag normalization (comma-split / trim / `', '`-join). Insert position for a
 * missing key: after the last existing `song` line if one exists, else right
 * after the leading header block (comment + `chip`/`bpm`/… directives) —
 * exactly where the wizard emits metadata lines.
 */

export type SongMetaKey = 'name' | 'artist' | 'description' | 'tags';

const SONG_META_KEYS: ReadonlySet<string> = new Set(['name', 'artist', 'description', 'tags']);

export interface SongMetaWriteResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
}

function newlineOf(source: string): string {
  return source.includes('\r\n') ? '\r\n' : '\n';
}

function splitLines(source: string): string[] {
  return source.split(/\r\n|\r|\n/);
}

/** Match a `song <key> "<value>"` line. Captures the key. */
const SONG_META_RE = /^(\s*)song\s+([A-Za-z_][A-Za-z0-9_-]*)\s+/;

interface SongMetaLine {
  lineIndex: number;
  key: string;
}

function findSongMetaLines(lines: string[]): SongMetaLine[] {
  const out: SongMetaLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = SONG_META_RE.exec(lines[i]!);
    if (m && SONG_META_KEYS.has(m[2]!)) {
      out.push({ lineIndex: i, key: m[2]! });
    }
  }
  return out;
}

/**
 * Find the insertion line index for a new `song` line when no metadata block
 * exists: right after the leading header block (blank lines, comments, and
 * top-level directives like `chip`/`bpm`/`time`/`volume`/`scale`).
 */
function findHeaderEndIndex(lines: string[]): number {
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed === '') continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) { idx = i + 1; continue; }
    // Top-level directive keywords that belong to the header block.
    if (/^(chip|bpm|time|volume|scale|stepsPerBar)\b/.test(trimmed)) { idx = i + 1; continue; }
    break;
  }
  return idx;
}

/**
 * Serialize a metadata value for the `song <key> <value>` line.
 * Returns null when the value cannot be represented in the grammar:
 * multiline values containing `"""` cannot use TripleString, and
 * JSON.stringify newlines are corrupted by the parser's DoubleChar rule.
 */
function quoteValue(value: string): string | null {
  // The grammar's DoubleChar rule drops backslashes without interpreting
  // escape sequences, so JSON.stringify's \n would be parsed as literal 'n'.
  // For multiline values, use the grammar's TripleString ("""...""") which
  // preserves raw newlines.
  if (value.includes('\n')) {
    if (value.includes('"""')) {
      // TripleString cannot represent values containing """, and
      // JSON.stringify would corrupt the newlines. Reject instead of
      // silently corrupting the saved value.
      return null;
    }
    return `"""${value}"""`;
  }
  return JSON.stringify(value);
}

function normalizeTagsValue(raw: string): string {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
    .join(', ');
}

function formatValue(key: SongMetaKey, value: string): string {
  return key === 'tags' ? normalizeTagsValue(value) : value;
}

/**
 * Insert or replace a `song <key> "<value>"` line. When `value` is empty
 * (after tag normalization for `tags`), the line is removed instead (FR-003).
 */
export function upsertSongMeta(
  source: string,
  key: SongMetaKey,
  value: string,
): SongMetaWriteResult {
  if (!SONG_META_KEYS.has(key)) {
    return { ok: false, reason: `Unknown metadata key: ${key}`, nextSource: source };
  }
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const formatted = formatValue(key, value);
  const metaLines = findSongMetaLines(lines);
  const existing = metaLines.find((m) => m.key === key);

  // FR-003: empty value removes the line.
  if (formatted === '') {
    if (!existing) return { ok: true, nextSource: source };
    lines.splice(existing.lineIndex, 1);
    return { ok: true, nextSource: lines.join(eol) };
  }

  const quoted = quoteValue(formatted);
  if (quoted === null) {
    return {
      ok: false,
      reason: `Cannot save ${key}: multiline values containing triple quotes (""") are not supported by the grammar`,
      nextSource: source,
    };
  }
  const newLine = `song ${key} ${quoted}`;

  if (existing) {
    // No-op when the value is unchanged.
    const current = lines[existing.lineIndex]!.trim();
    if (current === newLine) return { ok: true, nextSource: source };
    // Preserve leading whitespace of the original line.
    const indent = SONG_META_RE.exec(lines[existing.lineIndex]!)?.[1] ?? '';
    lines[existing.lineIndex] = `${indent}${newLine}`;
    return { ok: true, nextSource: lines.join(eol) };
  }

  // Insert after the last existing song line, or after the header block.
  let insertAt: number;
  if (metaLines.length > 0) {
    insertAt = Math.max(...metaLines.map((m) => m.lineIndex)) + 1;
  } else {
    insertAt = findHeaderEndIndex(lines);
  }
  lines.splice(insertAt, 0, newLine);
  return { ok: true, nextSource: lines.join(eol) };
}

/** Remove a `song <key>` line if present. No-op when absent. */
export function removeSongMeta(source: string, key: SongMetaKey): SongMetaWriteResult {
  if (!SONG_META_KEYS.has(key)) {
    return { ok: false, reason: `Unknown metadata key: ${key}`, nextSource: source };
  }
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const metaLines = findSongMetaLines(lines);
  const existing = metaLines.find((m) => m.key === key);
  if (!existing) return { ok: true, nextSource: source };
  lines.splice(existing.lineIndex, 1);
  return { ok: true, nextSource: lines.join(eol) };
}
