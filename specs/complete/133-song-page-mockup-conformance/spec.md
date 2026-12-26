---
title: "Song page mockup conformance (Desktop): mockup 02 simplified Song page"
id: 133
slug: "song-page-mockup-conformance"
status: complete
authors:
  - "kadraman"
created: "2026-12-15"
updated: "2026-12-26"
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

> **Status: complete (shipped in #322, 2026-12-26; amended 2026-12-24).** Opened 2026-12-15 during
> the Desktop UX redesign review. **Amended same day** after first implementation
> review (issue #304): the Song page is simplified to **overview + navigation**,
> not item-level editing. The original draft gave the Song page a full editing
> surface (item chips, context menus, keyboard moves, drag reorder, bank-drop
> assign) that duplicated the Sequence page's job. This amendment removes that
> surface. See Resolved decisions 4, 5, 7, 8.

## Summary

Restyle the Song page to shared mockup 02 — the simplified Song page: a
section/form overview where each channel references one sequence (with an
**Edit sequence** path to the Sequence page), a metadata panel and a compact
Song Settings summary in their display state (edit interactions land in
124/132), and a separate classic-song empty state. **Rendering, presentation,
and navigation only.** The Song page has **no bank drawer** and **no
item-level editing** — pattern/sequence arrangement lives exclusively on the
Sequence page. Channel cards are read-only summaries with a navigation action.

## Problem

- The Song page renders with ad-hoc styles, not the `vocab.css` vocabulary.
- The original 133 draft (pre-amendment) specified a full item-level editing
  surface on the Song page — item chips, context menus, keyboard moves, drag
  reorder, group-into-sequence, bank-drop assign. First implementation review
  (issue #304) found this duplicates the Sequence page and confuses users:
  the Song page should answer "what does my song look like?", not "how do I
  edit individual items?"

## Design principle

```
Song page       → "What does my song look like?" (overview, arrangement, navigation)
Sequence page   → "What patterns are in this sequence?" (sequence-level editing)
Pattern page    → "What notes are in this pattern?" (note-level editing)
```

The Song page is the top of the hierarchy. It shows the big picture and
provides navigation paths to detail pages. It does not compete with the
Sequence page for editing surface.

## User scenarios

### User Story 1 — Song page reads like mockup 02 (Priority: P1)

**Independent test**: open the Song page at 1024, 1280 and 1920, both themes;
side-by-side with `png/02-song-page-*.png` passes.

**Acceptance scenarios**:

1. **Given** a section/form song, **When** rendered, **Then** the page shows a
   Sections row (select the arrangement), a Form row (drag to reorder with
   insertion feedback, right-click for duplicate / remove), and a Channels
   section — per-channel cards, each a **read-only summary** with a navigation
   action, not an editing surface.
2. **Given** a single-sequence channel card, **When** rendered, **Then** it
   carries the channel colour chip, the role name, the sequence reference
   with pattern/step counts, a read-only instrument label, and an
   **Edit sequence** button that opens the Sequence page with context.
3. **Given** a legacy channel (bare patterns or multiple items), **When**
   rendered, **Then** it shows a read-only list of item names with a hint
   that editing happens on the Sequence page. No item chips, no context
   menu, no drag handles.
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
7. **Given** a song where every section appears exactly once in the form in
   declaration order, **When** rendered, **Then** the Form row is hidden
   (collapsed into the Sections row — mockup 02 `collapsed-form` example).
   When the form has repeats or custom ordering, both rows are shown.

### User Story 2 — Edit sequence path round-trips (Priority: P1)

**Independent test**: from a channel card choose **Edit sequence** → the
Sequence page opens with section/role/sequence context and a return action
(126 US1 scenario 5); returning lands back on the Song page with the same selection.

## Requirements

### Functional requirements

- **FR-001**: The Song page MUST use the `vocab.css` classes with channel
  colours from `@beatbax/ui-tokens/channel-meta.ts` only (122 FR-007 /
  118 FR-014) — channel cards, section buttons, panels. Channel colour arrives
  as a `--bb-channel` custom property set once per card from
  `getChannelColor(chip, channel)` — no inline colour styles.
- **FR-002**: Channel cards are **read-only summaries with navigation**.
  Single-sequence channels show channel chip, role name, sequence reference
  (name + "N patterns · M steps"), read-only instrument label, and an
  **Edit sequence** button. Legacy channels (bare patterns or multiple items)
  show a read-only item-name list with a hint that editing happens on the
  Sequence page. **No item-level editing on the Song page**: no item chips,
  no context menu, no keyboard item moves, no drag reorder within roles, no
  bank-drop targets, no group-into-sequence. The cards render under a
  **Channels** heading (not the section name — section names already appear
  in the Sections and Form rows).
- **FR-003**: **Edit sequence** MUST open the Sequence page with
  Song/section/role/sequence context and a return action (117 US2.6,
  mockup 01 callout "Opened from Song"). This is a thin caller of 126's
  shipped `openSequenceWithContext` API.
- **FR-004**: The metadata panel and Song Settings summary MUST render per
  mockup 02; their edit interactions are owned by 124/132 and MUST NOT be
  re-specified here.
- **FR-005**: Classic songs (no `section`/`form`) MUST show the separate
  empty state; opening the page never rewrites existing songs silently
  (117 US2.4).
- **FR-006**: No behaviour change to arrangement editing, drag-and-drop,
  context actions, undo, or write paths — rendering, presentation, and
  navigation only. The Song page has **no bank drawer** (the drawer's Song
  focus is removed; `bankFocusForPage('song')` returns `'none'`). All
  item-level arrangement editing (insert, remove, reorder, transfer, group,
  assign) lives exclusively on the Sequence page.
- **FR-007**: The page MUST be responsive per the shell standard
  (1024×700 min, breakpoints 1100/1440 only), matching the 1024/1280/1920
  captures.
- **FR-008**: When every section appears exactly once in the form in
  declaration order, the Form row MUST be hidden (collapsed). When the form
  has repeats or a different order, both Sections and Form rows MUST be
  shown. This is a presentational conditional — no data change.

### Non-goals

- Metadata editing behavior (124); Song-level directive settings UI (132);
  Instruments/Effects banks in the drawer (131).
- Sequence page internals (126); Pattern page (120/017 mockup 17).
- **Item-level editing on the Song page** — all role-item mechanics (insert,
  remove, reorder, transfer, group into sequence, bank-drop assign) are
  explicitly out of scope. They live on the Sequence page.
- **Bank drawer on the Song page** — removed per amendment. The drawer
  continues to serve the Sequence and Pattern pages.
- New arrangement actions beyond 113/117.
- The explicit **Wrap in sequence** action (117 US2.4) and the one-click
  classic-song **convert to sections/form** (convert: spec 137).
- The channel-instrument **picker** on the channel card (behavior change;
  follow-up functional spec extending 131).

## Success criteria

- **SC-001**: Side-by-side review vs mockup 02 passes at 1024/1280/1920, both
  themes; recorded in the QA checklist.
- **SC-002**: Existing Song page / arrangement tests pass; channel-colour
  conformance test (`tests/channel-color-conformance.test.ts`) extended to
  channel cards.
- **SC-003**: Mockup 02 examples each have a matching rendered state in the
  app: `classic-empty`, `nes-region`, `sms-region`, `collapsed-form`,
  `legacy-channels` ship with 133. `metadata-edit` and `settings-edit`
  mockup variants will be added when 124/132 land (those specs own the edit
  interactions); until then the panels are display-only.

## Assumptions

- The rendering home is `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`.
- 124 and 132 land after this spec; 133 requires the panels to exist in the
  layout in their display state so the page matches mockup 02.
- The bank drawer is not shown on the Song page. `bankFocusForPage('song')`
  returns `'none'` (changed from `'sequences'`).

## Resolved decisions (2026-12-24, amended same day)

1. **Classic empty state.** 133 keeps the existing 117 US2.7 "Create first
   section" rest-backed scaffold exactly as shipped — no new action. The
   one-click "convert to sections/form" is specified in follow-up **spec 137**.
   133's empty state is presentation-only per mockup 02.
2. **Sections and Form rows.** Both rows render per mockup 02 when the form
   has repeats or custom ordering. When every section appears exactly once
   in declaration order, the Form row is hidden (FR-008, decision 8). The
   Sections row always renders.
3. **Channel instrument label.** The channel card carries the role's channel
   instrument as a **read-only label**. The picker itself is a behavior
   change and MUST be specced separately — a follow-up functional spec
   extending 131.
4. **Assign-on-drop REVERTED (amendment).** The original decision 4 specified
   bank-drop assign on the Song page (drop replaces the role's item list,
   creating a `<pattern>_seq` wrapper for patterns). This is **reverted**:
   the Song page has no bank drawer and no drop targets. The
   `assignBankDropToRole` helper remains in app-core (additive, tested) for
   potential future use on the Sequence page, but is not wired to the Song
   page. The Sequence page's section-role drop path (127 FR-005) is
   unchanged.
5. **Channel cards are read-only + navigation (amended).** Every channel
   renders as a card under a **Channels** heading. Single-sequence channels
   show the mockup-02 card (channel chip, role name, sequence reference with
   pattern/step counts, instrument label, **Edit sequence**). Legacy channels
   show a read-only item-name list with a hint that editing happens on the
   Sequence page. **No item-level editing on any card** — no chips, no
   context menu, no keyboard moves, no drag reorder, no group-into-sequence.
   The "needs conversion" concept is removed entirely. The heading is
   "Channels" (not the section name) to avoid colliding with section buttons.
6. **Metadata / Song Settings panels are display-only in 133.** 133 renders
   both panels per mockup 02 in their read state with live AST data
   (`ast.metadata`; `bpm`/`stepsPerBar`/`scale`/chip/region directives,
   including the NES/SMS region variants) and owns the shared panel CSS.
   The **Edit metadata** / **Edit settings** buttons, in-place forms and
   write-back land in 124/132.
7. **No bank drawer on the Song page (amendment, new).** The bank drawer's
   Song focus (segmented Sequences/Patterns source, wrapper-only hint,
   Authored/Generated groups) is removed. `bankFocusForPage('song')` returns
   `'none'`. The drawer continues to serve Sequence and Pattern pages.
   Spec 131 (bank drawer instruments/effects) is unaffected — it targets
   other pages.
8. **Sections/Form collapse when identical (amendment, new).** When every
   section appears exactly once in the form in declaration order, the Form
   row is hidden. The Sections row's ×N corner tags still show repeat counts
   when repeats exist. This is a presentational conditional (FR-008).
9. **Form name as inline prefix (amendment, new).** The form row displays
   the form name as an inline prefix label before the section chips —
   `MAIN [intro] [verse] [chorus] ...` — rather than a separate "Form main"
   heading above the chips. The name is display-only in 133; form renaming,
   creation, deletion, and multi-form rendering are tracked in
   [issue #320](https://github.com/kadraman/beatbax/issues/320). The grammar
   supports multiple named forms (`forms: Record<string, FormDeclNode>` in
   the AST); the Song page currently renders only the first form
   (`Object.keys(model.forms)[0]`).
10. **Info icons replace helper text (UX review, new).** Long inline helper
    text spans next to section headings are replaced with a compact ⓘ info
    icon that shows the full text as a hover tooltip. Applies to the Sections,
    Form, and Channels headings.
11. **Double-click navigates to Sequence view (UX review, new).** Double-clicking
    a section button or form chip opens the Sequence page with that section's
    context (via `openSequenceWithContext`), using the section's first role
    and its first sequence item for the context bar.
12. **Context menus use shared vocabulary (UX review, new).** All Song page
    context menus (section, form chip, role item, insert chooser) use the
    `bb-pgrid__context-menu` class vocabulary from the Sequence page — flat
    menu items with hover states, danger variant for destructive actions,
    and separators. The old `bb-song-page__menu` class is removed.
13. **Inline rename (UX review, new).** Section rename renders an input
    in-place of the section button (replacing it inline), not appended at the
    end of the Sections row. Enter commits, Escape cancels, blur commits.
14. **Vertical channel list with hardware channel types (UX review, new —
    design approved, implementation pending).** The 2-column channel card
    grid is replaced by a single-column vertical list of ALL hardware
    channels for the current chip (NES: Pulse 1, Pulse 2, Triangle, Noise,
    DMC; Game Boy: Pulse 1, Pulse 2, Wave, Noise; etc.). Each row shows:
    channel number chip (coloured), hardware channel name with capability
    description (from `getChannelMeta` + additive description metadata),
    bound role name, what the channel plays in the selected section
    (sequence ref with "1 sequence · N patterns · M steps" counts, or legacy
    item list with "N patterns" count), an **instrument dropdown**
    (selectable for ALL channels — bound and unbound — writing
    `channel N => inst X` to the source; the one approved write path on the
    Song page), and an Edit sequence button (single-sequence channels only).
    **Unbound channels are shown greyed out** (opacity 0.45) with the
    instrument dropdown set to "— none —". This replaces the card grid
    entirely (decision 5's card anatomy is superseded). Channel labels come
    from `@beatbax/ui-tokens/channel-meta` (`getChannelMeta`); capability
    descriptions are additive metadata to be added there.

## References

- Mockups: `specs/global/mockups/02-song-page.html` and `png/02-song-page-*.png`
- `specs/features/124-song-metadata-editor/spec.md`, `specs/features/132-song-level-directive-settings/spec.md`, `specs/complete/126-sequence-page-mockup-conformance/spec.md`, `specs/features/131-bank-drawer-instruments-effects/spec.md`
- `specs/complete/117-visual-composition-workspace/spec.md` (Song page behavior, US2)
- `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`
- Issue #304 amendment: "Spec amendment proposal: simplify the Song page to overview + navigation"
- Issue #320: "Song page: multi-form display and form editing" (follow-up to decision 9)
- Issue #321: "Song page: playback visualisation" (future, depends on decision 14)
