# Implementation Plan: Song page playback visualisation

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-29 | **Issue**: #321

## Summary

When the song is playing, the Song page shows live position: the playing
section's button gets a **pulsing** accent outline (static under reduced
motion), the current form chip gets a solid accent fill, and each channel
row highlights the sounding pattern chip. The displayed section **follows
playback** (manual click overrides until the next section boundary), so
Channels always shows the sounding section. Display-only, derived from the
existing `playback:position` event plumbing — no new audio-engine APIs, no
`.bax` write path, no language change.

## Technical context

- **Packages / surfaces**: `packages/app-core` (new derivation helper +
  tests), `apps/desktop` (renderer wiring + Song page rendering + styles),
  `specs/global/mockups` (mockup 02 `playing` variant — amended in this
  planning pass)
- **Language**: TypeScript (strict), ESM; React for the Song page
- **Testing**: Jest via `npm test` (app-core + desktop), Playwright e2e
- **Client profile**: desktop-full only (web-lite deferred to spec 123)

## Verified plumbing (investigated 2026-12-29)

- `playback:position` carries `{ current, total, step }` and fires every
  **33 ms** via `setInterval` (`packages/app-core/src/playback/playback-manager.ts:1112,1167`).
  `step` is the **absolute song step** (slice playback also reports absolute
  coordinates — `desktop-workspace.ts:545` comment).
- `playback:stopped` / `playback:paused` / `playback:resumed` events exist;
  the workspace already clears grid positions on stop
  (`desktop-workspace.ts:1690`).
- `buildChannelTimelines(source, song, ast)` → per-channel `TimedSegment[]`
  (`{ patName, seqName, channelItemIndex, repeatIndex, startStep, endStep }`,
  absolute song steps) — `packages/app-core/src/editor/arrangement-slice.ts:506`.
- `listArrangementSections(source, song, ast)` → `ArrangementSectionBlock[]`
  (`{ label` (authored section name)`, startStep, endStep, … }`) in timeline
  order — `arrangement-slice.ts:1683`.
- Song page handle: `DesktopSongPageHandle { update(source, ast), dispose() }`
  — needs a new `setPlayback(state | null)` method
  (`apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`).
- Song page host visibility: `songPageHost.style.display = page === 'song'
  ? '' : 'none'` (`desktop-workspace.ts:1221`); wiring at `:482`,
  `songPage?.update(...)` at `:1547`/`:1604`; the `playback:position`
  handler lives at `:1683`.
- Reduced motion: `data-reduce-motion` attribute + `--bb-duration-*` tokens
  collapse to 1 ms (`packages/ui-tokens/src/tokens.css:340`). Static
  indicators are safe by construction; any transition must use
  `var(--bb-duration-fast)`.
- Selection vocabulary to stay distinct from: `.bb-song-page__section--active`
  (selected section) and `.is-current` (form chip of the selected section)
  use the selection accent; playing indicators use the accent colour
  differently (outline vs solid fill) per the mockup amendment.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — display-only
- [x] AST / ISM / scheduler / expansion impact: none — reads existing
  projections, writes no source
- [x] Plugins remain isolated; core does not gain plugin dependencies — the
  new helper lives in app-core editor projections, engine untouched
- [x] Determinism and compatibility preserved — derivation is a pure
  function of (source, song, ast, step)
- [x] Tests planned for new behavior — app-core unit tests + desktop jsdom
  tests + e2e

**Exceptions**: None.

## Project structure

Files to add or change:

```
packages/app-core/src/editor/
  song-page-playback.ts                  (new — deriveSongPagePlayback + types)
packages/app-core/tests/ (or colocated)
  song-page-playback.test.ts             (new — derivation unit tests)
apps/desktop/src/renderer/src/
  features/song-page/DesktopSongPage.tsx (modify — setPlayback handle method,
                                           playing classes on section/form/
                                           pattern chips)
  lib/desktop-workspace.ts               (modify — derive + push on
                                           playback:position / stopped,
                                           gated on Song page visibility)
  styles.css                             (modify — --playing modifier styles)
apps/desktop/tests/
  desktop-song-page.test.ts              (modify — indicator rendering tests)
  e2e/song-page-playback.spec.ts         (new — e2e: play, indicators update,
                                           stop clears)
specs/global/mockups/src/pages/
  02-song-page.mjs                       (amended — playing variant, this plan)
songs/features/
  multi_form_demo.bax                    (new — multi-form example song,
                                           created and verified in this
                                           planning pass: `beatbax verify`
                                           OK, WAV export OK)
```

## Implementation

### AST / parser / grammar / CLI / export changes

None. FR-002: display-only.

### New app-core projection: `song-page-playback.ts`

```ts
export interface SongPagePlayback {
  /** Authored name of the section sounding at songStep (null when between
   *  sections / no structured arrangement). */
  sectionName: string | null;
  /** Index into the first form's sectionNames (the form row the Song page
   *  renders), or null when not derivable. */
  formEntryIndex: number | null;
  /** channelId → name of the pattern/sequence chip sounding at songStep
   *  (matches the chip labels 133 renders on each row). */
  channelPatterns: Record<number, string>;
}

export function deriveSongPagePlayback(
  source: string,
  song: unknown,
  ast: unknown,
  songStep: number,
): SongPagePlayback | null
```

Derivation (pure, deterministic):

1. **Section**: `listArrangementSections(source, song, ast)`; find the block
   whose `[startStep, endStep)` contains `songStep` → `sectionName = block.label`.
2. **Form entry**: walk the arrangement blocks in timeline order against the
   first form's `sectionNames` (from `readSongPageModel` /
   `ast.forms`), advancing the form pointer as block labels match entry
   names in order; the block containing `songStep` yields its form entry
   index. **Repeat edge case to pin with tests**: consecutive identical
   entries (e.g. `verse, verse`) may merge into one arrangement block —
   resolve by step offset within the merged window, or fall back to
   `channelItemIndex` on the reference channel segment; the implementation
   task must verify against real generated seq structure and pin the
   behavior in unit tests (T020).
3. **Channel patterns**: `buildChannelTimelines(source, song, ast)`; per
   channel, the segment containing `songStep`. The chip name is matched
   against the role items the Song page renders for the playing section:
   the segment's `seqName` when it is an authored item name (seq-backed
   role), else its `patName` (direct-pat role whose channel token is a
   generated wrapper seq), else `seqName ?? patName`. Unbound channels (no
   segment at songStep) get no entry. (Amended 2026-12-30 after T020
   verification showed plain `patName ?? seqName` mismatches seq-backed
   roles — see open question 1 resolution.)

Returns `null` when the song has no structured arrangement (classic songs —
the empty state shows no indicators) or `songStep` is outside all windows.

### Desktop wiring (`desktop-workspace.ts`)

1. Cache `buildChannelTimelines` / `listArrangementSections` results keyed on
   source identity (same pattern as `followSongPlayhead`'s
   `songTimelineSong !== ctx.song` cache at `:548`); invalidate on
   `songPage?.update` / source change.
2. In the `playback:position` handler (`:1683`): when
   `currentVisualPage === 'song'` and not `isolatedPatternPreview`, call
   `deriveSongPagePlayback(...)` with `step`; serialize the result to a key
   (`sectionName|formEntryIndex|channelPatterns`); **push to
   `songPage?.setPlayback(state)` only when the key changed** since the last
   push. Indicators only change at section/pattern boundaries, so
   boundary-only pushes are exact — this satisfies FR-006 without per-tick
   React re-renders (the 33 ms tick costs one binary search + string
   compare). rAF coalescing is the fallback if review wants it.
3. On `playback:stopped` (`:1690`): `songPage?.setPlayback(null)`
   unconditionally (cheap; also covers stop-while-on-another-page).
   On `playback:paused`: keep the last state (position is frozen; indicators
   stay). On `playback:resumed`: next position tick refreshes.
4. Parse-error during playback (135 edge case): the workspace keeps the last
   good model; derivation continues from the cached timelines of the last
   good parse; indicators clear on stop as usual.

### Song page component (`DesktopSongPage.tsx`)

1. Extend `DesktopSongPageHandle` with `setPlayback(state: SongPagePlayback |
   null): void` → React state `playback`.
2. Render modifiers (class names follow the existing BEM vocabulary):
   - Section button: `bb-song-page__section--playing` when
     `playback.sectionName === name`.
   - Form chip: `bb-song-page__form-clip--playing` when
     `index === playback.formEntryIndex`.
   - Pattern chip in channel row: `bb-song-page__pattern-chip--playing` when
     the chip's name === `playback.channelPatterns[channelId]`.
3. Unbound/greyed rows never receive indicators (no channelPatterns entry).
4. **Follow playback** (maintainer decision 2026-12-29): while playing, the
   displayed section (`selectedSection`) follows `playback.sectionName`, so
   the Channels rows show the sounding section and all its pattern chips can
   highlight — sections, form chips, and channel patterns are all indicated
   during playback. Mechanics:
   - Component-side effect on the `playback` state: when
     `playback.sectionName` changes (a section boundary) and no manual
     override is active, `setSelectedSection(playback.sectionName)` (when
     that section exists in the model).
   - A manual section click sets a follow-override ref; the override clears
     when playback crosses into a **different** section (the next boundary),
     then follow resumes.
   - On stop (`setPlayback(null)`) follow ends; the selection stays where it
     is. Paused keeps indicators and follow state (position frozen).
   - Follow only occurs while the Song page is visible (the workspace pushes
     playback state only when `currentVisualPage === 'song'`).
   - Slice playback (section focus): position steps are absolute, so the
     derived section is the focused window's section; follow applies the
     same way.

### Styles (`styles.css`)

Per the amended mockup 02 `playing` variant (maintainer-approved style
2026-12-29, with pulsing):

- `.bb-song-page__section--playing`: `outline: 2px solid var(--bb-color-accent)`
  + `outline-offset: 1px` + accent-tinted background — distinct from the
  `--active` selection style — **plus a pulsing outline-color keyframe
  animation** (`bb-playing-pulse`, 1.2s ease-in-out infinite, outline-color
  oscillating between full accent and ~30% accent) while the section is
  playing (maintainer request for better visualisation).
- **Reduced motion (FR-004)**: the pulse is disabled under
  `[data-reduce-motion="true"]` and `@media (prefers-reduced-motion: reduce)`
  (`animation: none` — the static accent outline remains). The form-chip and
  pattern-chip indicators are static in all modes. Any other transition uses
  `var(--bb-duration-fast)`.
- `.bb-song-page__form-clip--playing`: solid accent background +
  ink-on-accent text (static).
- `.bb-song-page__pattern-chip--playing`: intensified channel-colour fill
  (`color-mix` 45% vs the base 18%) + 1px channel-colour ring (static).
- Tokens only (FR-005): `--bb-color-accent`, `--bb-color-*` text/surface
  tokens, `var(--bb-channel)` for pattern chips; light + dark verified.

### Mockup (amended in this planning pass)

`specs/global/mockups/src/pages/02-song-page.mjs` declares a `playing`
variant (`?playing=1`, 1920px) showing: BUILD section with the pulsing accent
outline (while THEME keeps the selection outline), form chip index 1 with
solid accent fill, and channel 1's `phrase_b` chip with intensified channel
colour. The pulse keyframes + reduced-motion guard are in the mockup CSS
(browser view pulses; PNG captures one frame). HTML + PNGs regenerated;
`mockups:check` green. Caption note 4 documents the proposal including
follow-playback.

### Documentation updates

- `docs/` — no user-facing doc changes required for v1 (display-only
  indicators); optional line in the Song page docs if a page exists.
- Spec 139 spec.md: open questions annotated with this plan's proposals.

## Testing strategy

### Unit tests (app-core)

`song-page-playback.test.ts`:
- Section derivation: step inside/outside section windows; classic song →
  null; step beyond the arrangement end → null section.
- Form entry: simple form; repeated section (`verse, chorus, verse`) — the
  second `verse` occurrence maps to the correct entry index; **consecutive
  repeats** (`verse, verse`) — pinned behavior per T020 verification.
- Channel patterns: multi-pattern role sequence advances chips at pattern
  boundaries; unbound channel → no entry; seq vs pat chip naming matches
  what 133 renders.

### Unit tests (desktop jsdom)

`desktop-song-page.test.ts`:
- `setPlayback(state)` renders `--playing` classes on the right section
  button, form chip, and pattern chip; `setPlayback(null)` clears all.
- **Follow playback**: `setPlayback` with a new sectionName moves
  `selectedSection` (Channels rows re-render for the sounding section);
  a manual section click overrides follow until the next boundary
  (playback sectionName change), then follow resumes; stop ends follow
  and keeps the selection.
- Unbound rows never show indicators.
- Existing 50 song-page tests pass unchanged.

### E2E (Playwright, new `song-page-playback.spec.ts`)

- Load `songs/features/multi_form_demo.bax` (multi-form example song),
  Visual mode, Song page; press Play; assert the playing section button
  gains the playing class and it moves at a section boundary; the
  displayed section follows (Channels rows re-render); form chip follows;
  a channel row's sounding chip highlight advances at a pattern boundary;
  Stop clears all indicators.
- Follow override: click a different section mid-playback → displayed
  section stays on the manual choice until the next section boundary,
  then follow resumes.
- Pulse: normally the playing section has the pulse animation
  (`getComputedStyle(...).animationName !== 'none'`); under
  `page.emulateMedia({ reducedMotion: 'reduce' })` the animation is
  `none` and the static accent outline remains (FR-004).

### Manual / QA

- Both themes; 1024×700 / 1280×900 / 1920×1080.
- Slice playback (section focus) — indicators follow the focused window.
- Manual section selection during playback (override until next boundary).
- Classic song — no indicators, empty state unchanged.
- Multi-form song: only the bound form's row shows position (138 renders
  all rows; 139 open question 3).

## Migration and compatibility

No migration. No new localStorage keys, no settings. Existing behavior
unchanged when not playing.

## Open implementation questions

1. **Form-entry mapping under consecutive repeats** — **resolved 2026-12-30
   (T002/T020): arrangement-block walk, not `channelItemIndex`.** Verified
   against the real engine (parse + resolveSong + buildChannelTimelines):
   - On the AST path, `channelItemIndex` is the positional token index =
     the form entry index (consecutive repeats keep distinct indexes, so
     their blocks stay separate).
   - On the events fallback path (generated-name collisions, e.g. the demo
     song's `intro_mel` pattern vs generated seq), `channelItemIndex` is
     stamped with the FIRST occurrence index — the demo's second `verse`
     block carries index 1 instead of 3 — so it cannot drive the form mapping.
   - The implemented walk matches block labels against the first form's
     `sectionNames` in timeline order (in-order pointer + forward scan) and
     maps every verified fixture correctly: the demo song (entries
     0,1,2,3,4 incl. second verse → 3), `verse, chorus, verse`,
     `verse, verse, chorus` (distinct entries 0,1,2), and multi-pattern
     sections. Pinned in `packages/app-core/tests/song-page-playback.test.ts`
     and `apps/desktop/tests/song-page-playback-derivation.test.ts`.
   - Known limitation: consecutive identical form entries whose blocks merge
     into one window (only possible on the events fallback path with
     generated-name collisions) map the whole merged window to the first
     entry. Section name and channel chips stay correct.
   - Chip naming (T040) is matched against the role items spec 133 renders:
     seqName when it is an authored item name (seq-backed role), else
     patName (direct-pat role with a generated wrapper seq), else
     seqName ?? patName. Verified for both kinds against real songs.
2. ~~Auto-follow on the Song page~~ — **resolved 2026-12-29 (maintainer):
   follow playback.** Displayed section follows the playing section;
   manual click overrides until the next section boundary. See
   "Song page component" item 4.
3. ~~Paused state styling~~ — **resolved 2026-12-29 (maintainer): indicators
   stay as-is when paused** (position frozen).
