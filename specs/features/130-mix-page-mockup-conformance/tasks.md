# Tasks: Mix page mockup conformance + WAV mixdown (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

**Ordering note**: builds on shipped 125/132 (Master Output vs saved Song
Volume separation already in `DesktopChannelMixer.tsx`), 055 (per-channel
analysers), 122 (tokens/app-shell). Independent of 128/129/131.

## Phase 0: Foundation / verification

- [ ] T000 Locate (or define) the per-channel runtime-gain capability check
  required by FR-003 — planning recon found no explicit gain-capability flag
  in `packages/ui-tokens/src/channel-meta.ts` or
  `packages/engine/src/chips/types.ts`. Record where the check lives (or the
  new flag + chip values: Game Boy locked, NES Pulse 1/2/Noise editable,
  Triangle/DMC locked per US1) in plan.md before fader work starts.
  Blocked on maintainer confirmation (T900).
- [ ] T001 [P] Capture the mockup-12 side-by-side baseline:
  `specs/global/mockups/12-mixer-page.html` (+ png both themes) vs the
  current Mix page at 1024×700 / 1280 / 1920; record gaps in
  `docs/qa/visual-composition-workspace.md`.

**Checkpoint**: capability check located/defined; gap list recorded.

## Phase 1: Mockup-12 page layout (US1, FR-001)

- [ ] T010 [US1] `apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx`:
  restyle into the mockup-12 page layout over the existing state — aligned
  channel strips (channel number + name, current instrument, audible state,
  metering with peak hold per :334, Mute/Solo) + dedicated Master Output
  strip + Song Volume (saved) visually separate (FR-008, behavior already
  shipped — preserve it). Token-only styles in
  `apps/desktop/src/renderer/src/styles.css` (122; light + dark; breakpoints
  1100/1440, min 1024×700).
- [ ] T011 [US1] Vertical labelled faders with directly editable percentages
  (FR-001): enabled channels write via `setChannelVolume`
  (`packages/app-core/src/stores/channel.store.ts:97`) — keep the existing
  `1 - pct` semantics (:386) consistent; unsupported faders locked with a
  visible reason per the T000 capability check (FR-003); Mute/Solo stay
  usable on locked channels; keyboard operation for faders + exact entry
  (SC-001).
- [ ] T012 [US1] Mix header actions (FR-004): Unmute all (`unmuteAll`),
  Clear solo (`clearAllSolo`), Reset channel volumes (supported channels
  only, independent of Master Output, FR-003), and one Export / mixdown
  action (wired in Phase 3).

**Checkpoint**: US1 independently testable — side-by-side vs mockup 12
passes at all three widths, both themes; Game Boy faders locked with
reasons, NES editable per capability.

## Phase 2: Oscilloscopes (US2, FR-002)

- [ ] T020 [US2] Collapsible oscilloscopes region on the Mix page reusing
  `drawAnalyserWaveform`
  (`apps/desktop/src/renderer/src/features/visualizer/DesktopSongVisualizer.tsx:391`)
  fed by the per-channel analysers (055) — no fork of the drawing path;
  analyser-off channels show an explicit off state, not a live-looking
  trace; region collapsed by default with a visible toggle.

**Checkpoint**: US2 independently testable — enabled channels show their
signal during playback; off channels show the off state.

## Phase 3: Export / mixdown (US3, FR-004/005)

- [ ] T030 [US3] Export / mixdown entry from the Mix header (FR-004): list
  compatible registered exporters (`ExportFormat` via
  `@beatbax/app-core/export/export-manager`), native Save dialog for the
  destination, routed through the existing `handleExport` /
  `handleDesktopExportData`
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1017-1031`).
- [ ] T031 [US3] WAV options (US3): independent toggles for "use current
  Master Output level" and "respect current Solo"; offline render through
  the existing WAV path (`packages/engine/src/export/plugins/wav.plugin.ts`,
  `packages/engine/src/export/wavWriter.ts`) with the options plumbed
  through; mute/gain semantics per plan decision 3; song-format exports do
  not inherit WAV options (FR-005). Advanced EQ/compression: placeholder
  only per plan decision 2 — no unspecified processing (FR-005 gate).
- [ ] T032 [US3] Tests: WAV option tests distinguishing master and solo
  options (SC-003); authored-song format exports continue through their
  existing exporters unchanged.

**Checkpoint**: US3 independently testable — each option affects the render
only when selected; SC-003 green.

## Phase 4: Rail retirement + shared Mute/Solo (FR-006, SC-002)

- [ ] T040 `apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx`
  + `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`: retire the
  bottom mix rail (remove the full-width bottom dock and the FR-016
  auto-collapse behavior :68/:102); Mute/Solo remain available in all
  editing views including Code via a shared Channels control backed by
  `packages/app-core/src/stores/channel.store.ts` — lane controls, app bar
  and Mix all read the same `channelStates`.
- [ ] T041 Tests: Mute/Solo state consistent across app bar, lanes and Mix
  (SC-002); compact shell has no mix rail; existing mixer/store suites
  extended and green.

**Checkpoint**: SC-002 green; no regression in Code-mode channel controls.

## Phase 5: Conformance (SC-001..004)

- [ ] T050 [P] `apps/desktop/tests/mixer-page.test.ts` (new): jsdom — strip
  anatomy, fader lock reasons, editable percentages, header actions,
  Song Volume vs Master Output independence (SC-004), oscillators off
  state, export option toggles.
- [ ] T051 Full `npm test` green including `mockups:check`; side-by-side vs
  mockup 12 recorded in `docs/qa/visual-composition-workspace.md`
  (SC-001); keyboard operation pass (SC-001).

**Checkpoint**: SC-001..SC-004 green; no coverage reduced (constitution VII).

## Polish

- [ ] T900 Resolve plan decisions 1–3 with the maintainer before
  implementation (capability check location, Advanced WAV processing scope,
  WAV mute/gain semantics) and record them in `spec.md` (open questions).
- [ ] T901 When shipped: move folder to
  `specs/complete/130-mix-page-mockup-conformance/`, update
  `specs/STATUS.md`, and link spec.md/plan.md/tasks.md from the
  implementation PR (issue #301).
