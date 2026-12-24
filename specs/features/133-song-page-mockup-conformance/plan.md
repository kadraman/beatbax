# Implementation Plan: Song page mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-24 | **Branch**: `feat/133-song-page-mockup-conformance`

## Summary

Restyle the Song page to shared mockup 02: a `bb-song-page` vocabulary
section in `styles.css` mirroring `specs/global/mockups/vocab.css` /
`02-song-page.html` values as reference (121/126 precedent — the app never
links the generated mockup stylesheet); role **cards for every role**
replacing the timeline lanes; Sections row + Form row restyled to the
`secbtn` / `.form .f` vocabulary with interactions unchanged; the classic
empty state per mockup 02; display-state metadata and Song Settings panels
(edit interactions land in 124/132, which land after 133); the Song-focus
bank drawer rebased onto 126's shipped drawer classes with mockup 02's
segmented Sequences / wrapper-only Pattern source; an **Edit sequence**
button that is a thin caller of 126's shipped `openSequenceWithContext`
API; a read-only channel-instrument label on role cards; and one explicit
behavior carve-out — **assign-on-drop** (spec Resolved decision 4,
FR-002/FR-006 amended): a bank drop on a Song role replaces the role's
item list with the dropped reference — creating `<pattern>_seq` first for
pattern drops — in one undoable edit.

## Resolved decisions

Spec-level (2026-12-24, recorded in spec.md): (1) classic empty state keeps
the 117 US2.7 scaffold; one-click convert → follow-up spec 137;
(2) both Sections row and Form row stay (117 US2.5); (3) read-only
instrument label on the role card, picker specced separately; (4)
assign-on-drop implemented in 133: bank drops replace the role's item list
with the dropped reference (wrapper `<pattern>_seq` for patterns; scaffold
placeholders replaced per 117 decision 14), one undoable edit; Wrap in
sequence (117 US2.4) remains gap-noted for a follow-up functional spec;
(5) cards for all roles, no timeline lanes on the Song page; (6)
metadata/settings panels are display-only in 133, shared panel CSS owned
here, edit UI in 124/132.

Plan-level implementation decisions:

7. **Class vocabulary keeps the `bb-song-page__` prefix** (no sharing
   constraint like 126/127's `bb-pgrid`); new elements mirror mockup 02
   names (`__role-card`, `__sequence-ref`, `__metadata-panel`, …). Values
   mirror vocab.css/mockup 02 as reference, dark + light. Existing
   `bb-song-page__*` rules are restyled in place or removed as their last
   usage migrates; jsdom selector updates land in the same PR as each
   rename. Item chips keep the existing `data-song-clip-role` /
   `data-song-clip-index` attributes so current tests keep their selectors.
8. **Drop mechanics on cards**: bank drops assign per spec decision 4
   (position-independent — the role's item list becomes exactly the dropped
   reference). Local drags (reorder within a role, transfer between roles)
   on needs-conversion cards keep the chip-midpoint `gapIndex` technique
   for positional moves; single-sequence cards have one item, so local
   drags are no-ops or refused by the existing last-item rules. Deliberate
   multi-item construction remains via the context-menu Insert
   before/after….
9. **Mockup-02 drawer elements without an existing action are QA gap notes,
   not new actions** (126 decision-10 precedent, FR-006): the drawer-head
   "+ New" (no new-sequence write path exists) and "Group into sequence"
   buttons are recorded in the QA checklist. The segmented source control,
   labels and hint text are presentation of sources that exist today.
10. **Land order**: 126 has shipped (`openSequenceWithContext`,
    `desktop-workspace.ts:1219`, context bar + return path) — 133's Edit
    sequence button is a thin caller. 124/132 land after 133 (124 plan
    decision 2) and rebase onto 133's panel CSS and display-state markup.
    131 rebases onto 126's drawer class names (126 decision 11), which 133
    extends for the Song focus — coordinate class names with 131.

## Technical context

- **Packages / surfaces**: `apps/desktop` renderer only —
  `features/song-page/DesktopSongPage.tsx` (page restyle, role cards,
  panels, drop targets, Edit sequence), `features/bank-drawer/DesktopBankDrawer.tsx`
  (Song-focus presentation), `lib/desktop-workspace.ts` (host wiring:
  `onEditSequence` → `openSequenceWithContext`), `styles.css` (restyled
  `bb-song-page` section). `packages/app-core` additive only:
  `editor/song-page-model.ts` (role sequence summary + instrument
  projection), `editor/section-form-writeback.ts` (assign-on-drop helper,
  reusing `arrangement-transaction.ts`'s `suggestFreeSeqName` /
  `insertSeqDefinition`). `packages/engine` untouched; channel colours from
  `@beatbax/ui-tokens/channel-meta` (`getChannelColor`) only.
- **Language**: TypeScript (strict), ESM; React function components as today.
- **Testing**: Jest (jsdom) via `npm test`; e2e under
  `apps/desktop/tests/e2e/`; `npm run mockups:check` drift guard stays green.
- **Client profile**: desktop-full. Web-lite and Code Mode untouched.
- **Performance / constraints**: the Song page re-renders on source updates
  only (no playhead ticks); no new observers or measuring. Light + dark
  themes required. Responsive per FR-007: 1024×700 min, layout breakpoints
  1100/1440 only, matching the 1024/1280/1920 captures; the drawer's
  existing 1280 px push/overlay behavior (117 FR-004, 126) is unchanged.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — the wrapper
      emits existing canonical `seq name = pat` syntax exactly as specified
      by the shipped spec 117 US2.3; grammar untouched; every displayed
      value already parses from `.bax` today.
- [x] AST / ISM / scheduler / expansion impact identified — none; the
      app-core changes are an additive read-only projection extension and a
      source-rewrite helper composed from existing write-back primitives
      (`rewriteSectionRoleItems`, `insertSeqDefinition`); one
      `onApplySource` call per gesture = one undoable edit.
- [x] Plugins remain isolated; core does not gain plugin dependencies —
      colours come from the existing `ui-tokens` package.
- [x] Determinism and compatibility preserved — wrapper naming is
      deterministic (smallest available numeric suffix); no store schema or
      file format change; opening the page never rewrites existing songs
      (FR-005). The single behavior carve-out (assign-on-drop) is
      spec-amended (FR-006) and aligns code with the already-authoritative
      117 US2.2/US2.3 rather than inventing new semantics; replaced items'
      definitions are never deleted and one undo restores the role.
- [x] Tests planned for new behavior — app-core unit tests (assign helper,
      model projection), jsdom class/structure assertions per FR, editing
      contract verification (existing one-edit-per-action tests keep
      passing), channel-colour conformance extension (SC-002), e2e
      round-trip (US2), full suite green per phase.

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/song-page-model.ts          additive: patternCount on seq items, roleInstruments map
packages/app-core/src/editor/section-form-writeback.ts   additive: assignBankDropToRole helper
packages/app-core/tests/song-page-model.test.ts          extend: summary + instrument projection
packages/app-core/tests/section-form-writeback.test.ts   extend: assign helper unit tests
packages/app-core/tests/visual-song-page.test.ts         extend: assign drop = one contiguous edit, undo walks back
apps/desktop/src/renderer/src/styles.css                 restyled bb-song-page vocabulary section (dark + light)
apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx
                                                          role cards, sections/form rows, empty state, panels, drop targets, Edit sequence
apps/desktop/src/renderer/src/features/bank-drawer/DesktopBankDrawer.tsx
                                                          Song-focus presentation per mockup 02 (segmented sources, labels, hint)
apps/desktop/src/renderer/src/lib/desktop-workspace.ts   wire onEditSequence → openSequenceWithContext
apps/desktop/tests/desktop-song-page.test.ts             extend/rewrite for cards; keep data-song-clip-* selectors
apps/desktop/tests/desktop-song-page-chrome.test.ts      new: panels, empty state, Edit sequence wiring, drawer Song focus
apps/desktop/tests/channel-color-conformance.test.ts     extend: role cards + bank items (SC-002)
apps/desktop/tests/e2e/editing-mode.spec.ts or desktop-integration.spec.ts
                                                          extend: Edit sequence round-trip + assign drop + undo
docs/qa/visual-composition-workspace.md                  SC-001 side-by-side checklist + gap notes
```

## Implementation

### Shared CSS vocabulary (styles.css)

Restyle the existing `bb-song-page` section to mockup 02 values as
reference: page padding/gaps (`.song`), overview column
(`.song-overview`, max-inline-size 960px), section buttons (`.secbtn`
incl. `.on` selected outline and `.add` dashed), form chips (`.form .f`
incl. `.on`), role-card grid (`.role-cards` → two columns
`minmax(280px, 1fr)`) and card anatomy (`.role-card` 92px name column /
flex ref / auto button, min-height 74px), channel chip (`.chnum` 20px,
`--bb-channel` background), sequence ref (name + muted "N patterns · M
steps"), panels (`.song-metadata` / `.song-settings` card, heading row,
summary grids, description pre-wrap), empty state (`.notice` info panel),
and the drawer additions for the Song focus. Channel colour arrives as a
`--bb-channel` custom property set once per card from
`getChannelColor(chip, channel)` — no inline colour styles (FR-001). The
panel card/heading/summary/form CSS defined here is the shared contract
124/132 rebase onto (decision 6/10); name the edit-form classes now
(`bb-song-page__metadata-form`, `bb-song-page__settings-form`) so 124/132
do not restyle.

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
  presentation data (decision 3); no write path.

### Role cards — all roles (FR-001/FR-002, US1 scenarios 1–2, decision 5)

`DesktopSongPage.tsx`: the timeline block (ruler, lanes, positioned clips,
contour strips) is replaced by a role-cards grid per selected section.

- **Single-sequence role** (exactly one item, `kind: 'seq'`): mockup-02
  card — channel chip (`chnum`, channel number from `roleChannels`,
  colour via `--bb-channel`), role name, sequence reference (name +
  "N patterns · M steps" from the model extension), read-only instrument
  label (`roleInstruments`, omitted when unbound), and an **Edit
  sequence** button (US2). The card is a bank-drop target (assigns per
  spec decision 4).
- **Legacy role** (direct patterns, multiple items, or a single `pat`
  item): needs-conversion card per 117 US2.4 — a visible "needs
  conversion" marking, the role's items listed as chips (name + steps,
  keeping `data-song-clip-role` / `data-song-clip-index`), and today's
  editing preserved on the card: click selection (Shift range /
  Ctrl-Cmd toggle), right-click / Shift+F10 context menu (Group into
  sequence, Insert before/after…, Move left/right, Remove), keyboard
  (arrows move within role, Up/Down transfer between roles, Delete),
  drag reorder within and between roles at chip-gap midpoints
  (decision 8). Bank drops assign per spec decision 4 — replacing the
  legacy items (definitions untouched, one undo restores). The explicit
  **Wrap in sequence** action is NOT added (spec decision 4 — gap note).
- Sections row, Form row, section rename/delete, + New section, form
  drag-reorder and right-click duplicate/remove: interactions unchanged,
  presentation restyled to the `secbtn` / `.form .f` vocabulary. Both
  rows stay (decision 2).
- The "Song text" preview block: not in mockup 02 — remove from the page
  (presentation only; the same text is visible in Code mode). Record in
  the QA checklist.

### Classic empty state (FR-005, US1 scenario 4, decision 1)

Restyle `bb-song-page__empty` to mockup 02's `classic-empty` example:
heading + info `notice` panel with the explanation text and the existing
**Create first section** button (117 US2.7 scaffold, behavior unchanged).
No convert action (spec 137 owns it).

### Metadata + Song Settings display panels (FR-004, US1 scenarios 5–6, decision 6)

New `song-overview` column at the top of the page containing two cards:

- **Song metadata** — heading + Name / Artist / Tags row + full-length
  wrapping Description, values from `ast.metadata` (the page already
  parses via `parseQuiet`). Display only; no Edit button yet (124 lands
  after and adds the button + in-place form + write-back onto this CSS).
- **Song Settings** — compact summary directly below metadata: Tempo
  (saved `bpm`), Steps per bar, Scale, Chip, and Region only for NES/SMS
  (`nes-region` / `sms-region` examples; Game Boy shows none), values
  from the parsed directives. Display only; 132 adds the editor. Tempo
  display only — editing routes to the transport popover per 132/125.

Both panels render when their data exists; empty metadata shows the
fields with empty values so the layout matches the captures.

### Bank drawer — Song focus (FR-001/FR-002, US1 scenario 3, decision 9)

`DesktopBankDrawer.tsx` Song focus rebased onto 126's shipped drawer
classes, presented per mockup 02: segmented source control
(**Sequences** · N | **Patterns → sequence**), the wrapper-only hint
("Dropping a pattern onto a role creates a sequence; roles never contain
bare patterns."), search placeholder per source, Authored group with
used ×N / Unused tags, and the Generated-from-sections group read-only
tagged `generated`. Drag sources stay `setArrangeDrag`
(`lib/arrangement-drag.ts`); focus per page stays `bankFocusForPage`.
Pattern-source items remain draggable — their drop now creates the
wrapper and assigns it (below), making the label truthful. Drawer-head
"+ New" / "Group into sequence" buttons: QA gap notes only (decision 9).
Class names added here are extended with 131 (decision 10).

### Assign-on-drop write path (FR-002, spec decision 4 — the one behavior carve-out)

- `packages/app-core/src/editor/section-form-writeback.ts`: new exported
  `assignBankDropToRole(source, ast, model, payload: { item: 'pat' | 'seq'; name: string })`
  — validates the dropped name is defined and the role writable; for
  `item === 'pat'` computes the collision-free `<pattern>_seq` name
  (smallest numeric suffix; taken set = authored pats + authored seqs +
  generated `<section>_<role>` names, extending `suggestFreeSeqName`'s
  set) and composes `insertSeqDefinition(source, name, patternName)`;
  then rewrites the role's item list to exactly the dropped reference
  (`rewriteSectionRoleItems` with a single item) — all composed into
  **one** `nextSource`; returns `SectionRoleEditResult & { newSeqName? }`.
  Replaced items' definitions are never deleted.
- `DesktopSongPage.tsx` drop handler: bank payloads (both `pat` and
  `seq`) route to the assign helper — the existing `insertSectionRoleItem`
  bank-drop path is replaced. One `onApplySource` call per drop (one
  undo). Local drags (reorder/transfer) keep their existing paths. The
  Sequence page's section-role drop path (127 FR-005,
  `insertSectionRoleItemAtGap`) is out of scope — coordinate a follow-up
  if assign semantics should apply there too.
- Notice text after a drop names the assigned sequence (and the created
  wrapper for pattern drops), like `groupIntoSequence` does today.

### Edit sequence wiring (FR-003, US2)

`createDesktopSongPage` gains an option
`onEditSequence?: (info: { section: string; role: string; sequence: string }) => void`;
`desktop-workspace.ts` wires it to the shipped `openSequenceWithContext`
(`desktop-workspace.ts:1219` — sets the Sequence-page context bar and
switches page). The button renders on single-sequence cards only, calling
with the selected section, role name and sequence name. The return path
is 126's context-bar **← Song** button; the Song page component stays
mounted (host `display:none`), so the selected section survives the
round-trip (US2 independent test).

## Testing strategy

### Unit (app-core)

- `packages/app-core/tests/section-form-writeback.test.ts`: assign helper —
  pattern drop creates `<pat>_seq` + assigns as one contiguous edit;
  sequence drop assigns; assign replaces prior items incl. rest
  placeholders (117 decision 14) while leaving definitions untouched;
  collision suffixes (authored pat/seq, generated section-role names);
  refuses undefined names, read-only roles; CRLF preserved.
- `packages/app-core/tests/song-page-model.test.ts`: `patternCount`
  (repeats, nested seqs, cycles) and `roleInstruments` (AST + source
  fallback, unbound roles omitted).
- `packages/app-core/tests/visual-song-page.test.ts`: assign drop
  end-to-end — one undoable edit, undo restores the original text.

### jsdom (apps/desktop)

- `apps/desktop/tests/desktop-song-page.test.ts`: rewrite lane
  assertions onto cards (selectors kept via `data-song-clip-*`); sections
  row + form row render per vocabulary; single-seq card shows chip, ref
  with counts, instrument label, Edit sequence; needs-conversion card
  lists item chips with selection/context-menu/keyboard/drag interactions
  intact; classic empty state renders with Create first section; existing
  one-edit-per-action and refusal tests keep passing (SC-002).
- `apps/desktop/tests/desktop-song-page-chrome.test.ts` (new): metadata
  panel renders `ast.metadata` values incl. full-length description;
  settings summary renders tempo/steps/scale/chip and region only for
  NES/SMS; Edit sequence button calls `onEditSequence` with
  section/role/sequence; drawer Song focus shows the segmented sources,
  wrapper-only hint, generated group; pattern drop on a role card creates
  the wrapper and assigns it (role items become exactly the wrapper) in
  one `onApplySource` call; sequence drop assigns the same way; undo
  restores the prior items.
- `apps/desktop/tests/channel-color-conformance.test.ts`: extend — role
  cards and Song-focus bank items assert channel colour via class +
  `--bb-channel` custom property from `getChannelColor`, not computed
  style (SC-002).

### Integration / e2e

- `apps/desktop/tests/e2e/editing-mode.spec.ts` (or
  `desktop-integration.spec.ts`): Edit sequence → Sequence page context
  bar ("Opened from Song", section › role › seq) → **← Song** returns
  with the same section selected (US2); pattern drop from the drawer on a
  role card → wrapper seq created and assigned (prior items replaced,
  definitions untouched), one undo reverts; full `npm test` incl.
  `mockups:check` green.

### Manual / QA

- `docs/qa/visual-composition-workspace.md`: SC-001 side-by-side vs
  `specs/global/mockups/png/02-song-page-*.png` at 1024/1280/1920, both
  themes; record gap notes — Wrap in sequence (117 US2.4) unimplemented,
  follow-up functional spec; Sequence-page section-role drops (127
  FR-005) still insert at gap, coordination follow-up; drawer-head
  "+ New" / "Group into sequence" without existing actions (decision 9);
  "Song text" preview block removed (not in mockup 02); `metadata-edit` /
  `settings-edit` capture states pending 124/132 (decision 6); convert
  action pending spec 137 (decision 1).

## Migration and compatibility

None for song files — no write path changes except the spec-amended
assign-on-drop; no store schema or format change. Existing jsdom tests
that select on removed lane classes (`bb-song-page__lane`, `__timeline`,
`__ruler`, `__clip` positioning) are updated in the same PR;
`data-song-clip-role` / `data-song-clip-index` are preserved on the new
item chips to minimize churn (decision 7). 124/132 rebase onto the panel
CSS and display markup landed here; 131 rebase onto the drawer class
names (coordinate per decision 10).

## Open implementation questions

1. The exact AST field carrying a channel's `inst` binding (the
   `roleInstruments` projection) — confirm against the parser AST during
   implementation; the `channel N => inst X role Y` source-regex fallback
   (same pattern as `roleChannels`) is certain.
2. Whether assign-on-drop should also apply to the Sequence page's
   section-role drop path (127 FR-005) — out of scope here; raise as a
   follow-up if QA asks.
