# Implementation Plan: Song page multi-form display and form editing (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-30 | **Branch**: `feat/138-song-page-multi-form`

## Summary

Render every authored `form` on the Song page (today only the first,
`DesktopSongPage.tsx` — `const formName = Object.keys(model.forms)[0]`), one row
per form in declaration order, reusing 133's inline name-prefix + `.f` chip
vocabulary with FR-008 collapse applied per form. Add form editing — rename,
+ New form, duplicate, delete (with confirmation) — each as **one undoable
`.bax` edit** through the existing `onApplySource` write-back path, emitting
only existing `form <name> = <sections>` syntax. No grammar, AST, ISM,
scheduler, or expansion change. All open questions are resolved below from
code reading; the product-level ones are marked **PROPOSED** and need
maintainer review before implementation (the spec is still draft).

## Resolved decisions

**From code reading (facts, not proposals):**

1. **Which form drives playback (spec OQ1)** — there is no global active form.
   Playback is **per channel**: each `channel N => inst X role Y form Z`
   binding names its form (`formRef`, `packages/engine/src/parser/peggy/index.ts`
   `parseChannelRhs`; `channel auto … form Z` in Beginner Mode,
   `packages/engine/src/expand/compositionExpand.ts:286-303`). The expander
   resolves `form.sectionNames` × the channel's role into the channel's
   timeline of synthetic `section_role` seqs (`compositionExpand.ts:357-380`).
   A form no channel binding references drives nothing; different channels can
   reference different forms. `ast.forms` itself is consumed only by app-core
   editor code, never by the ISM/scheduler. **Consequence**: no transport form
   selector is needed for this spec (FR-007 holds unchanged), and form
   rename/delete must treat channel-binding `form` tokens as the reference
   set.
2. **Rename reference enumeration (spec OQ2)** — form names are referenced in
   exactly two places, both channel-binding RHS free text (`RestOfLine`):
   `channel N => … form <name> …` and `channel auto … form <name> …`. No other
   node type references a form (`play` args, sections, seqs, patterns do not).
   Both statement kinds are locatable via `listStatementSpans(source)`
   (`kind: 'channel'` / `'channel-auto'`, `packages/engine/src/parser/peggy/index.ts:302`).
3. **Declaration order** — `ast.forms` is built from the parser's
   `formDecls` Map in source order (`peggy/index.ts:1759-1763`); `Object.keys`
   order on the `Record` preserves declaration order for these string keys.
   The spec's assumption holds.

**PROPOSED (product decisions — maintainer review required):**

4. **Multiple collapsed rows (spec OQ3)** — per-form toggles, one per collapsed
   form, rendered at the end of the Sections row like 133's T017 toggle, each
   labelled with its form name (`+ Show alt` / `− Hide alt`). When exactly one
   form exists the label stays 133's `+ Show form` / `− Hide form` so 133's
   shipped UI and its six chrome tests are untouched. Rationale: keeps the
   toggle adjacent to the Sections row (133 vocabulary) and unambiguous with
   several collapsed forms.
5. **Delete confirmation UX (spec OQ4)** — two-step inline confirm inside the
   existing `.bb-pgrid__context-menu` vocabulary (126/133): right-click the
   form name label → menu with `Rename…` / `Duplicate` / `Delete…`; clicking
   `Delete…` arms the item (label changes to `Confirm delete`, danger styling);
   a second click deletes, any outside click or Escape disarms. No new modal
   component; matches the Song page's existing menu patterns.
6. **+ New form prefill (spec OQ5)** — the new form starts as **every section
   once, in declaration order** (the FR-008-redundant list), named via
   `freeName('main', taken)` (smallest numeric suffix, FR-005; `main` matches
   the existing write-back default, `section-form-writeback.ts:884`). The new
   row is created in the expanded state (its show-toggle defaults to shown) so
   the user immediately sees the chips and can reorder/duplicate/remove them
   with the existing per-row interactions. Inserted in source directly after
   the last `form` statement.
7. **Last-form deletion (spec edge case)** — **refused** with an explicit
   reason (`Cannot delete the last form.`), mirroring the 008/113 posture that
   a form cannot become empty (`deleteFormSection`) and keeping the Song
   page's section-editing affordances (`+ New section` clones into a form)
   coherent. Deletion of a non-last form is still refused when any channel
   binding references it (FR-006).
8. **Rename collision (spec edge case)** — refused with a reason
   (`Form 'x' already exists.`), same posture as `renameSection`; `freeName`
   applies only to *created* names (FR-005).
9. **Sections row with multiple forms** — the row lists the union of all
   forms' sections in declaration order (first form first), then any declared
   sections no form references. The `×N` repeat corner tags and the
   `+ New section` button keep operating on the **first form in declaration
   order** (the primary form — the one 133's single-form UI already assumes);
   when more than one form exists the `×N` tags are hidden (per-form repeats
   are visible in each form row itself) to avoid implying a song-wide repeat
   count that no longer exists. `+ New section` stays visible and targets the
   primary form. Both behaviours are PROPOSED and flagged for review.
10. **Per-row interactions** — every form row gets the full 133 form-row
    interaction set parameterized by that row's form name: chip drag-reorder
    with insertion marker (`moveFormSection`), right-click chip menu
    (duplicate/remove section — `duplicateFormSection` / `deleteFormSection`),
    double-click chip → Sequence page section focus, click chip → select
    section. All per-form UI state (show-toggle, open menu, drag source,
    drop gap) is keyed by form name.

## Technical context

- **Packages / surfaces**: `packages/app-core` additive only
  (`editor/section-form-writeback.ts` — four new pure write-back helpers +
  tests; `editor/song-page-model.ts` — no change needed, `forms` projection
  already returns all forms). `apps/desktop` renderer:
  `features/song-page/DesktopSongPage.tsx` (multi-form rendering + editing),
  `styles.css` (minor additions for the form name label as an interactive
  element and the per-form toggle labels). `packages/engine` untouched.
- **Language**: TypeScript (strict), ESM; React function components as today.
- **Testing**: Jest (jsdom) via `npm test` — app-core write-back unit tests
  (`packages/app-core/tests/section-form-writeback.test.ts`) and desktop chrome
  tests (`apps/desktop/tests/desktop-song-page-chrome.test.ts`,
  `desktop-song-page.test.ts`); `npm run mockups:check` drift guard stays green.
- **Client profile**: desktop-full. Web-lite (deferred with 123) and Code Mode
  untouched.
- **Performance / constraints**: the Song page re-renders on source updates
  only; no new observers. Light + dark themes; 1024×700 min, breakpoints
  1100/1440 (unchanged from 133).

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — every edit emits
      only existing `form <name> = <sections>` grammar (FormStmt,
      `grammar.peggy:272`); channel-binding `form` tokens are rewritten
      in place, not restructured.
- [x] AST / ISM / scheduler / expansion impact identified — none; app-core
      changes are additive pure string transforms over existing AST `loc`
      spans and `listStatementSpans`.
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A,
      no plugin surface touched.
- [x] Determinism and compatibility preserved — no store schema or file format
      change; every helper is a pure function `(source, ast, …) → nextSource`;
      one `onApplySource` call per edit = one undo (FR-003); refused edits
      leave the source untouched (FR-006).
- [x] Tests planned for new behavior — app-core unit tests per helper
      (round-trip parse, one-undo, refusal reasons) + desktop chrome tests per
      FR; no coverage reduced (constitution VII).

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/section-form-writeback.ts   additive: renameForm, createForm, duplicateForm, deleteForm + internal form-reference scanner
packages/app-core/tests/section-form-writeback.test.ts   additive: unit tests for the four helpers
apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx   multi-form rows + form editing UI
apps/desktop/src/renderer/src/styles.css                 additive: interactive form-name label, per-form toggle labels, armed delete menu item
apps/desktop/tests/desktop-song-page-chrome.test.ts      additive: multi-form rendering + editing tests
apps/desktop/tests/desktop-song-page.test.ts             updated: existing single-form tests keep passing unchanged
docs/features/visual-composition-workspace.md            updated: multi-form Song page description (T901-style polish)
```

## Implementation

### AST changes

None. `ast.forms` (`Record<string, FormDeclNode>` with `sectionNames`,
`defaults`, `loc`) already carries everything needed.

### Parser / grammar changes

None. FormStmt grammar untouched; channel RHS token rewriting reuses the
`renameSection` technique (token-bounded, comment-aware column edits via
`applyColumnEdits`).

### app-core write-back (additive, `section-form-writeback.ts`)

New internal helper: **form-reference scanner** — walks
`listStatementSpans(source)` for `kind: 'channel'` / `'channel-auto'` spans and
finds `form <name>` tokens in each statement's text (token-bounded regex on the
code part before any `#`/`//` comment, mirroring `renameSection`'s form-RHS
rewrite). Returns `{ span, nameTokenColumn }` entries per referencing statement.

- **`renameForm(source, ast, oldName, newName)`** — validates the identifier
  (`/^[A-Za-z_][A-Za-z0-9_-]*$/`), refuses collisions with existing form names,
  rewrites the FormStmt name token (loc-anchored, like `renameSection`'s
  section header rewrite) plus every `form <oldName>` token found by the
  scanner, atomically via `applyColumnEdits` → one edit, one undo.
- **`createForm(source, ast, options?: { name?: string; sectionNames?: string[] })`**
  — name via `freeName(options.name?.trim() || 'main', new Set(Object.keys(ast.forms ?? {})))`;
  section list defaults to all sections in declaration order; inserts
  `form <name> = <list>` after the last form statement's line (anchor via
  `ast.forms` locs; falls back to after the last section block when no forms
  exist). Returns the new `formName`.
- **`duplicateForm(source, ast, formName)`** — copies the source form's
  `sectionNames`, name via `freeName(formName, taken)` (e.g. `alt` → `alt2`),
  inserts directly after the source form statement.
- **`deleteForm(source, ast, formName)`** — refuses when the scanner finds any
  channel binding referencing the form (reason names the channels), refuses
  when it is the last remaining form (decision 7), otherwise removes the
  FormStmt's whole line span (loc start line → end line, covering a
  multi-line `defaults` clause) in one edit.

All four return `{ ok, reason?, nextSource, formName? }` and never mutate
input; the desktop page calls `onApplySource(next, prev)` exactly once per
successful helper call.

### Desktop / web UI changes

`DesktopSongPage.tsx`:

- Replace the single `formName`/`formSections` derivation with a per-form list:
  `Object.keys(model.forms)` in declaration order, each with its
  `sectionNames`, its own FR-008 redundancy check against declaration order,
  and its own show-toggle state (`Record<formName, boolean>`; a newly created
  form defaults to shown per decision 6).
- Render one form row per form using the existing 133 markup
  (`.bb-song-page__form-row` → `.bb-song-page__form-name` prefix +
  `.bb-song-page__form` chips), parameterized by form name. All chip
  interactions (click select, double-click navigate, drag reorder with
  `formGapIndex` insertion marker, right-click duplicate/remove, keyboard
  arrows/Delete/Ctrl+D) call the existing app-core helpers with that row's
  form name. Per-row drag/menu state keyed by form name.
- The form name label becomes interactive: click → inline rename input
  (same pattern as the section rename input, `bb-song-page__rename`);
  right-click → form context menu (Rename… / Duplicate / Delete… with the
  two-step armed confirm, decision 5).
- `+ New form` button rendered after the last form row; calls `createForm`,
  then selects/expands the new row.
- Sections row: union of sections across forms (decision 9); `×N` tags and
  `+ New section` target the primary (first) form; `×N` hidden when more than
  one form exists; per-collapsed-form Show/Hide toggles at the row end
  (decision 4), 133 label kept for the single-form case.
- `selectedSection` initialization unchanged (first form's first section).
- Notices reuse the existing `bb-song-page__notice` line for refusal reasons.

`styles.css`: interactive affordances for the form name label (hover/cursor,
rename input reuse), per-form toggle labels, armed (confirm) state for the
danger menu item — all in the existing `bb-song-page__` / `bb-pgrid__` vocabulary.

### CLI changes

None.

### Export changes

None.

### Documentation updates

- `docs/features/visual-composition-workspace.md`: Song page section gains the
  multi-form description (one row per form, form editing gestures, per-form
  collapse toggles) — polish task.
- `spec.md` open questions get answered/amended with the decisions above once
  the maintainer reviews them; STATUS.md stays `draft` until then.

## Testing strategy

### Unit tests (app-core, `section-form-writeback.test.ts`)

- `renameForm`: renames the FormStmt name and every channel/`channel auto`
  `form` token in one edit; re-parse shows the new name everywhere; refuses
  invalid identifiers and collisions; comments and hyphenated lookalikes
  untouched; one undo restores byte-for-byte (source equality check).
- `createForm`: collision-free name (`main` → `main2`), declaration-order
  section list, inserted after the last form; round-trips through parse.
- `duplicateForm`: same section list, `alt` → `alt2`, inserted after source.
- `deleteForm`: refused with channel names when referenced; refused as last
  form; removes the statement (incl. multi-line `defaults`) otherwise.

### Integration tests (desktop, jsdom)

- `desktop-song-page-chrome.test.ts`: two-form song renders two rows in
  declaration order with name prefixes; per-form FR-008 collapse (redundant
  form collapsed with its own named toggle, non-redundant expanded); single-form
  songs keep the exact 133 markup/labels (existing tests unchanged); rename via
  name label calls `onApplySource` once with updated form + channel tokens;
  + New form / Duplicate / Delete (armed two-step) each call `onApplySource`
  once; delete refusal shows the reason notice and leaves source untouched;
  per-row chip drag/context interactions target the correct form.
- `desktop-song-page.test.ts`: existing suite stays green unmodified.

### Manual / QA

- Side-by-side vs mockup 02 at 1024/1280/1920, both themes, with a two-form
  song (extends the 133 SC-001 checklist in
  `docs/qa/visual-composition-workspace.md`).
- Optional e2e follow-up (pattern after 133 T020's
  `apps/desktop/tests/e2e/song-page-navigation.spec.ts`) if the maintainer
  wants chip-level round-trip coverage for form editing.
