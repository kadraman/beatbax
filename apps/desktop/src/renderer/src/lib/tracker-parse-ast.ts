/**
 * The tracker projects steps from `ast.patternEvents`, which only exists on a
 * parse AST. Playback emits `parse:success` with a resolved SongModel as `ast`
 * (no `patternEvents`), which must never replace the last good parse AST.
 */

export interface TrackerParseAstCandidates {
  ast?: unknown;
  resolvedAst?: unknown;
  layoutAst?: unknown;
}

function hasPatternEvents(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const events = (value as { patternEvents?: unknown }).patternEvents;
  return !!events && typeof events === 'object';
}

/** First candidate that is a real parse AST; `null` when only a SongModel was emitted. */
export function pickTrackerParseAst(candidates: TrackerParseAstCandidates): unknown | null {
  for (const candidate of [candidates.resolvedAst, candidates.ast, candidates.layoutAst]) {
    if (hasPatternEvents(candidate)) return candidate;
  }
  return null;
}
