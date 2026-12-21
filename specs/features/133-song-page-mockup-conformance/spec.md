---
title: "Song page mockup conformance (Desktop): mockup 02 simplified Song page"
id: 133
slug: "song-page-mockup-conformance"
status: draft
authors:
  - "kadraman"
created: "2026-12-15"
updated: "2026-12-15"
issue: "https://github.com/kadraman/beatbax/issues/304"
area: desktop
related:
  - "specs/features/124-song-metadata-editor/spec.md"
  - "specs/features/132-song-level-directive-settings/spec.md"
  - "specs/features/126-sequence-page-mockup-conformance/spec.md"
  - "specs/features/131-bank-drawer-instruments-effects/spec.md"
  - "specs/complete/117-visual-composition-workspace/"
  - "specs/global/mockups/02-song-page.html"
---

# Feature Specification: Song page mockup conformance (Desktop)

> **Status: draft.** Opened 2026-12-15 during the Desktop UX redesign review.
> Fills the missing page-level conformance spec for mockup 02 — every other
> Visual page has one (126/127/121/128/130); the Song page's slices are
> specced individually in 124/132/131 but nothing owns the page as a whole.

## Summary

Restyle the Song page to shared mockup 02 — the simplified Song page: a
section/form overview where each role references one sequence (with an
**Edit sequence** path to the Sequence page), a Sequence Bank drawer whose
Pattern source is labelled wrapper-only, an editable metadata panel, a
compact Song Settings summary with an in-place editor, and a separate
classic-song empty state. Rendering and presentation only; the functional
slices stay owned by 124 (metadata), 132 (settings), and 131 (bank tags).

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
  sequence (wrapper-only Pattern source) and MUST NOT change `.bax`
  semantics (117 US2).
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
  context actions, undo, or write paths — rendering and presentation only.
- **FR-007**: The page MUST be responsive per the shell standard
  (1024×700 min, breakpoints 1100/1440 only), matching the 1024/1280/1920
  captures.

### Non-goals

- Metadata editing behavior (124); Song-level directive settings UI (132);
  Instruments/Effects banks in the drawer (131).
- Sequence page internals (126); Pattern page (120/017 mockup 17).
- New arrangement actions beyond 113/117.

## Success criteria

- **SC-001**: Side-by-side review vs mockup 02 passes at 1024/1280/1920, both
  themes; recorded in the QA checklist.
- **SC-002**: Existing Song page / arrangement tests pass; channel-colour
  conformance test (`tests/channel-color-conformance.test.ts`) extended to
  role cards and bank items.
- **SC-003**: Mockup 02 examples (`classic-empty`, `metadata-edit`,
  `settings-edit`, `nes-region`, `sms-region`) each have a matching rendered
  state in the app.

## Assumptions

- The rendering home is `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
  with the bank drawer shared with 126/131.
- 124 and 132 land independently; this spec only requires the panels to
  exist in the layout so the page matches mockup 02.

## Open questions

1. Should the classic empty state offer a one-click "convert to
   sections/form" (117 Beginner Mode), or stay read-only for v1?
2. Keep both the section buttons row and the form timeline, or merge into one
   control (mockup 02 shows both; 117 US2.5 requires both views)?
3. **Channel default instrument.** The channel's `inst` binding
   (`channel N => inst x seq y`, or `channel auto form main inst=…` in
   Beginner songs — 008) is song-level, not sequence-level, and today is only
   editable in Code mode or at creation time (New Song wizard / MIDI import);
   the Song role card and Mix strip show it read-only at most. Should the
   Song-page role card display the role's channel instrument as a label, and
   should a follow-up functional spec (extends 131, which owns the Instruments
   bank) allow changing it from the Song page or the Sequence-page lane head?
   Recommendation: 133 (rendering-only) MAY add the read-only instrument label
   to the role card to match the Mix page's source label; the picker itself
   is a behavior change (one undoable `channel … inst=` rewrite) and MUST be
   specced separately — not in this spec.

## References

- Mockups: `specs/global/mockups/02-song-page.html` and `png/02-song-page-*.png`
- `specs/features/124-song-metadata-editor/spec.md`, `specs/features/132-song-level-directive-settings/spec.md`, `specs/features/126-sequence-page-mockup-conformance/spec.md`, `specs/features/131-bank-drawer-instruments-effects/spec.md`
- `specs/complete/117-visual-composition-workspace/spec.md` (Song page behavior, US2)
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`, `features/bank-drawer/DesktopBankDrawer.tsx`
