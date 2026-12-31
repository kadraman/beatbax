# Implementation Plan: Instrument page mockup conformance (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-31 | **Branch**: `feat/128-instrument-page-mockup-conformance`

## Summary

Turn the Visual Instrument page from a re-hosted modal into the mockup-11
workspace by extending the **page-presentation render path** of the existing
`DesktopInstrumentEditor.tsx`: a left instrument list (channel colour, type
tag, used ×N), an identity header above schema-driven settings, Sound/Sweep
controls in the Pattern-page parameter-bar vocabulary, hardware previews,
native Game Boy subpatterns, editable macro/wave values, a docked audition
strip, and a commit footer that keeps Live edit + Apply/Revert visible while
settings scroll. The modal presentation (Code mode) is untouched (FR-006).
All draft/Live/Apply/write-back logic is reused in place — a new render
target, not a fork (spec assumption).

Codebase facts established during planning (2026-12-31; supersedes the
2026-12-26 plan with verified line numbers and newly found gaps):

- **Editor**: `apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx`
  — 4,616 lines, single self-contained file; sub-components are **not
  exported**. `InstrumentEditorPresentation = 'modal' | 'page'` (`:419`);
  `place(parent)` re-hosts the host div (`:430`, `:4597-4599`); page mode
  today only swaps chrome classes/roles (`:1871-1891`).
- **Page hosting**: the Visual Instrument "page" is a bare host div
  `#bb-instrument-page-host`
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:216-219`); one
  editor instance is created at `:866-918`;
  `visualInstrumentPresentation` returns `'page'` only for visual+instrument
  (`packages/app-core/src/utils/visual-page.ts:50-55`);
  `applyVisualPage` (`:1252-1255`) + `presentInstrument` (`:1139-1142`)
  re-host; leaving the page routes through the dirty guard
  (`:1266-1278`). There is no page-specific layout today.
- **Draft model (reuse as-is)**: `commitToSource` (`:894-928`, writes via
  `syncSubpatBlock` + `replaceInstLine`), `writeDraft` (`:930-950`, Live
  path commits immediately), `revertDraft`/`applyDraft`/`setLiveEdit`
  (`:952-970`), dirty check
  `packages/app-core/src/editor/instrument-editor-draft.ts:24-29`; session
  atoms `packages/app-core/src/stores/instrument-session.store.ts:26-31`;
  knob-bar writes arrive via the `instrument-editor:patch` bus handler
  (`:1051-1054`).
- **Current render structure**: chrome toolbar `:1911-2013` (Live toggle
  `:1973-1988`, Apply `:1990-2003`, Revert `:2004-2013`); identity row with
  `<select>` picker `:2015-2081`; section-tab nav `:2274-2283`; sections —
  Properties `:2468`, Hardware `:2487`, Waveform `:2536`, Macros
  `:2551-2580`, Subpattern `:2591-2621`; docked preview strip `:2648-2735`.
- **Schemas**: `ChipInstrumentEditor` / widget union /
  field/macro/waveform defs (`packages/engine/src/chips/types.ts:284-392`);
  Game Boy `packages/engine/src/chips/gameboy/instrument-editor.ts` (duty
  enum, wave volume, noise width, env, sweep, uge_note, gm, note, subpat;
  vol_env/duty_env/arp_env/pitch_env macros; 32-level wave with
  hexImport+draw+presets); NES `packages/engine/src/chips/nes/instrument-editor.ts`
  (DMC sample/rate/loop/level `:53-63`, discrete-storage env/sweep); other
  chips fall back to `fallbackInstrumentEditor`
  (`packages/app-core/src/editor/instrument-editor-schema.ts:46-90`).
- **Subpattern (FR-008)**: `SubpatternSection` `:3897-4007`, `SubpatternRows`
  `:3485-3895` (Empty/Offset/Vol/Timbre/Fx/Jump/Halt, add/remove, validation);
  write-back `syncSubpatBlock` /
  `replaceInstLine`
  (`packages/app-core/src/editor/instrument-editor-writeback.ts:303-336`);
  macro locking when attached `:2554-2563`; writable gated on
  `chip === 'gameboy'` `:2601`.
- **Audition (FR-005)**: preview strip `:2648-2735`; `MiniKeyboard`
  `:4493-4570`, `OctaveStepper` `:4455-4491`, `UgeNoteStrip` `:4422-4453`
  (audition-only), `MidiPreviewStrip` `:4276-4420` (visible in all modes);
  computer keys `PIANO_SLOTS` `:460-470`, capture handler `:1504-1551`,
  typing-target gating
  `apps/desktop/src/renderer/src/lib/instrument-editor-keys.ts:9-34`;
  draft audition merges `instrumentDraftPreviewPatch` `:1458`.
- **Macros/wave (FR-003)**: `MacroSection` `:4009-4110`, `MacroRow`
  `:4111-4258` (drag-paint, visible zero baseline for signed, loop points);
  `WaveformCanvas` `:3276-3420` (click/drag paint, shift interpolation, shape
  presets, **hex-only exact entry** — no per-sample number inputs today).
- **Usage counts (FR-007) — gap**: only a boolean `instIsReferenced`
  exists (`packages/app-core/src/editor/instrument-editor-writeback.ts:472`).
  Inputs exist: channel inst refs via `channelInstruments`
  (`packages/app-core/src/editor/song-page-model.ts:244`) and pattern INS
  markers via `instrumentMarkerCoveringStep`
  (`packages/app-core/src/editor/pattern-editor-model.ts:909`). Usage-count
  machinery exists only for patterns/sequences
  (`packages/app-core/src/editor/bank-model.ts`).
- **Parameter-bar vocabulary (FR-004)**: `DesktopKnobBar.tsx:99` +
  `packages/app-core/src/editor/knob-model.ts` — but SOUND/SWEEP knob pages
  were **deliberately removed** from the knob bar (`knob-model.ts:66-70`,
  "instrument sound is owned by the Instrument Editor"). FR-004 therefore
  means the **parameter-bar visual language** (mockup 06
  `specs/global/mockups/06-knob-bar.html:41-58`; `BB.parameter`
  `specs/global/mockups/vocab.js:121-130`; classes
  `specs/global/mockups/vocab.css:723-740`): labelled sliders with exact
  values, number fields for small ints, named choices for enums, plus the
  "Writes to instrument `<name>` · Used ×N" target caption. Mockup 11
  already reuses this vocabulary for its Sound/Sweep section.
- **Mockup 11 structure** (`specs/global/mockups/11-instrument-page.html`):
  two-column `.instrument-workspace`; left `.instrument-picker` (header with
  + New popover, `a.instrument-item` rows: name, type tag, channel colour via
  `border-inline-start: 4px solid var(--ch)`, Used ×N/Unused); right editor
  column: `.instrument-head`, scrollable `#instrument-form` >
  `.instrument-identity`, `details.subpattern-section`, `.instrument-content`
  two-column grid (primary: `.parameter-bar` Sound/Sweep + hardware previews
  + `.wave-editor` 32 columns with exact-value fields; secondary: macro rows
  with SVG previews + zero baseline, or NES DMC sample section), docked
  `.instrument-audition`, `footer.instrument-commit` (instant-apply
  checkbox, draft-state status, Revert/Apply).
- **Tests today**: app-core `instrument-editor.test.ts` (487 lines,
  write-back + schema helpers), `instrument-editor-draft.test.ts`,
  `instrument-editor-sections.test.ts`, `subpat-format.test.ts`,
  `envelope-preview.test.ts`, `visual-page.test.ts`; desktop
  `instrument-session.test.ts` (the **only** test mounting the editor),
  `instrument-editor-keys.test.ts`, `desktop-knob-bar.test.ts`. **No e2e
  drives the Instrument page in page presentation** — SC-002's page-mode e2e
  is new.

## Open decisions to resolve before implementation (T900)

1. **Spec OQ1 — waveform editor inline vs tab.** Proposed: inline in the
   Waveform section, restyled to the mockup-11 `.wave-editor` vocabulary —
   matches both the mockup and today's section layout.
2. **Spec OQ2 — "Save to bank" (mockup header).** Proposed: out of scope
   here; owned by 131 (bank drawer instruments). The mockup header action is
   not built in 128.
3. **Architecture — extend in place vs new page component.** Proposed:
   extend the page-mode branch of `DesktopInstrumentEditor.tsx` (additive
   page chrome around the existing sections; modal path untouched per
   FR-006). A new page component composing sub-components is rejected: the
   sub-components are not exported, and extracting them would fork the
   4,616-line file mid-flight (cf. god-file issue #326 — split deliberately,
   not as a side effect of this spec).
4. **FR-007 usage projection.** Proposed: one new app-core projection
   `instrumentUsageCounts(ast, source)` (channel inst refs + INS markers),
   built once and shared with 131's bank-model extension — coordinate with
   131 T000 so the projection is not written twice.
5. **FR-003 per-sample wave exact entry.** Mockup 11 shows 32 exact-value
   fields; today entry is hex-only. Proposed: add per-sample number inputs
   (integer 0–15) bound to the same 32-sample draft the canvas paints —
   drawing and exact entries edit one draft, per the spec.
6. **Section nav vs scrolling form.** Today's editor has a section-tab nav
   (`:2274-2283`); mockup 11 shows one scrolling form with collapsible
   `details` sections. Proposed: page mode adopts the scrolling-form +
   collapsible-section structure; modal keeps tabs. Confirm at T900.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer), `packages/app-core`
  (usage projection), `packages/engine` (schemas — read-only consumption)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest via `npm test`; Playwright e2e under
  `apps/desktop/tests/e2e/`
- **Client profile**: desktop-full; web-lite out of scope
- **Performance / constraints**: settings pane scrolls independently of the
  commit footer at 1024×700 (SC-001); token-only styles per 122 (light +
  dark)

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — all edits
      through existing write-back (`replaceInstLine`, `syncSubpatBlock`,
      macro/wave serialization); schema unchanged (spec non-goal)
- [x] AST / ISM / scheduler / expansion impact identified — none; source
      write-back paths unchanged, one undo per apply (existing
      `applySource` wiring `desktop-workspace.ts:871-886`)
- [x] Plugins remain isolated; core does not gain plugin dependencies —
      schemas consumed read-only from `packages/engine/src/chips/*`
- [x] Determinism and compatibility preserved — same draft model, same
      write-back, same audition paths; presentation only plus the additive
      usage projection and per-sample inputs
- [x] Tests planned — app-core projection tests, jsdom page-mode tests,
      new page-mode e2e (SC-002); existing instrument-editor suites kept
      green

**Exceptions**: none.

## Project structure

```
packages/app-core/src/editor/instrument-editor-writeback.ts   instrumentUsageCounts projection (shared with 131)
packages/app-core/tests/instrument-editor.test.ts             projection tests
apps/desktop/src/renderer/src/features/instrument-editor/DesktopInstrumentEditor.tsx
                                                               page-mode workspace: list, header, parameter-bar sections, commit footer, per-sample wave inputs
apps/desktop/src/renderer/src/styles.css                      bb-inst-page__* vocabulary, token-only (122)
apps/desktop/tests/instrument-page.test.ts                    (new) jsdom page-mode
apps/desktop/tests/e2e/instrument-page.spec.ts                (new) page-mode e2e (SC-002)
```

## Implementation

### AST changes

None.

### Parser / grammar changes

None.

### CLI changes

None.

### Desktop / web UI changes

- **Page-mode workspace (FR-001/FR-007)**: in page presentation only, render
  the mockup-11 two-column layout — left instrument list (name, type tag,
  channel colour via `--bb-channel`/`getChannelColor` when bound, used ×N
  from the new projection, Unused tag; selection routes through the existing
  `selectInstrument` path with the dirty guard); right column: identity
  header (name, type select, chip/usage line) above the scrollable settings;
  docked commit footer (Live edit toggle distinguished from transport Live,
  draft-state text, Apply/Revert with availability) replacing the modal
  chrome toolbar buttons in page mode. Settings scroll independently of the
  footer at 1024×700 (SC-001). Section structure per decision 6
  (scrolling form + collapsible sections in page mode; tabs stay in modal).
- **Sound/Sweep parameter bar (FR-004)**: schema-driven fields rendered in
  the parameter-bar vocabulary — labelled sliders with exact values for
  ranges, number fields for small integers, named choices for enums;
  "Writes to instrument `<name>` · Used ×N" target caption; no FM-1 encoder
  labels or unused slots; only applicable controls per type (`whenType`
  guards). Draft model untouched. Note: this is the mockup-06 parameter-bar
  visual language, not the rotary knob bar — SOUND/SWEEP knob pages were
  deliberately removed from the latter (`knob-model.ts:66-70`).
- **Hardware previews + wave (FR-002/FR-003)**: envelope/sweep sections keep
  their editors (`EnvelopeEditor` `:3005`, `SweepEditor` `:3148`) with
  previews; wave editor inline (decision 1) with click/drag painting **and**
  per-sample exact number inputs (decision 5) editing the same 32-sample
  draft, levels 0–15; signed macro offsets keep the visible zero baseline;
  macro step values and loop status editable as text without dragging;
  previews follow draft edits.
- **Subpattern (FR-008)**: preserve the 103 workflow — attached name or
  unattached state at the top of settings, row editing revealed on demand,
  Create/Attach/Detach/add-remove row/source reveal/shared-definition
  notice; rows support Empty/Offset/Vol/Timbre/Fx/Jump/Halt; only local
  Game Boy instruments have write controls; attached subpattern locks
  software macros; GB Noise keeps editable `uge_note` separate from
  audition-only notes.
- **Audition strip (FR-005)**: docked strip preserves the 098/103 preview
  modes — melodic piano with computer-key captions + octave controls;
  oneshot Trigger; uge_note Trigger + audition-only UGE strip; MIDI
  enablement/device/feedback visible in all modes; computer keys never
  intercept typing in editor fields (existing
  `instrument-editor-keys.ts` gating); audition uses current instrument or
  draft; one undo per apply.
- **Preserved capabilities** (spec "Remaining mockup coverage gaps" — the
  mockup not illustrating a control is not a removal): default note,
  envelope preview, sweep controls, hex paste + shape presets, macro
  add/remove + loop-point editing, imported-instrument read-only state +
  **Copy into song**, NES DMC source selector (Bundled/Local/HTTPS/GitHub)
  with **Browse…** only for Local per 103.
- **Modal unchanged (FR-006)**: the Code-mode modal path is not modified;
  existing modal tests are the regression suite.

### Export changes

None.

### Documentation updates

- `docs/qa/visual-composition-workspace.md` — side-by-side record vs mockup
  11 (both themes, 1024×700 / 1280 / 1920).
- User-facing instrument docs under `docs/` if the page layout changes
  composer-facing workflows (T901).

## Testing strategy

### Unit tests

- `packages/app-core/tests/instrument-editor.test.ts`: `instrumentUsageCounts`
  projection — counts match channel refs + INS markers; unbound instruments
  count zero; songs without instruments yield empty map.
- `apps/desktop/tests/instrument-page.test.ts` (new, jsdom): page-mode list
  rendering (colour/type/usage), type switch swapping fields (pulse1 → wave
  acceptance scenario), draft/Apply/Revert from the footer, subpattern
  attach/detach + macro locking, read-only imported instruments, per-sample
  wave inputs editing the same draft as canvas painting.

### Integration tests

- `apps/desktop/tests/e2e/instrument-page.spec.ts` (new, Playwright):
  page-mode e2e per SC-002 — type switch, waveform drawing + exact entry,
  audition from the screen, computer keys and MIDI, subpattern
  attach/edit/detach + macro locking, apply/revert, read-only instruments.
- Existing suites kept green: `instrument-session.test.ts`,
  `instrument-editor-keys.test.ts`, `desktop-knob-bar.test.ts`, all app-core
  instrument-editor suites; modal-presentation regression pass (FR-006).

### Manual / QA

- SC-001 side-by-side vs mockup 11, both themes, 1024×700 / 1280 / 1920 px;
  at minimum size settings scroll independently of the commit footer.
  Record in `docs/qa/visual-composition-workspace.md`.
- SC-003: `mockups:check` green (mockup 11 already regenerated).

## Migration and compatibility

No migration. Page-mode users gain the mockup-11 layout; modal (Code mode)
behavior is byte-identical. Drafts in flight during page switches keep the
existing dirty-guard routing (`desktop-workspace.ts:1266-1278`).

## Verification mapping

- **SC-001**: side-by-side vs mockup 11 passes both themes at 1024×700,
  1280 and 1920 px; at minimum size the settings scroll independently of
  the commit footer.
- **SC-002**: all existing instrument-editor tests pass; new page-mode
  jsdom + e2e cover type switch, waveform drawing and exact entry, audition
  from the screen, computer keys and MIDI, subpattern attach/edit/detach
  and macro locking, apply/revert, and read-only instruments.
- **SC-003**: `mockups:check` green (mockup 11 already regenerated).
