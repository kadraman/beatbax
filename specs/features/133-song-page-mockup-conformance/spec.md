---
title: "Song page mockup conformance (Desktop): mockup 02 simplified Song page"
id: 133
slug: "song-page-mockup-conformance"
status: planned
authors:
  - "kadraman"
created: "2026-12-15"
updated: "2026-12-24"
issue: "https://github.com/kadraman/beatbax/issues/304"
area: desktop
related:
  - "specs/features/124-song-metadata-editor/spec.md"
  - "specs/features/132-song-level-directive-settings/spec.md"
  - "specs/complete/126-sequence-page-mockup-conformance/spec.md"
  - "specs/features/131-bank-drawer-instruments-effects/spec.md"
  - "specs/complete/117-visual-composition-workspace/"
  - "specs/features/137-classic-song-convert/spec.md"
  - "specs/global/mockups/02-song-page.html"
---

# Feature Specification: Song page mockup conformance (Desktop)

> **Status: planned (2026-12-24).** Opened 2026-12-15 during the Desktop UX redesign review.
> Fills the missing page-level conformance spec for mockup 02 — every other
> Visual page has one (126/127/121/128/130); the Song page's slices are
> specced individually in 124/132/131 but nothing owns the page as a whole.
> Open questions resolved 2026-12-24 (see Resolved decisions); plan.md passes
> the Constitution Check.

## Summary

Restyle the Song page to shared mockup 02 — the simplified Song page: a
section/form overview where each role references one sequence (with an
**Edit sequence** path to the Sequence page), a Sequence Bank drawer whose
Pattern source is labelled wrapper-only, a metadata panel and a compact
Song Settings summary in their display state (edit interactions land in
124/132, Resolved decision 6), and a separate classic-song empty state.
Rendering and presentation only, plus one explicit carve-out: the 117
US2.3 pattern-drop wrapper (Resolved decision 4); the functional slices
stay owned by 124 (metadata), 132 (settings), and 131 (bank tags).

## Problem

- The Song page renders with ad-hoc styles, not the `vocab.css` vocabulary;
  section/form arrangement, Sequence Bank, group-into-sequence and
  Edit sequence paths (shipped in 117) are not presented per mockup 02.
- Mockup 02 exists with captures at 1024/1280/1920 in both themes, but no
  spec tracks migrating the page to it.

## User scenarios

### User Story 1 — Song page reads like mockup 02 (Priority: P1)

**Independent test**: open the Song page at 1024, 1280 and 1920, both themes;
side-by-side with `png/02-song-page-*.png` passes.

**Acceptance scenarios**:

1. **Given** a section/form song, **When** rendered, **Then** the page shows a
   Sections row (select the arrangement), a Form main row (drag to reorder,
   right-click for duplicate / remove), and per-section role cards — each
   role references exactly one sequence, never its constituent patterns.
2. **Given** a role card, **When** rendered, **Then** it carries the channel
   colour chip, the sequence reference with pattern/step counts, and an
   **Edit sequence** button.
3. **Given** the bank drawer on the Song page, **When** rendered, **Then** it
   lists the Sequence Bank; the Pattern source is labelled as creating a
   sequence on drop (wrapper-only), not bare pattern items.
4. **Given** a classic song without sections, **When** rendered, **Then** the
   separate classic empty state is shown (mockup 02 `classic-empty` example),
   not the section/form overview.
5. **Given** the metadata panel, **When** rendered, **Then** it shows song
   name / artist / description / tags with an **Edit metadata** action that
   opens the fields in place (functional behavior per 124).
6. **Given** the Song Settings summary, **When** rendered, **Then** it sits
   compactly below the metadata with an in-place editor (functional behavior
   per 132); chip region variants (NES/SMS, Game Boy has no region) render
   per mockup 02's `nes-region` / `sms-region` examples.

### User Story 2 — Edit sequence path round-trips (Priority: P1)

**Independent test**: from a role card choose **Edit sequence** → the
Sequence page opens with section/role/sequence context and a return action
(126 US1 scenario 5); returning lands back on the Song page with the same selection.

## Requirements

### Functional requirements

- **FR-001**: The Song page MUST use the `vocab.css` classes with channel
  colours from `@beatbax/ui-tokens/channel-meta.ts` only (122 FR-007 /
  118 FR-014) — role cards, section buttons, bank items, drawer.
- **FR-002**: The section/form overview MUST present one sequence reference
  per role; dropping a pattern from the drawer MUST be labelled as creating a
  sequence (wrapper-only Pattern source), MUST create the one-pattern
  `<pattern>_seq` wrapper (smallest available numeric suffix on collision,
  also avoiding generated `<section>_<role>` names) and assign it to the
  role in one undoable edit (117 US2.3, Resolved decision 4), and MUST NOT
  otherwise change `.bax` semantics (117 US2). Bank drops on a role card
  ASSIGN: the role's item list becomes exactly the dropped reference,
  replacing prior items (including scaffold rest placeholders, 117 decision
  14); sequence drops assign the dropped sequence the same way (117 US2.2).
- **FR-003**: **Edit sequence** MUST open the Sequence page with
  Song/section/role/sequence context and a return action (117 US2.6,
  mockup 01 callout "Opened from Song").
- **FR-004**: The metadata panel and Song Settings summary MUST render per
  mockup 02; their edit interactions are owned by 124/132 and MUST NOT be
  re-specified here.
- **FR-005**: Classic songs (no `section`/`form`) MUST show the separate
  empty state; opening the page never rewrites existing songs silently
  (117 US2.4).
- **FR-006**: No behaviour change to arrangement editing, drag-and-drop,
  context actions, undo, or write paths — rendering and presentation only,
  **except** the assign-on-drop of Resolved decision 4 (117 US2.2/US2.3
  alignment: bank drops replace the role's item list with the dropped
  reference — wrapper `<pattern>_seq` for patterns — as one undoable
  edit), which is specified here and tested as such. All other role-item
  mechanics (context-menu inserts, reorder, transfer, delete refusals,
  group into sequence) stay exactly as shipped in 117.
- **FR-007**: The page MUST be responsive per the shell standard
  (1024×700 min, breakpoints 1100/1440 only), matching the 1024/1280/1920
  captures.

### Non-goals

- Metadata editing behavior (124); Song-level directive settings UI (132);
  Instruments/Effects banks in the drawer (131).
- Sequence page internals (126); Pattern page (120/017 mockup 17).
- New arrangement actions beyond 113/117 — **except** the pattern-drop
  wrapper (117 US2.3) explicitly brought into scope by Resolved decision 4.
  The explicit **Wrap in sequence** action (117 US2.4) and the one-click
  classic-song **convert to sections/form** (Resolved decision 1) remain out
  of scope; both are unimplemented 117 gaps tracked for follow-up functional
  specs (convert: spec 137).
- The channel-instrument **picker** on the role card (behavior change;
  follow-up functional spec extending 131 — Resolved decision 3).

## Success criteria

- **SC-001**: Side-by-side review vs mockup 02 passes at 1024/1280/1920, both
  themes; recorded in the QA checklist.
- **SC-002**: Existing Song page / arrangement tests pass; channel-colour
  conformance test (`tests/channel-color-conformance.test.ts`) extended to
  role cards and bank items.
- **SC-003**: Mockup 02 examples each have a matching rendered state in the
  app: `classic-empty`, `nes-region`, `sms-region` ship with 133;
  `metadata-edit` and `settings-edit` ship with 124/132 respectively
  (Resolved decision 6) and are tracked in the QA checklist until then.

## Assumptions

- The rendering home is `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
  with the bank drawer shared with 126/131.
- 124 and 132 land after this spec (124 plan decision 2); 133 requires the
  panels to exist in the layout in their display state so the page matches
  mockup 02 (Resolved decision 6).

## Resolved decisions (2026-12-24)

1. **Classic empty state (was OQ1).** 133 keeps the existing 117 US2.7
   "Create first section" rest-backed scaffold exactly as shipped — no new
   action. The desired one-click "convert to sections/form" has no spec
   anywhere (117 lists it as a non-goal) and is a behavior change, so it is
   specified in follow-up **spec 137** (`specs/features/137-classic-song-convert/`,
   draft). 133's empty state is presentation-only per mockup 02.
2. **Both arrangement views stay (was OQ2).** The section buttons row AND the
   form row both render per mockup 02 — 117 US2.5 (shipped) requires both
   views; merging them would amend 117.
3. **Channel instrument label (was OQ3).** The role card carries the role's
   channel instrument as a **read-only label**, matching the Mix page's source
   label. The picker itself is a behavior change (one undoable
   `channel … inst=` rewrite) and MUST be specced separately — a follow-up
   functional spec extending 131, not this spec.
4. **Pattern-drop wrapper implemented in 133 (spec-vs-code gap).** 117 US2.3
   (pattern drop on a Song role creates a one-pattern `<pattern>_seq` and
   assigns it, one undoable edit) was never implemented — the shipped drop
   path inserts the bare pattern name. 133 implements the wrapper so the
   mockup-02 "drop to create a sequence" label is truthful; FR-002/FR-006
   amended accordingly. **Bank drops on role cards ASSIGN:** a drop replaces
   the role's item list with exactly the dropped reference — a sequence drop
   assigns that sequence (117 US2.2); a pattern drop creates the
   `<pattern>_seq` wrapper and assigns it (117 US2.3) — in one undoable
   edit, replacing prior items including scaffold rest placeholders
   (117 decision 14). Replaced items' definitions are untouched (they remain
   in the bank, possibly Unused); one undo restores the role. Deliberate
   multi-item construction remains via the context-menu Insert
   before/after…; local drag reorder/transfer on needs-conversion cards is
   unchanged. Remaining unimplemented gaps, gap-noted for follow-up
   functional specs: **Wrap in sequence** (117 US2.4); the Sequence page's
   section-role drop path (127 FR-005) still inserts at gap — coordinate
   separately.
5. **Cards for all roles.** Every role renders as a card; the timeline-lane
   presentation leaves the Song page (pattern-level timelines live on the
   Sequence page, 117 FR-018). Single-sequence roles render the mockup-02
   card (channel chip, role name, sequence reference with pattern/step
   counts, instrument label, **Edit sequence**). Legacy roles (direct
   patterns or multiple items) render a **needs-conversion** card per 117
   US2.4 — items listed as chips with today's editing preserved (selection,
   context menu, keyboard, drag reorder, group into sequence; bank drops
   assign per decision 4); the explicit Wrap in sequence action is NOT added
   (decision 4).
6. **Metadata / Song Settings panels are display-only in 133.** 133 renders
   both panels per mockup 02 in their read state with live AST data
   (`ast.metadata`; `bpm`/`stepsPerBar`/`scale`/chip/region directives,
   including the NES/SMS region variants) and owns the shared panel CSS.
   The **Edit metadata** / **Edit settings** buttons, in-place forms and
   write-back land in 124/132, which land after 133 (124 plan decision 2:
   "133 draws the panel slot per mockup 02; 124 fills it with behavior").
   SC-003's `metadata-edit` / `settings-edit` example states are therefore
   delivered by 124/132, not 133; `classic-empty`, `nes-region` and
   `sms-region` are delivered by 133.

## References

- Mockups: `specs/global/mockups/02-song-page.html` and `png/02-song-page-*.png`
- `specs/features/124-song-metadata-editor/spec.md`, `specs/features/132-song-level-directive-settings/spec.md`, `specs/complete/126-sequence-page-mockup-conformance/spec.md`, `specs/features/131-bank-drawer-instruments-effects/spec.md`
- `specs/complete/117-visual-composition-workspace/spec.md` (Song page behavior, US2)
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`, `features/bank-drawer/DesktopBankDrawer.tsx`
