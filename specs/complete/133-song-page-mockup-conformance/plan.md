# Implementation Plan: Song page mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-24 (amended same day) | **Branch**: `feat/133-song-page-mockup-conformance`

## Summary

Restyle the Song page to shared mockup 02 — **simplified per issue #304
amendment**: the Song page is overview + navigation, not item-level editing.
A `bb-song-page` vocabulary section in `styles.css` mirroring
`specs/global/mockups/vocab.css` / `02-song-page.html` values as reference
(121/126 precedent — the app never links the generated mockup stylesheet);
channel **cards as read-only summaries with navigation** (no item chips, no
context menu, no keyboard editing, no drag reorder, no bank drops); Sections
row + Form row restyled to the `secbtn` / `.form .f` vocabulary with
insertion-marker drag feedback and conditional collapse (FR-008); the classic
empty state per mockup 02; display-state metadata and Song Settings panels
(edit interactions land in 124/132); **no bank drawer on the Song page**;
an **Edit sequence** button that is a thin caller of 126's shipped
`openSequenceWithContext` API; a read-only channel-instrument label on channel
cards.

## Resolved decisions

Spec-level (2026-12-24, amended same day, recorded in spec.md): (1) classic
empty state keeps the 117 US2.7 scaffold; one-click convert → spec 137;
(2) Sections row always renders, Form row conditionally hidden when identical
(FR-008, decision 8); (3) read-only instrument label on the channel card, picker
specced separately; (4) **assign-on-drop REVERTED** — no bank drawer, no drop
targets on the Song page; (5) **channel cards are read-only + navigation** — no
item-level editing, "needs conversion" concept removed; (6) metadata/settings
panels are display-only in 133, shared panel CSS owned here, edit UI in
124/132; (7) **no bank drawer on the Song page** — `bankFocusForPage('song')`
returns `'none'`; (8) **Sections/Form collapse when identical** (FR-008);
(9) **form name as inline prefix** — `MAIN [intro] [verse] ...` rather than
a "Form main" heading; display-only in 133, multi-form editing tracked in
issue #320.

Plan-level implementation decisions:

9. **Class vocabulary keeps the `bb-song-page__` prefix**; new elements
   mirror mockup 02 names. Values mirror vocab.css/mockup 02 as reference,
   dark + light. Channel colour arrives as `--bb-channel` set once per card
   from `getChannelColor(chip, channel)` — no inline colour styles (FR-001).
10. **Land order**: 126 has shipped (`openSequenceWithContext`) — 133's Edit
    sequence button is a thin caller. 124/132 land after 133 and rebase onto
    133's panel CSS and display-state markup. 131 is unaffected (it targets
    other pages' drawers).
11. **Already on the branch (kept)**: CSS vocabulary restyle, metadata /
    settings display panels, section ×N corner tag, form drag insertion
    marker, classic empty state notice, Edit sequence wiring, app-core
    `patternCount` + `roleInstruments` projections, `assignBankDropToRole`
    helper (additive, tested, not wired to Song page).
12. **To be reverted after spec approval**: bank drawer Song focus (T013),
    assign-on-drop wiring in the drop handler (T014), channel-card item editing
    on cards (item chips, context menu, keyboard moves, drag reorder — part of
    T010), "needs conversion" card variant.

## Technical context

- **Packages / surfaces**: `apps/desktop` renderer only —
  `features/song-page/DesktopSongPage.tsx` (page restyle, read-only channel
  cards, panels, Edit sequence), `lib/desktop-workspace.ts` (host wiring:
  `onEditSequence` → `openSequenceWithContext`), `styles.css` (restyled
  `bb-song-page` section). `packages/app-core` additive only:
  `editor/song-page-model.ts` (role sequence summary + instrument
  projection). `packages/app-core/utils/visual-page.ts`: `bankFocusForPage`
  changed so `'song'` → `'none'`. `packages/engine` untouched; channel
  colours from `@beatbax/ui-tokens/channel-meta` (`getChannelColor`) only.
- **Language**: TypeScript (strict), ESM; React function components as today.
- **Testing**: Jest (jsdom) via `npm test`; e2e under
  `apps/desktop/tests/e2e/`; `npm run mockups:check` drift guard stays green.
- **Client profile**: desktop-full. Web-lite and Code Mode untouched.
- **Performance / constraints**: the Song page re-renders on source updates
  only (no playhead ticks); no new observers or measuring. Light + dark
  themes required. Responsive per FR-007: 1024×700 min, layout breakpoints
  1100/1440 only, matching the 1024/1280/1920 captures.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — every displayed
      value already parses from `.bax` today; grammar untouched.
- [x] AST / ISM / scheduler / expansion impact identified — none; the
      app-core changes are an additive read-only projection extension.
- [x] Plugins remain isolated; core does not gain plugin dependencies —
      colours come from the existing `ui-tokens` package.
- [x] Determinism and compatibility preserved — no store schema or file
      format change; opening the page never rewrites existing songs (FR-005).
      The amendment **removes** behavior (item editing, bank drawer) rather
      than adding it — strictly reducing the editing surface.
- [x] Tests planned for new behavior — jsdom class/structure assertions per
      FR, channel-colour conformance extension (SC-002), full suite green.

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/song-page-model.ts          additive: patternCount on seq items, roleInstruments map
packages/app-core/src/utils/visual-page.ts               changed: bankFocusForPage('song') → 'none'
packages/app-core/tests/song-page-model.test.ts          extend: summary + instrument projection
apps/desktop/src/renderer/src/styles.css                 restyled bb-song-page vocabulary section (dark + light)
apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx
                                                          read-only channel cards, sections/form rows, empty state, panels, Edit sequence
apps/desktop/src/renderer/src/lib/desktop-workspace.ts   wire onEditSequence → openSequenceWithContext
apps/desktop/tests/desktop-song-page.test.ts             update for read-only cards
apps/desktop/tests/desktop-song-page-chrome.test.ts      update: panels, empty state, Edit sequence, collapsed form, legacy channels
apps/desktop/tests/channel-color-conformance.test.ts     extend: channel cards (SC-002)
docs/qa/visual-composition-workspace.md                  SC-001 side-by-side checklist + gap notes
```

## Implementation

### Shared CSS vocabulary (styles.css)

Restyle the existing `bb-song-page` section to mockup 02 values as reference:
page padding/gaps, overview column (max-inline-size 960px), section buttons
(`secbtn` incl. `.on` selected outline, `.add` dashed, `.repeat-tag` corner
badge), form row with inline name prefix (`.form-row` flex layout, `.form-name`
uppercase muted label, `.form` chips incl. `.on`, `.insert-marker` drag
feedback, `.form-hint` muted helper text),
channel-card grid (two columns `minmax(280px, 1fr)`) and card anatomy (92px name
column / flex ref / auto button, min-height 74px), channel chip (20px,
`--bb-channel` background), sequence ref (name + muted "N patterns · M
steps"), legacy channel read-only item list, panels (metadata/settings card,
heading row, summary grids, description pre-wrap), empty state (notice info
panel). Channel colour arrives as a `--bb-channel` custom property set once
per card from `getChannelColor(chip, channel)` — no inline colour styles
(FR-001). The panel card/heading/summary/form CSS defined here is the shared
contract 124/132 rebase onto; name the edit-form classes now
(`bb-song-page__metadata-form`, `bb-song-page__settings-form`) so 124/132 do
not restyle.

### Song page model extensions (app-core, additive)

`packages/app-core/src/editor/song-page-model.ts`:

- `SongPageRoleItem` gains `patternCount` for `kind: 'seq'` items: the
  number of pattern occurrences in the sequence (repeat multipliers
  included, nested sequences counted recursively, cycle-safe like
  `measure()`). Together with the existing `steps` this renders the
  mockup's "N patterns · M steps" ref line.
- `SongPageModel` gains `roleInstruments: Record<string, string>` — role
  name → bound instrument name — projected by extending the existing
  `roleChannels()` walk (AST `channels` entries plus the
  `channel N => inst X role Y` source-regex fallback). Read-only
  presentation data; no write path.

### Bank drawer removal from Song page

`packages/app-core/src/utils/visual-page.ts`: `bankFocusForPage('song')`
returns `'none'` instead of `'sequences'`. The drawer shows its "no bank"
empty state on the Song page. No changes to `DesktopBankDrawer.tsx` are
needed — the Song-focus presentation code on the branch is reverted.

### Channel cards — read-only + navigation (FR-001/FR-002, US1 scenarios 1–3)

`DesktopSongPage.tsx`: the channel-cards grid per selected section.

- **Single-sequence channel** (exactly one item, `kind: 'seq'`): mockup-02 card —
  channel chip (channel number from `roleChannels`, colour via `--bb-channel`),
  role name, sequence reference (name + "N patterns · M steps" from the model
  extension), read-only instrument label (`roleInstruments`, omitted when
  unbound), and an **Edit sequence** button (US2). The card is **not** a drop
  target. No item chips, no context menu, no keyboard item editing.
- **Legacy channel** (direct patterns, multiple items, or a single `pat` item):
  read-only card — channel chip, role name, and a comma-separated list of
  item names with a muted hint ("N items · edit on the Sequence page"). No
  editing affordances. The "needs conversion" concept is removed entirely.
- Sections row, Form row (inline name prefix + chips per decision 9), section
  rename/delete, + New section, form
  drag-reorder (with insertion marker) and right-click duplicate/remove:
  interactions unchanged from the pre-amendment branch state, presentation
  restyled to the `secbtn` / `.form .f` vocabulary.
- **Sections/Form collapse (FR-008)**: when `formSections` equals
  `sectionNames` in order (every section appears exactly once, in declaration
  order), the Form row is not rendered. The Sections row's ×N corner tags
  still show repeat counts when repeats exist.
- The "Song text" preview block: not in mockup 02 — removed from the page.

### Classic empty state (FR-005, US1 scenario 4)

Restyle `bb-song-page__empty` to mockup 02's `classic-empty` example:
heading + info `notice` panel with the explanation text and the existing
**Create first section** button (117 US2.7 scaffold, behavior unchanged).
No convert action (spec 137 owns it).

### Metadata + Song Settings display panels (FR-004, US1 scenarios 5–6)

New `song-overview` column at the top of the page containing two cards:

- **Song metadata** — heading + Name / Artist / Tags row + full-length
  wrapping Description, values from `ast.metadata`. Display only; no Edit
  button yet (124 lands after).
- **Song Settings** — compact summary directly below metadata: Tempo (saved
  `bpm`), Steps per bar, Scale, Chip, and Region only for NES/SMS (Game Boy
  shows none), values from the parsed directives. Display only; 132 adds the
  editor.

Both panels render when their data exists; empty metadata shows the fields
with empty values so the layout matches the captures.

### Edit sequence wiring (FR-003, US2)

`createDesktopSongPage` gains an option
`onEditSequence?: (info: { section: string; role: string; sequence: string }) => void`;
`desktop-workspace.ts` wires it to the shipped `openSequenceWithContext`.
The button renders on single-sequence cards only, calling with the selected
section, role name and sequence name. The return path is 126's context-bar
**← Song** button; the Song page component stays mounted (host
`display:none`), so the selected section survives the round-trip.

## Testing strategy

### Unit (app-core)

- `packages/app-core/tests/song-page-model.test.ts`: `patternCount`
  (repeats, nested seqs, cycles) and `roleInstruments` (AST + source
  fallback, unbound roles omitted).
- `packages/app-core/tests/section-form-writeback.test.ts`: `assignBankDropToRole`
  helper tests remain (the helper stays in app-core, just not wired to the
  Song page).

### jsdom (apps/desktop)

- `apps/desktop/tests/desktop-song-page.test.ts`: update for read-only cards —
  no item chips, no context menu on cards, no keyboard item editing. Sections
  row + form row render per vocabulary; form collapse when identical; classic
  empty state renders with Create first section.
- `apps/desktop/tests/desktop-song-page-chrome.test.ts`: metadata panel values
  incl. full-length description; settings summary incl. region only for
  NES/SMS; Edit sequence calls `onEditSequence` with section/role/sequence;
  single-sequence card shows chip + ref counts + instrument label + Edit
  sequence; legacy channel card shows read-only item list; form row hidden when
  sections and form are identical; form row shown when repeats exist.
- `apps/desktop/tests/channel-color-conformance.test.ts`: channel cards assert
  channel colour via class + `--bb-channel` custom property from
  `getChannelColor`, not computed style (SC-002).

### Integration / e2e

- Edit sequence → Sequence page context bar ("Opened from Song", section ›
  role › seq) → **← Song** returns with the same section selected (US2).

### Manual / QA

- `docs/qa/visual-composition-workspace.md`: SC-001 side-by-side vs
  `specs/global/mockups/png/02-song-page-*.png` at 1024/1280/1920, both
  themes; record gap notes — item-level editing moved to Sequence page
  exclusively; no bank drawer on Song page; metadata/settings edit UI pending
  124/132 (mockup variants to be added by those specs); convert action pending
  spec 137; instrument picker pending its own functional spec.

## Migration and compatibility

None for song files — no write path changes. The amendment removes behavior
(item editing, bank drawer) from the Song page; all editing capabilities
remain available on the Sequence page. `bankFocusForPage('song')` changing
from `'sequences'` to `'none'` is the only behavioral change — the drawer
shows its empty state on the Song page.

## Open implementation questions

1. None blocking. The `assignBankDropToRole` helper remains in app-core
   (additive, tested) for potential future use on the Sequence page —
   coordinate separately if assign semantics should apply there.
