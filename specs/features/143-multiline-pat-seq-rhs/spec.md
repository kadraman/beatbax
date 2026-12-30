---
title: "Multiline indented pat / seq RHS (whitespace join, no bars)"
id: 143
slug: "multiline-pat-seq-rhs"
status: draft
authors:
  - "kadraman"
created: "2026-12-30"
updated: "2026-12-30"
issue: "https://github.com/kadraman/beatbax/issues/260"
area: language
related:
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/complete/082-gameboy-uge-instrument-subpatterns/spec.md"
---

# Feature Specification: Multiline indented pat / seq RHS

> **Status: draft — semantics proposed, not yet reviewed.** Opened 2026-12-30
> from issue #260. This is a **language** change: it touches the grammar, so
> per the constitution it must be specified here before any parser work.
> Priority is **low** (issue #260) — smaller pats + `seq` composition and the
> spec 105 tracker remain the recommended readability path first.

## Summary

Allow `pat` / `seq` right-hand sides to wrap across **indented continuation
lines** that join as whitespace — no bar semantics, no new tokens. Today
`PatternSep` (`grammar.peggy:382`) and `SeqSep` (`grammar.peggy:482`) accept
spaces, tabs, and comments but not newlines, so a newline ends the statement
and long token lists must live on one line or be split into many tiny named
patterns.

## Problem

- `pat` / `seq` RHS are single-line only; a newline terminates the statement
  (`packages/engine/src/parser/peggy/grammar.peggy`).
- Multiline bodies already exist elsewhere in the language — `subpat` rows
  and `section { … }` role lists — so authors reasonably expect the same
  affordance for long pattern/sequence bodies.
- The idiomatic workaround (many small pats composed via `seq`) fragments
  naming and makes hand-editing long phrases tedious.
- Bar separator `|` was explicitly rejected earlier; patterns/sequences are
  whitespace-separated tokens only, and this spec must not reintroduce bar
  semantics through the back door.

## User scenarios

### User Story 1 — Wrap a long pattern body (Priority: P1)

**Independent test**: rewrite a one-line `pat` as an indented multiline body;
the parsed event list is identical to the one-liner.

**Acceptance scenarios**:

1. **Given** `pat hook_a = A2 . A2 A2 A2 . . A2` on one line, **When** the
   author rewrites it as `pat hook_a =` followed by indented continuation
   lines holding the same tokens, **Then** the parse produces the same event
   list as the one-liner (newline = whitespace, timing unchanged).
2. **Given** a multiline `pat` body, **When** an unindented top-level
   statement (`channel`, `pat`, `seq`, …) follows, **Then** it starts a new
   statement — the continuation never swallows it.
3. **Given** continuation lines carrying `#` / `//` comments and a trailing
   comment on the `=` line, **When** parsed, **Then** comments behave exactly
   as they do on single-line RHS today.

### User Story 2 — Same affordance for seq (and possibly alias / section roles)

**Independent test**: wrap a long `seq` RHS the same way; item list identical
to the one-liner.

**Acceptance scenarios**:

1. **Given** a long `seq` token list, **When** wrapped across indented
   continuation lines, **Then** the parsed item list matches the one-line
   form (including group repeats and token repeats).
2. **Given** the author wraps an `alias` or section role RHS, **When** parsed,
   **Then** behavior follows the scope decision in Open questions (include or
   explicitly exclude — no silent half-support).

### Edge cases

- Blank line inside a continuation block: continues, terminates, or error?
  (Open questions — must not silently become a structural separator.)
- Continuation indented less than the statement but more than column 0.
- A continuation line whose first token is a top-level keyword (`channel`,
  `form`, …) — keyword boundary vs. token name collision.
- Write-back / location spans (`listStatementSpans`, CodeLens, tracker
  flatten-on-edit line finders) must cover the full multiline statement.
- CRLF line endings in continuation blocks.

## Requirements

### Functional requirements (PROPOSED — review before implementation)

- **FR-001**: After `pat <name> =` / `seq <name> =`, lines indented relative
  to the statement MAY continue the RHS; continued lines join as if separated
  by spaces. **Newline carries no timing or bar meaning.**
- **FR-002**: An unindented top-level statement keyword MUST terminate the
  continuation and start the next statement (no swallowing).
- **FR-003**: The one-line form MUST remain canonical: MIDI import, exporters
  that round-trip text, flatten-on-edit (spec 105), and Copilot output keep
  emitting single-line RHS unless the author wrapped by hand.
- **FR-004**: No new language tokens — no `\` continuations, no `|` bars, no
  significant blank-line structure inside the RHS.
- **FR-005**: AST/ISM meaning of the resulting flat token list MUST be
  identical to the equivalent one-liner (parse-equivalence, not just
  acceptance).
- **FR-006**: Source location / write-back spans MUST cover the full
  multiline statement so CodeLens, statement spans, and editor write-back
  keep working.
- **FR-007**: Comments on the `=` line and on continuation lines MUST behave
  as they do on single-line RHS today.

### Non-goals

- Bar/measure semantics or restoring `|`.
- Significant blank lines as structural separators inside the RHS.
- Requiring multiline in generated output (imports, flatten-on-edit, Copilot).
- Changing AST/ISM playback meaning of a flat token list.

## Success criteria

- **SC-001**: an indented multiline `pat` / `seq` parses to the same event /
  item list as the equivalent one-liner (round-trip test in the engine parser
  suite).
- **SC-002**: an unindented statement following a multiline body starts a new
  statement; no token swallowing (parser tests).
- **SC-003**: `listStatementSpans` and existing write-back paths cover the
  full multiline statement; existing single-line behavior is byte-identical
  (full `npm test` green, no coverage reduced).
- **SC-004**: grammar docs (`docs/grammar/`) updated with the continuation
  rule and examples.

## Assumptions

- Peggy grammar can express indent-sensitive continuation without ambiguity
  against the existing top-level statement dispatch (to be validated in
  plan.md — this is the main implementation risk and why effort is high).
- `subpat` / `section` multiline handling provides an in-codebase precedent
  for the lexing approach.

## Open questions

1. **Indent rule precision**: "indented relative to the statement" vs.
   "indented relative to column 0" — the issue proposes both; one MUST be
   chosen and specified exactly (tabs vs. spaces?).
2. **Blank lines** inside a continuation block: skip, terminate, or error?
3. **Scope**: `pat` + `seq` only, or also `alias` and section role RHS
   (issue says "ideally")? Partial support must be explicit, not accidental.
4. **Keyword-boundary rule**: how a continuation line starting with a
   top-level keyword token is disambiguated.
5. **Diagnostics**: parse errors inside a continuation block — error spans
   and messages must point at the right line.

## References

- Issue #260 (full proposal, alternatives, and blast-radius list)
- `packages/engine/src/parser/peggy/grammar.peggy` — `PatternSep` (line 382),
  `SeqSep` (line 482), `PatternRhs` / `SeqRhs`
- Spec 105 (tracker flatten-on-edit — write-back line finders affected)
- Spec 008 (composition abstractions — `alias` / section role RHS scope
  question)
- Blast radius per issue: parser + diagnostics, CodeLens / statement spans,
  Instrument Editor / arrangement-slice line finders, tracker flatten-on-edit,
  MIDI import pretty-print, Copilot Edit apply, docs/grammar examples
