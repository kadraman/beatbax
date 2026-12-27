/**
 * Platform-agnostic writeback for `song <key> "<value>"` metadata lines
 * (spec 124). Mirrors the New Song Wizard's quoting (`JSON.stringify`) and
 * tag normalization (comma-split / trim / `', '`-join). Insert position for a
 * missing key: after the last existing `song` line if one exists, else right
 * after the leading header block (comment + `chip`/`bpm`/… directives) —
 * exactly where the wizard emits metadata lines.
 *
 * Multiline triple-quoted values (`"""..."""`) span multiple physical lines.
 * The scanner below tracks complete statement spans so replace/remove/insert
 * operate on the full span, not just the first line.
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

/** Match a `song <key>` statement start. Captures indent and key. */
const SONG_META_RE = /^(\s*)song\s+([A-Za-z_][A-Za-z0-9_-]*)\s+/;

interface SongMetaSpan {
  /** First physical line of the statement. */
  startLine: number;
  /** Last physical line of the statement (inclusive). */
  endLine: number;
  key: string;
  /** Leading whitespace of the first line. */
  indent: string;
  /** False when a triple-quoted value has no closing """ (unterminated). */
  terminated: boolean;
}

/**
 * Scan lines for `song <key>` statements, tracking complete spans.
 * Triple-quoted values (`"""..."""`) may span multiple physical lines;
 * the scanner advances to the closing `"""` before continuing.
 * Unterminated triple-quoted values are flagged with `terminated: false`.
 */
function findSongMetaSpans(lines: string[]): SongMetaSpan[] {
  const out: SongMetaSpan[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = SONG_META_RE.exec(lines[i]!);
    if (!m || !SONG_META_KEYS.has(m[2]!)) {
      i++;
      continue;
    }
    const indent = m[1]!;
    const key = m[2]!;
    const rest = lines[i]!.slice(m[0].length);

    // Determine the end line by inspecting the value quoting style.
    let endLine = i;
    let terminated = true;
    const trimmedRest = rest.trimStart();
    if (trimmedRest.startsWith('"""')) {
      // Triple-quoted: scan forward for the closing """.
      const afterOpen = trimmedRest.slice(3);
      if (afterOpen.includes('"""')) {
        // Closes on the same line.
        endLine = i;
      } else {
        // Scan forward for the closing """.
        let found = false;
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j]!.includes('"""')) {
            endLine = j;
            found = true;
            break;
          }
        }
        if (!found) {
          // Unterminated triple-quote — do not extend the span to EOF.
          // Mark as unterminated so callers can reject the operation.
          terminated = false;
          endLine = i;
        }
      }
    }
    // Single/double-quoted values are always single-line.

    out.push({ startLine: i, endLine, key, indent, terminated });
    i = endLine + 1;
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
  if (value.includes('\n')) {
    if (value.includes('"""')) {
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
 * Insert or replace a `song <key> "<value>"` statement. When `value` is empty
 * (after tag normalization for `tags`), the statement is removed (FR-003).
 * Multiline triple-quoted statements are replaced/removed as full spans.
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
  const spans = findSongMetaSpans(lines);

  // Reject if any span is unterminated — editing would corrupt the document.
  const unterminated = spans.find((s) => !s.terminated);
  if (unterminated) {
    return {
      ok: false,
      reason: `Cannot edit metadata: song ${unterminated.key} has an unterminated triple-quoted value`,
      nextSource: source,
    };
  }

  const existing = spans.find((s) => s.key === key);

  // FR-003: empty value removes the statement (full span).
  if (formatted === '') {
    if (!existing) return { ok: true, nextSource: source };
    lines.splice(existing.startLine, existing.endLine - existing.startLine + 1);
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
    // No-op when the value is unchanged (compare full span text).
    const currentSpan = lines.slice(existing.startLine, existing.endLine + 1).join(eol).trim();
    if (currentSpan === newLine) return { ok: true, nextSource: source };
    // Replace the entire span (may be multiline) with the new value.
    // Use splitLines for CRLF safety — .split('\n') would leave \r on
    // fragments, and join(eol) would then double the carriage returns.
    const newLines = splitLines(`${existing.indent}${newLine}`);
    lines.splice(existing.startLine, existing.endLine - existing.startLine + 1, ...newLines);
    return { ok: true, nextSource: lines.join(eol) };
  }

  // Insert after the last existing song statement's end line, or after the
  // header block.
  let insertAt: number;
  if (spans.length > 0) {
    insertAt = Math.max(...spans.map((s) => s.endLine)) + 1;
  } else {
    insertAt = findHeaderEndIndex(lines);
  }
  const newLines = splitLines(newLine);
  lines.splice(insertAt, 0, ...newLines);
  return { ok: true, nextSource: lines.join(eol) };
}

/** Remove a `song <key>` statement (full span) if present. No-op when absent. */
export function removeSongMeta(source: string, key: SongMetaKey): SongMetaWriteResult {
  if (!SONG_META_KEYS.has(key)) {
    return { ok: false, reason: `Unknown metadata key: ${key}`, nextSource: source };
  }
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const spans = findSongMetaSpans(lines);

  // Reject if any span is unterminated — removal would corrupt the document.
  const unterminated = spans.find((s) => !s.terminated);
  if (unterminated) {
    return {
      ok: false,
      reason: `Cannot edit metadata: song ${unterminated.key} has an unterminated triple-quoted value`,
      nextSource: source,
    };
  }

  const existing = spans.find((s) => s.key === key);
  if (!existing) return { ok: true, nextSource: source };
  lines.splice(existing.startLine, existing.endLine - existing.startLine + 1);
  return { ok: true, nextSource: lines.join(eol) };
}
