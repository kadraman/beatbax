/**
 * Platform-agnostic writeback for top-level song setting directives
 * (spec 132): `stepsPerBar`, `scale`, the `chip` region qualifier, and
 * `volume`. Mirror of song-metadata-writeback.ts: line-based, CRLF-safe,
 * and conservative — an existing directive line is edited in place
 * (preserving indent, keyword, and any trailing comment); a missing
 * directive is inserted at the end of the leading header block.
 *
 * The parser remains the authority for value semantics: these helpers only
 * serialize values the UI already constrained, and never invent ranges.
 */

export interface SongSettingsWriteResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
}

export type ScaleEnforcementValue = 'warn' | 'error' | 'off';

export interface ScaleDirectiveValue {
  root: string;
  mode: string;
  enforcement: ScaleEnforcementValue;
}

export type ChipRegionValue = 'ntsc' | 'pal';

function newlineOf(source: string): string {
  return source.includes('\r\n') ? '\r\n' : '\n';
}

function splitLines(source: string): string[] {
  return source.split(/\r\n|\r|\n/);
}

/**
 * Split a directive line into its code part and trailing comment (the
 * grammar allows `#`/`//` comments after a directive value). A `#` or `//`
 * only starts a comment when it appears at line start (after optional
 * whitespace) or is preceded by whitespace — an embedded `#` (as in a
 * sharp-root scale like `F#`) is part of the value, not a comment.
 */
function splitTrailingComment(line: string): [code: string, comment: string] {
  let idx = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    // A comment marker must be at line start or preceded by whitespace;
    // otherwise it is part of the value (e.g. the `#` in `F#`).
    const prevIsBoundary = i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t';
    if (ch === '#' && prevIsBoundary) { idx = i; break; }
    if (ch === '/' && line[i + 1] === '/' && prevIsBoundary) { idx = i; break; }
  }
  if (idx < 0) return [line, ''];
  // Keep the whitespace before the comment with the comment so the code
  // part can be re-trimmed and rebuilt cleanly.
  let start = idx;
  while (start > 0 && (line[start - 1] === ' ' || line[start - 1] === '\t')) start--;
  return [line.slice(0, start), line.slice(start)];
}

/**
 * Compute the set of line indices that are continuation lines of a
 * multiline triple-quoted `song` metadata value (`"""..."""`). These
 * lines must be excluded from directive scanning: their content is
 * freeform text, not top-level directives. The opening line (the `song`
 * directive itself) is not included — only lines after it up to and
 * including the closing `"""` line.
 */
function findMultilineMetadataLines(lines: string[]): Set<number> {
  const skip = new Set<number>();
  const SONG_META_RE = /^(\s*)song\s+([A-Za-z_][A-Za-z0-9_-]*)\s+/;
  let i = 0;
  while (i < lines.length) {
    const m = SONG_META_RE.exec(lines[i]!);
    if (!m) { i++; continue; }
    const rest = lines[i]!.slice(m[0].length).trimStart();
    if (!rest.startsWith('"""')) { i++; continue; }
    const afterOpen = rest.slice(3);
    if (afterOpen.includes('"""')) { i++; continue; }
    // Multiline: scan forward for the closing `"""`, marking continuation
    // lines as skippable. Continue scanning after the closing line.
    let endLine = i;
    for (let j = i + 1; j < lines.length; j++) {
      skip.add(j);
      endLine = j;
      if (lines[j]!.includes('"""')) break;
    }
    i = endLine + 1;
  }
  return skip;
}

/**
 * Insertion line index for a new top-level directive: right after the
 * leading header block (blank lines, comments, and existing header
 * directives including `song` metadata lines). Continuation lines of
 * multiline triple-quoted `song` values are skipped — they are freeform
 * text, not header directives.
 */
function findHeaderEndIndex(lines: string[]): number {
  const skip = findMultilineMetadataLines(lines);
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (skip.has(i)) { idx = i + 1; continue; }
    const trimmed = lines[i]!.trim();
    if (trimmed === '') continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) { idx = i + 1; continue; }
    if (/^(chip|bpm|volume|stepsPerBar|time|scale|song)\b/.test(trimmed)) { idx = i + 1; continue; }
    break;
  }
  return idx;
}

/**
 * Replace the value of the first directive line whose code part matches
 * `re` (capture group 1 = everything before the value). The trailing
 * comment and line ending are preserved. When no line matches,
 * `fallbackLine` is inserted at the header end. `matched` reports whether
 * an existing line was found (so callers can distinguish a no-op from an
 * insert); the source is returned unchanged when the rebuild would be
 * byte-identical.
 */
function replaceDirectiveValue(
  source: string,
  re: RegExp,
  newValue: string,
  fallbackLine: string,
): { nextSource: string; matched: boolean } {
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const skip = findMultilineMetadataLines(lines);
  for (let i = 0; i < lines.length; i++) {
    if (skip.has(i)) continue;
    const [code, comment] = splitTrailingComment(lines[i]!);
    const m = re.exec(code);
    if (!m) continue;
    const nextLine = `${m[1]}${newValue}${comment}`;
    if (lines[i]! === nextLine) return { nextSource: source, matched: true };
    lines[i] = nextLine;
    return { nextSource: lines.join(eol), matched: true };
  }
  lines.splice(findHeaderEndIndex(lines), 0, fallbackLine);
  return { nextSource: lines.join(eol), matched: false };
}

/**
 * Set the `stepsPerBar` directive. When the song only has the deprecated
 * `time` alias, that line's value is updated in place (keyword preserved —
 * the panel never exposes `time`, and the parser maps it to the same
 * `stepsPerBar` value).
 */
export function setStepsPerBarDirective(source: string, value: number): SongSettingsWriteResult {
  if (!Number.isInteger(value) || value < 1) {
    return { ok: false, reason: `stepsPerBar must be a positive integer (got ${value})`, nextSource: source };
  }
  const steps = replaceDirectiveValue(
    source,
    /^([ \t]*stepsPerBar[ \t]+)\d+[ \t]*$/,
    String(value),
    `stepsPerBar ${value}`,
  );
  if (steps.matched) return { ok: true, nextSource: steps.nextSource };
  // No `stepsPerBar` line — try the deprecated `time` alias before inserting.
  const viaTime = replaceDirectiveValue(
    source,
    /^([ \t]*time[ \t]+)\d+[ \t]*$/,
    String(value),
    `stepsPerBar ${value}`,
  );
  return { ok: true, nextSource: viaTime.nextSource };
}

/**
 * Set the `scale` directive. The enforcement token is written explicitly
 * only for `error`/`off`; `warn` is the parser default, so it is omitted
 * (canonical minimal form — `scale C major` ≡ `scale C major warn`).
 */
export function setScaleDirective(source: string, scale: ScaleDirectiveValue): SongSettingsWriteResult {
  if (!/^[A-Ga-g][#b]?$/.test(scale.root)) {
    return { ok: false, reason: `Invalid scale root: ${scale.root}`, nextSource: source };
  }
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(scale.mode)) {
    return { ok: false, reason: `Invalid scale mode: ${scale.mode}`, nextSource: source };
  }
  if (scale.enforcement !== 'warn' && scale.enforcement !== 'error' && scale.enforcement !== 'off') {
    return { ok: false, reason: `Invalid scale enforcement: ${scale.enforcement}`, nextSource: source };
  }
  const value = `${scale.root} ${scale.mode}${scale.enforcement === 'warn' ? '' : ` ${scale.enforcement}`}`;
  const { nextSource } = replaceDirectiveValue(
    source,
    /^([ \t]*scale[ \t]+)\S+(?:[ \t]+\S+)*[ \t]*$/,
    value,
    `scale ${value}`,
  );
  return { ok: true, nextSource };
}

/**
 * Set the region qualifier on the existing `chip` line (`chip nes pal`),
 * preserving the chip name, indent, and trailing comment. The caller gates
 * this to chips with region support (NES/SMS); the parser validates the
 * rest.
 */
export function setChipRegionDirective(source: string, region: ChipRegionValue): SongSettingsWriteResult {
  if (region !== 'ntsc' && region !== 'pal') {
    return { ok: false, reason: `Invalid chip region: ${region}`, nextSource: source };
  }
  const eol = newlineOf(source);
  const lines = splitLines(source);
  const skip = findMultilineMetadataLines(lines);
  const chipRe = /^([ \t]*chip[ \t]+)([A-Za-z_][A-Za-z0-9_-]*)(?:[ \t]+[A-Za-z_][A-Za-z0-9_-]*)?[ \t]*$/;
  for (let i = 0; i < lines.length; i++) {
    if (skip.has(i)) continue;
    const [code, comment] = splitTrailingComment(lines[i]!);
    const m = chipRe.exec(code);
    if (!m) continue;
    const nextLine = `${m[1]}${m[2]} ${region}${comment}`;
    if (lines[i]! === nextLine) return { ok: true, nextSource: source };
    lines[i] = nextLine;
    return { ok: true, nextSource: lines.join(eol) };
  }
  return { ok: false, reason: 'No chip directive found to qualify with a region', nextSource: source };
}

/**
 * Set the saved `volume` directive (0.0–1.0, parser-clamped). Values are
 * rounded to two decimals and trailing zeros stripped (`0.75`, `0.5`, `1`).
 */
export function setVolumeDirective(source: string, volume: number): SongSettingsWriteResult {
  if (!Number.isFinite(volume)) {
    return { ok: false, reason: `Invalid volume: ${volume}`, nextSource: source };
  }
  const clamped = Math.max(0, Math.min(1, volume));
  const rounded = Math.round(clamped * 100) / 100;
  const { nextSource } = replaceDirectiveValue(
    source,
    /^([ \t]*volume[ \t]+)[0-9.]+[ \t]*$/,
    String(rounded),
    `volume ${String(rounded)}`,
  );
  return { ok: true, nextSource };
}
