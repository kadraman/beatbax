---
title: "Song page multi-form display and form editing (Desktop)"
id: 138
slug: "song-page-multi-form"
status: draft
authors:
  - "kadraman"
created: "2026-12-26"
updated: "2026-12-26"
issue: "https://github.com/kadraman/beatbax/issues/320"
area: desktop
related:
  - "specs/complete/133-song-page-mockup-conformance/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
  - "specs/features/139-song-page-playback-visualisation/spec.md"
  - "specs/global/mockups/02-song-page.html"
---

# Feature Specification: Song page multi-form display and form editing (Desktop)

> **Status: draft — semantics proposed, not yet reviewed.** Opened 2026-12-26
> from issue #320 (follow-up filed from PR #322 / spec 133). The grammar and
> AST support many named forms; the Song page renders only the first. Display
> is presentation-only; form editing writes existing `form` syntax through the
> app-core write-back path. Which form drives playback is recorded as an open
> question — no playback behavior change is proposed without review.

## Summary

Render every authored `form` on the Song page (today only
`Object.keys(model.forms)[0]`, `DesktopSongPage.tsx:138`), one row per form
using 133's inline name-prefix + section-chip pattern, with 133's FR-008
collapse applied per form. Add form editing — rename, create, delete (with
confirmation), duplicate — each as one undoable `.bax` edit through the
existing source write-back path (`onApplySource`), emitting only existing
`form <name> = <sections>` syntax (grammar.peggy FormStmt, line 273). No new
syntax; no AST/ISM/scheduler change.

## Problem

- The grammar accepts multiple named forms (`form <name> = <sections>
  [defaults]`, FormStmt) and the AST stores them all
  (`forms?: Record<string, FormDeclNode>`, `ast.ts:234`; parser
  `index.ts:1762` keeps `sectionNames`, `defaults`, `loc`), but the Song page
  renders only the first form — additional forms are invisible and uneditable
  in Visual mode.
- 133 shipped the form row as display-only (decision 9 inline prefix); the
  name label is not interactive.
- `main` is only a write-back default (`freeName(options.formName?.trim() ||
  'main', …)`, `section-form-writeback.ts:884`), not a grammar keyword;
  nothing in the UI explains which form drives playback.

## User scenarios

### User Story 1 — See all forms (Priority: P1)

**Independent test**: open a song with two authored forms; the Song page shows
two form rows, each with its name prefix and chips; a form whose sections
match declaration order is collapsed per FR-008 with the 133 Show/Hide
toggle.

**Acceptance scenarios**:

1. **Given** a song with forms `main` and `alt`, **When** the Song page
   renders, **Then** one row per form appears, stacked in declaration order,
   each `NAME [chip] [chip] …`.
2. **Given** a form whose section list equals declaration order (every section
   once, in order), **When** rendered, **Then** that form row is collapsed per
   FR-008 with the Show/Hide toggle; a form with repeats or a different order
   stays expanded.
3. **Given** a classic song (no forms), **When** the Song page renders,
   **Then** behavior is unchanged from 133 (empty state / single scaffold).

### User Story 2 — Edit forms (Priority: P2)

**Independent test**: rename `alt` to `bridge` via the name label; the source
gains one undoable edit; one undo restores the original text.

**Acceptance scenarios** (PROPOSED — review before implementation):

1. **Given** a form, **When** the user renames it, **Then** the `form`
   statement name changes and every reference to the old name is updated in
   the same undoable edit (reference kinds must be enumerated during plan —
   see Open questions).
2. **Given** the last form row, **When** the user chooses **+ New form**,
   **Then** a new `form <name> = <section>` line is added with a
   collision-free name (`freeName`) and a valid initial section list; one
   undo removes it.
3. **Given** a form, **When** the user deletes it (right-click name label,
   with confirmation), **Then** the `form` statement is removed in one
   undoable edit; deletion is refused with a reason if anything still
   references the form.
4. **Given** a form, **When** the user duplicates it, **Then** a new form with
   a collision-free name and the same section list is added in one undoable
   edit.

### Edge cases

- What happens when all form rows are collapsed — is any row still visible?
- What happens when the last remaining form is deleted (song becomes
  classic-style)?
- What happens when a rename collides with an existing form name?

## Requirements

### Functional requirements (PROPOSED)

- **FR-001**: All authored forms MUST render, in declaration order, one row
  per form, reusing the 133 form-row vocabulary (inline uppercase name prefix
  + `.f` chips).
- **FR-002**: FR-008 collapse MUST apply per form row; the 133 Show/Hide
  toggle behavior MUST be preserved (exact toggle semantics with multiple
  collapsed rows: open question).
- **FR-003**: Every form edit MUST be one undoable `.bax` edit through the
  existing source write-back path, followed by the normal parse; one undo
  restores the prior text.
- **FR-004**: Form edits MUST emit only existing `form` syntax; no grammar,
  AST, ISM, scheduler, or expansion changes (constitution III/VI).
- **FR-005**: Name collisions MUST use the smallest available numeric suffix
  via the existing `freeName` helper.
- **FR-006**: Delete MUST be refused (source untouched, reason shown) when the
  form is still referenced; rename MUST update all references atomically in
  the same edit.
- **FR-007**: This spec MUST NOT change which form drives playback; that
  question is tracked in Open questions and needs its own decision before any
  transport UI work.

### Non-goals

- Transport/form selector for playback (open question below; separate
  decision).
- Editing `FormDefaults` (form-level defaults) — out of scope unless review
  says otherwise.
- Section editing (section rename/delete/duplicate already exists from
  117/133; this spec touches forms only).
- Web-lite (deferred with 123).

## Success criteria

- **SC-001**: A two-form song renders both rows at 1024/1280/1920, both
  themes, matching the mockup 02 vocabulary.
- **SC-002**: Each edit scenario round-trips: source text → parse → model
  shows the change; one undo restores byte-for-byte.
- **SC-003**: Full `npm test` green incl. `mockups:check`; new app-core
  write-back unit tests + desktop chrome tests; no coverage reduced.

## Assumptions

- Declaration order of forms is available from the AST/parser (Record key
  order) — confirm during plan.
- The 133 form-row markup can be reused per form without redesign.

## Open questions

1. Which form drives playback/expansion today? The parser stores all forms
   (`index.ts:1760-1762`); no active-form selector was found in the parser or
   app-core edit paths searched. Confirm against the ISM/expander before
   deciding whether a transport form selector is needed (issue #320 Playback
   section).
2. Rename reference enumeration: which node types can reference a form name
   (channel-level `form` bindings per 008's channel-role model, others)? Must
   be enumerated in plan.md before implementation.
3. Multiple collapsed form rows: one shared Show/Hide toggle or per-row
   toggles?
4. Delete confirmation UX: inline confirm vs modal (122 component standards)?
5. Should **+ New form** prefill from the current section selection (like the
   section scaffold) or always start from a chosen section?

## References

- Issue #320 (parent #304); PR #322
- Spec 133 (form row, decision 9 inline prefix, FR-008 collapse, T017 toggle) — `specs/complete/133-song-page-mockup-conformance/`
- Spec 008 (section/form/channel-role canonical model)
- `packages/engine/src/parser/peggy/grammar.peggy` (FormStmt, line 273)
- `packages/engine/src/parser/ast.ts:234` (`forms?: Record<string, FormDeclNode>`)
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx:138` (single-form rendering)
- `packages/app-core/src/editor/section-form-writeback.ts` (`freeName` default `main` line 884; `referencingForms` line 989)
- `packages/app-core/src/editor/song-page-model.ts:303` (forms projection)
- `specs/global/mockups/02-song-page.html`
