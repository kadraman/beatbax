---
title: "Mix page mockup conformance and WAV mixdown (Desktop)"
id: 130
slug: "mix-page-mockup-conformance"
status: draft
authors:
  - "kadraman"
created: "2026-12-14"
updated: "2026-12-14"
issue: "https://github.com/kadraman/beatbax/issues/301"
area: desktop
related:
  - "specs/features/125-transport-strip-redesign/spec.md (volume moves here)"
  - "specs/features/132-song-level-directive-settings/spec.md (Song Settings placement)"
  - "specs/complete/004-daw-channel-mixer/"
  - "specs/complete/055-per-channel-analyser/"
  - "specs/global/mockups/12-mixer-page.html"
  - "apps/desktop/src/renderer/src/features/visualizer/DesktopSongVisualizer.tsx (drawAnalyserWaveform)"
---

# Feature Specification: Mix page mockup conformance + export/mixdown (Desktop)

> **Status: draft.** Mockup 12 establishes the proposed Desktop layout and
> shows the approved control and export direction. It does not implement audio
> processing or export.

## Summary

Build the Visual Mix page around aligned channel strips and a dedicated
Master Output strip, plus a separate persisted Song Volume control. Channel gain
uses vertical faders with editable percentages where the chip supports runtime
gain. Mute/Solo remains available across Desktop views through shared channel
controls; the bottom mix rail is retired. The Mix page has one Export / mixdown
entry point, with WAV-specific options.

## Problem

- The legacy panel (`DesktopChannelMixer.tsx`) has channel and master faders
  but no Mix-page export controls.
- The transport duplicates master volume. Spec 125 moves live Master Output to
  Mix, where persisted Song Volume must remain a clearly separate control.

## User scenarios

### User Story 1 — Mix page matches mockup 12 (Priority: P1)

**Independent test**: At 1024×700, 1280 and 1920 px in both themes, the channel
and Master Output strips can be compared side by side. The Game Boy example
shows locked channel faders. NES shows editable Pulse 1, Pulse 2 and Noise
faders and locked Triangle and DMC faders.

### User Story 2 — Wave strip shows live per-channel audio (Priority: P1)

**Independent test**: Expand Oscilloscopes during playback. Enabled channels
show their signal using the Song Visualizer drawing path; an analyser-off
channel shows an explicit off state.

### User Story 3 — Export / mixdown from the Mix page (Priority: P2)

**Independent test**: Choose WAV and save the full song offline. Independently
toggle using the current Master Output level and respecting current Solo;
verify each option affects the render only when selected.

### User Story 4 — Distinguish saved Song Volume from live monitoring (Priority: P1)

**Independent test**: Change Song Volume and Master Output separately. Song
Volume updates the saved song setting; Master Output changes monitoring only.
WAV options can independently include Master Output in an offline render.

## Requirements

### Functional requirements

- **FR-001**: Render aligned channel strips with a channel number and name,
  current instrument, audible state, metering with peak hold, labelled vertical
  faders, directly editable percentages, and Mute/Solo. Mix owns the Master
  Output fader using the existing Desktop master volume path.
- **FR-002**: Oscilloscopes are a collapsible secondary region. Reuse the
  visualizer's per-channel waveform drawing fed by the per-channel analysers
  (055). Make the analyser-off state visible without a live-looking trace.
- **FR-003**: Enabled channel level controls use `setChannelVolume` and the
  existing per-channel chip capability check. Keep unsupported faders locked
  with a visible reason, and keep Mute/Solo usable. Reset channel volumes
  resets only supported channel levels, independently of Master Output.
- **FR-004**: The Mix header provides Unmute all, Clear solo, Reset channel
  volumes, and one Export / mixdown action. Choose from compatible, registered
  exporters; use the native Save dialog for the destination.
- **FR-005**: WAV mixdown MUST render offline with independent options for
  Master Output level and the current solo selection. Provide a place for
  optional EQ and/or compression in Advanced WAV options. Feature planning
  must specify processing and its defaults before implementation. Song-format
  exports do not inherit the WAV processing options.
- **FR-006**: Retire the bottom mix rail (122 P4c). Mute/Solo remain available
  in all editing views, including Code, via a shared Channels control. Lane
  controls and Mix use the same channel state.
- **FR-007**: There is no mixer-wide per-channel pan control. Authored note
  pan is unaffected.
- **FR-008**: The Mix page MUST provide Song Volume backed by the existing
  top-level `volume` directive and label it as saved with the song. It MUST be
  visually and behaviorally separate from live Master Output; changing Master
  Output MUST NOT write the song's `volume` directive.

### Non-goals

- Enabling runtime channel gain on chips or channels that do not support it.
- Web-lite (123).

## Success criteria

- **SC-001**: Mockup comparison passes at all three widths in both themes.
  Keyboard operation covers faders, exact entry, scope controls, and export.
- **SC-002**: Mute/Solo state is consistent across the app bar, lanes and Mix;
  the compact shell has no mix rail. Analyser-off channels show the off state.
- **SC-003**: WAV tests distinguish master and solo options, and authored-song
  format exports continue through their existing exporters.
- **SC-004**: Song Volume and live Master Output are independently adjustable;
  WAV use-Master-Output remains an explicit export-only option.

## Assumptions

- The existing WAV exporter provides an offline render path. Applying runtime
  mixer state and optional processing to that path requires implementation.

## Open questions

1. Which EQ/compression controls, signal ordering and defaults belong in the first version?
2. How should WAV apply monitoring mute and channel gain when the Solo option is off?

## References

- Mockup: `specs/global/mockups/12-mixer-page.html` (+ png both themes)
- `apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx`
- `packages/app-core/src/stores/channel.store.ts`
- `apps/desktop/src/renderer/src/features/visualizer/DesktopSongVisualizer.tsx:390` (drawAnalyserWaveform)
