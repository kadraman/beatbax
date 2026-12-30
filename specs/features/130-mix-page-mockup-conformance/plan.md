# Implementation Plan: Mix page mockup conformance + WAV mixdown (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-30 | **Branch**: `feat/130-mix-page-mockup-conformance`

## Summary

Restyle the Visual Mix page to mockup 12 over the **existing** mixer state
— this spec does not re-derive volume semantics: 125/132 already shipped
live Master Output and saved Song Volume as separate controls
(`DesktopChannelMixer.tsx:607-667` — Song Volume backed by the `volume`
directive via `setVolumeDirective`,
`packages/app-core/src/editor/song-settings-writeback.ts:230`; Master Output
is live monitoring gain only). 130 adds: mockup-12 page layout with aligned
channel strips + Master Output strip, vertical faders with directly editable
percentages (FR-001), a collapsible oscilloscopes region reusing the
visualizer drawing path (FR-002), a Mix-header Export/mixdown entry with
WAV options (FR-004/005), retirement of the bottom mix rail with shared
Mute/Solo across views (FR-006), and locked-fader reasons per chip
capability (FR-003).

Codebase facts established during planning (2026-12-30):

- The Mix page currently hosts the rail component itself:
  `applyVisualPage('mix')` calls `channelMixer?.show?.()` and toggles
  `bb-visual-page-mix`
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts`). The component
  (`apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx`,
  946 lines) still docks full-width at the workspace bottom with FR-016
  auto-collapse (:68, :102) — that rail is what FR-006 retires.
- Shared channel state already lives in
  `packages/app-core/src/stores/channel.store.ts` (`channelStates`,
  `setChannelMuted`/`setChannelSoloed`/`setChannelVolume`, `unmuteAll`,
  `clearAllSolo`, `isChannelAudible`) — FR-006 "same channel state" is
  mostly wiring, not new state.
- Oscilloscope drawing exists: `drawAnalyserWaveform`
  (`apps/desktop/src/renderer/src/features/visualizer/DesktopSongVisualizer.tsx:391`)
  fed by per-channel analysers (055) via `channelWaveformsRef` (:470).
- WAV offline render exists: `packages/engine/src/export/plugins/wav.plugin.ts`
  + `packages/engine/src/export/wavWriter.ts`; Desktop export flows through
  `handleExport`/`handleDesktopExportData`
  (`apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1017-1031`),
  `ExportFormat` from `@beatbax/app-core/export/export-manager`.
- Metering with peak hold already aggregates per channel
  (`DesktopChannelMixer.tsx:334`).

## Open decisions to resolve before implementation

1. **Runtime-gain capability check** (FR-003): the spec assumes an
   "existing per-channel chip capability check" for runtime channel gain.
   Planning recon could **not** locate an explicit gain-capability flag in
   `packages/ui-tokens/src/channel-meta.ts` or `packages/engine/src/chips/types.ts`.
   Task T000 must confirm where the check lives (or define it) before any
   fader-locking work — Game Boy locked vs NES editable faders per the
   spec's US1 example depend on it.
2. **Advanced WAV processing** (FR-005 + spec OQ1): EQ/compression controls,
   ordering and defaults are unspecified. FR-005 requires processing and
   defaults to be specified **before** implementation. Proposed: land the
   Export entry + Master Output / Solo options first (US3 core), and spec
   Advanced EQ/compression as an explicit v1 decision or follow-up spec —
   do not implement unspecified processing. Maintainer decision (T900).
3. **WAV mute/gain semantics when Solo is off** (spec OQ2): proposed —
   offline render always applies per-channel volumes; the Solo option
   applies the current solo selection; monitoring mute is not applied
   unless an explicit option says so. Confirm with maintainer (T900).

## Technical context

- **Layout**: mockup 12 (`specs/global/mockups/12-mixer-page.html` + png
  both themes) — aligned channel strips (number/name, current instrument,
  audible state, metering with peak hold, vertical fader, editable
  percentage, Mute/Solo) + dedicated Master Output strip + Song Volume
  (saved) kept visibly separate (FR-008, already behaviorally shipped).
- **Faders**: vertical, labelled, directly editable percentages; enabled
  channels use `setChannelVolume` (`channel.store.ts:97`) — note the
  existing mixer writes `1 - pct` (:386); keep semantics consistent.
  Unsupported faders locked with a visible reason (depends on decision 1).
- **Oscilloscopes**: collapsible secondary region reusing
  `drawAnalyserWaveform` + per-channel analysers; analyser-off channels
  show an explicit off state, not a live-looking trace (FR-002).
- **Export**: one Mix-header Export/mixdown action (FR-004) listing
  compatible registered exporters, native Save dialog for destination;
  WAV options: include Master Output level, respect current Solo
  (independent toggles, US3); offline render via the existing WAV plugin
  path. Song-format exports do not inherit WAV processing options (FR-005).
- **Rail retirement**: remove the bottom dock + FR-016 auto-collapse;
  Mute/Solo remain available in all editing views including Code via a
  shared Channels control backed by `channel.store.ts` (FR-006).
- **No per-channel pan** (FR-007) — authored note pan unaffected.
- **Client profile**: desktop-full; web-lite out of scope (123). Tokens per
  122; responsive at app-shell breakpoints 1100/1440, min 1024×700.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — Song Volume writes the
      existing `volume` directive via `setVolumeDirective`; no new directives
- [x] AST / ISM / scheduler / expansion impact identified — none for the
      page; WAV mixdown applies runtime mixer state at render time only
      (offline path), authored song data untouched
- [x] Plugins remain isolated; core gains no plugin dependencies — exporters
      are consumed through the existing registry
- [x] Determinism and compatibility preserved — offline render is
      deterministic given source + explicit options; live monitoring
      behavior unchanged unless the user moves a control
- [x] Tests planned — mixer/store tests extended, WAV option tests
      (SC-003), existing suites kept green; `mockups:check` (SC-001)

**Exceptions**: none.

## Project structure

```
apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx   mockup-12 page layout over existing state; rail retirement
apps/desktop/src/renderer/src/lib/desktop-workspace.ts                 Mix page hosting; shared Mute/Solo control wiring; export entry
packages/app-core/src/stores/channel.store.ts                          shared state (extend only if needed)
apps/desktop/src/renderer/src/features/visualizer/DesktopSongVisualizer.tsx  reuse drawAnalyserWaveform (no fork)
packages/engine/src/export/plugins/wav.plugin.ts                       offline render options plumbing (master/solo)
apps/desktop/src/renderer/src/styles.css                               mockup-12 vocabulary, token-only
apps/desktop/tests/mixer-page.test.ts                                  (new) jsdom
apps/desktop/tests/e2e/                                                (new) mix page e2e if maintainer wants
```

## Verification mapping

- **SC-001**: side-by-side vs mockup 12 at 1024×700 / 1280 / 1920, both
  themes; keyboard operation covers faders, exact entry, scope controls,
  export.
- **SC-002**: Mute/Solo consistent across app bar, lanes and Mix; no mix
  rail in the compact shell; analyser-off channels show the off state.
- **SC-003**: WAV tests distinguish master and solo options; authored-song
  format exports unchanged.
- **SC-004**: Song Volume and Master Output independently adjustable;
  use-Master-Output remains an explicit export-only option.
