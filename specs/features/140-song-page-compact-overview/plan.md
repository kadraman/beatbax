# Implementation Plan: Song page compact overview

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-29 | **Branch**: `feat/140-song-page-compact-overview`

## Summary

Replace the always-expanded Metadata and Settings panels at the top of the
Song page with a compact summary bar (song name · tempo · chip · scale) and
a chevron toggle that expands/collapses the full panels. Sections, Form, and
Channels move directly below the summary bar when collapsed. Presentation
only — no `.bax` syntax, AST, or write-back changes.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer), `specs/global/mockups`
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest via `npm test`, Playwright e2e
- **Client profile**: desktop-full only (web-lite deferred to spec 123)
- **Performance / constraints**: Must not wrap at 1024px minimum width;
  collapse state persisted in localStorage

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — presentation only
- [x] AST / ISM / scheduler / expansion impact: N/A — no data model changes
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
- [x] Determinism and compatibility preserved — no parser/exporter changes
- [x] Tests planned for new behavior — unit + e2e covered in tasks.md

**Exceptions**: None.

## Project structure

Files to add or change:

```
apps/desktop/src/renderer/src/features/song-page/
  DesktopSongPage.tsx          (modify — add summary bar, chevron, collapse logic)
apps/desktop/src/renderer/src/styles.css
                                  (modify — add .bb-song-page__summary-bar styles)
apps/desktop/tests/
  desktop-song-page.test.ts    (modify — add summary bar + toggle tests)
apps/desktop/tests/e2e/
  desktop-integration.spec.ts  (modify — add e2e for expand/collapse)
specs/global/mockups/src/pages/
  02-song-page.mjs             (already updated — summary bar + expanded variant)
specs/global/mockups/
  02-song-page.html            (regenerated)
  png/02-song-page-*.png       (regenerated)
```

## Implementation

### AST changes

None.

### Parser / grammar changes

None.

### CLI changes

None.

### Desktop / web UI changes

**`DesktopSongPage.tsx`**:

1. Add `overviewExpanded` state (boolean, default `false`), initialized from
   `localStorage.getItem('beatbax:song-page:overview-expanded') === 'true'`.
2. Add a `summary-bar` div before the existing `overviewPanels` block:
   - Song name (from `metaName`, fallback "Untitled", truncated with ellipsis)
   - Tempo (from `settingBpm`, e.g. "150 BPM")
   - Chip (from `settingChip`)
   - Scale (from `settingScale`, e.g. "C major" or "none" — amended per
     maintainer UX review: standard value styling, not muted)
   - Chevron button (right-aligned) that toggles `overviewExpanded`
3. Wrap the existing `overviewPanels` in a conditionally-rendered container:
   only render when `overviewExpanded` is true.
4. When collapsing while an edit form is open, call the existing cancel
   handlers (`cancelMetadataEdit`, `cancelSettingsEdit`) to discard drafts.
5. Persist toggle to localStorage on change.

**`styles.css`**:

Add styles for `.bb-song-page__summary-bar`, `.bb-song-page__summary-item`,
`.bb-song-page__summary-chevron`, and the expanded/collapsed visibility toggle.
Follow existing design token patterns (`--bb-color-*` variables).

### Export changes

None.

### Documentation updates

- Mockup 02 already updated (this plan).
- `docs/grammar/metadata-directives.md` — update the "Editing these directives"
  section to mention the collapsible overview.

## Testing strategy

### Unit tests

- `desktop-song-page.test.ts`:
  - Summary bar renders name, tempo, chip, scale
  - Summary bar shows "Untitled" for missing name
  - Summary bar shows "none" for undeclared scale (amended per maintainer
    UX review — was muted "no scale")
  - Chevron toggles expanded state
  - localStorage persistence (set → reload → restored)
  - Collapsing while editing discards draft
  - Long song name truncates (no wrap)

### Integration tests

- `desktop-integration.spec.ts` (e2e):
  - Expand/collapse via mouse click
  - Expand/collapse via keyboard (Enter/Space on chevron)
  - State persists across page reload
  - Edit buttons work within expanded panels

### Manual / QA

- Verify at 1024×700, 1280×900, 1920×1080
- Verify light and dark themes
- Verify classic empty state shows summary bar
- Verify NES/SMS region variants

## Migration and compatibility

No migration needed. The change is purely presentational. Existing localStorage
keys are unaffected. The new key `beatbax:song-page:overview-expanded` defaults
to collapsed (absent = collapsed).

## Open implementation questions

1. Chevron icon: use existing design-system `Icon` component (chevron-down)
   or inline SVG? (Proposed: design-system Icon for consistency.)
2. Should the summary bar be sticky on scroll? (Proposed: no — keep simple,
   can be a follow-up.)
