import { listStatementSpans } from '@beatbax/engine/parser';

type Spans = ReturnType<typeof listStatementSpans>;

let cachedSource: string | null = null;
let cachedSpans: Spans = [];

function spansFor(source: string): Spans {
  if (source !== cachedSource) {
    cachedSource = source;
    cachedSpans = listStatementSpans(source);
  }
  return cachedSpans;
}

/** Negative / zero / positive like a comparator on (line, column). */
function comparePos(
  aLine: number,
  aColumn: number,
  bLine: number,
  bColumn: number,
): number {
  return aLine !== bLine ? aLine - bLine : aColumn - bColumn;
}

/**
 * Name of the `pat` statement containing the 1-based caret position (inclusive of
 * both ends), or `null` when the caret is outside every `pat` statement or the
 * source does not parse.
 */
export function findPatNameAtPosition(source: string, line: number, column: number): string | null {
  for (const span of spansFor(source)) {
    if (span.kind !== 'pat') continue;
    const { start, end } = span.loc;
    if (
      comparePos(line, column, start.line, start.column) >= 0
      && comparePos(line, column, end.line, end.column) <= 0
    ) {
      return span.name;
    }
  }
  return null;
}
