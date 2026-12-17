# Implementation Plan: Step editor mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-12 | **Branch**: `feat/121-step-editor-mockup-conformance`

## Summary

Replace the step editor's ad-hoc inline styles with one CSS cell vocabulary
copied from the mockups' `vocab.css`, then rebuild the editor rows around it:
ruler, row labels, FX lane, header title line, and the Together markers. All
rendering changes live in `DesktopTrackerPanel.tsx`, `DesktopSliceMatrix.tsx`
and `styles.css`; no write path, store or app-core model changes except where a
label needs data the model already exposes.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer only). App-core is touched
  only if a marker/label needs a field the window model does not already carry
  (it does: `SliceStepCell.isGhostRepeat`, `passIndex`, `localStep`;
  `PatternEditorModel.instMarkers`, `patternName`, `steps`).
- **Language**: TypeScript (strict), ESM; React function components as today.
- **Testing**: Jest via `npm test` (jsdom); e2e `apps/desktop/tests/e2e/editing-mode.spec.ts`.
- **Client profile**: desktop-full. Web-lite and Code Mode are untouched.
- **Performance / constraints**: the step canvas re-renders every playhead
  tick; the class vocabulary must not add per-cell layout work (no measuring,
  no new observers). Channel colours come from `@beatbax/ui-tokens/channel-meta`
  (FR-014) — no new palette. Light theme variants required.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — rendering only;
      every displayed value already parses from `.bax` today.
- [x] AST / ISM / scheduler / expansion impact identified — N/A; no engine or
      parser change.
- [x] Plugins remain isolated; core does not gain plugin dependencies — the
      chip colour source is the existing `ui-tokens` package.
- [x] Determinism and compatibility preserved — no write path or file format
      change; undo/gating flows untouched (spec FR-007).
- [x] Tests planned for new behavior — jsdom class/structure assertions per
      FR, channel-colour conformance extension, full suite green per phase.

## Project structure

- `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx` —
  cell render moves from inline styles to `bb-stepcell` classes; ruler, row
  label, FX lane, header restyle.
- `apps/desktop/src/renderer/src/components/panels/DesktopSliceMatrix.tsx` —
  adopts the same cell classes; restart markers (continues marker removed in QA 2026-12-16).
- `apps/desktop/src/renderer/src/styles.css` — new `bb-stepcell` / `bb-stepruler`
  / `bb-steprow` / `bb-fxlane` sections (dark + light), replacing the inline
  styles; `vocab.css` values are the reference, not copied pixels-for-pixel.
- Tests: `apps/desktop/tests/desktop-tracker-panel.test.ts`,
  `desktop-tracker-scope.test.ts`, `channel-color-conformance.test.ts`.
- Docs: `docs/features/visual-composition-workspace.md`,
  `docs/qa/visual-composition-workspace.md`, `specs/global/ui-vocabulary.md`
  (only if wording needs it).

## Implementation

### Step cell vocabulary (US1)

Classes, one per state, mirroring `vocab.css`:

```
.bb-stepcell            base: rounded square, beat-emphasis variant via :nth-child(4n+1)
.bb-stepcell--note      channel colour fill (--bb-channel) + glow
.bb-stepcell--sustain   40 % channel colour + ::before tie bar
.bb-stepcell--rest      centred · glyph
.bb-stepcell--selected  white outline (mockup --sel)
.bb-stepcell--playing   brightness lift + channel-colour glow, eased by a 120ms transition (no fixed ring, so multi-channel playback stays readable)
.bb-stepcell--silence   hatch (118 T050)
.bb-stepcell__token     the note token (only content)
.bb-stepcell__fx        accent chip, top-right (title = full body, click = Effects dialog)
.bb-stepcell__inst      INS chip (kept; mockup has no INS chip — see risks)
```

The channel colour arrives as a CSS custom property
(`--bb-channel`) set once per row from `getChannelColor(chip, channelId)`
(the FR-014 source the grid and mixer already use), so cells need no inline
colour.

### Ruler, labels, FX lane (US2)

- `bb-stepruler`: one row above the first step row, `display: grid` with the
  same `repeat(N, cell)` columns as the rows; shows 1-based numbers, hides on
  the scroll layout only when the rows scroll horizontally (it scrolls with
  them).
- `bb-steprow`: `grid-template-columns: 92px 1fr` per mockup `.srow`; label
  column = channel chip + pattern name + state caption.
- `bb-fxlane`: one row under the editable pattern, dashed cells with
  `bb-fxchip` bodies from `TrackerStep.effects`; read-only, click-through to
  the Effects dialog on the owning step.

### Header (US2)

Keep every current control; restyle and re-order into the mockup title line:
channel chip + pattern name + muted summary (`N steps · placement · linked
×N` from the existing `patternContext` chips), segmented scope control,
then the existing actions. The pattern `<select>` stays (120 open question 1
is not resolved by this spec).

### Together (US3)

`DesktopSliceMatrix` renders its cells with the same classes, adding
`--readonly` (desaturate), `--repeat` (hatch for ghost passes) and a
`bb-stepcell__restart` marker where `passIndex` changes. Cells fill their
grid track at every zoom (`--bb-cell-w/--bb-cell-h` scoped on the matrix
root, fixing SM/LG overlap and LG line overflow). The `End` tail stays for
channels that stop; the `continues N more` cut marker was removed in QA
2026-12-16. Selection/editability logic is untouched.

### Risks

- **INS chip** is not in the mockups; keep it (it is the only affordance for
  the instrument dialog) — flagged in review.
- **jsdom**: colours are asserted via class + custom property, not computed
  style; the conformance test greps the class list.
- **Regression risk** concentrates in the Together matrix, which currently
  drives `desktop-tracker-scope` tests; those selectors
  (`data-step-page`, `aria-label`s) must be preserved.
