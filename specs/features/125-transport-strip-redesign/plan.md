# Implementation Plan: Transport strip redesign (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-20 | **Branch**: `feat/125-transport-strip-redesign`

## Summary

Replace the legacy LCD/rotary-knob transport in the app-bar transport row
(`features/transport/DesktopTransportBar.tsx`) with the cut-down strip from
[mockup 13](../../global/mockups/13-transport-strip.html) and
component-guidelines.md §1.16. The strip renders, in order: Rewind, a single
state-reflecting Play/Pause button, Stop, Apply, Loop (`aria-pressed`), a
compact bar:beat position readout, a BPM button that opens the tempo editor,
the chip label, and a Live toggle (`aria-pressed`). All LCD readouts (BPM /
TIME / BAR:BT / STEP / LOOP / VOL), the beat LED, the BPM nudge buttons, the
Rec button, and the rotary volume knob leave the strip. `data-fit-level`
compaction is retained but re-leveled to 0–3: the position readout hides first,
then Rewind and Apply, then Loop / chip / Live; Play/Pause, Stop, and BPM
always survive. Playback time moves to the status bar. The strip is identical
in Visual and Code mode; View → Transport Bar still hides the whole row.

## Resolved decisions (2026-12-20)

1. **Tempo editor** — the BPM button opens a popover anchored to it with a
   **numeric input only** (validated, clamped 20–300); commit **writes the
   `bpm` directive in one undoable source edit** (132 routes its tempo path
   here). No ± nudge steppers anywhere: the strip has no nudge controls (US1
   test), the popover doesn't re-add them, and tempo can also be edited by
   typing `bpm` in Code mode or via 132's Song Settings. The legacy
   runtime-override machinery (`setBpmOverride` + "← runtime" decoration) is
   no longer reachable from any UI and is cleaned up accordingly.
2. **Master volume until 130 lands** — knob and VOL LCD are removed from the
   strip now; `setVol` / `volKnob` stay on `DesktopTransportBarHandle` as inert
   stubs so `full-ide-setup.ts` / `desktop-workspace.ts` wiring compiles and
   behaves unchanged (volume still adjustable via Settings/mixer events).
3. **Play/Pause** — one button in the strip; `playButton` and `pauseButton`
   alias the same element; app-core `TransportControls` gains an opt-in
   merged-button mode (aria-label/disabled/textContent reflect state) used only
   by desktop — web-ui's two-button path is untouched.
4. **Record / MIDI step entry** — Rec leaves the strip in **both** modes
   (FR-006 requires an identical strip; a Code-only button would break that).
   Step recording itself stays available in Code view via the command palette
   (`midiStepEntry.arm` / `disarm` / `toggle`, backed by
   `window.__beatbax_midiStepEntry`) and Settings; the handle keeps
   `recordButton` as a detached element so the `onArmedChanged` wiring in
   `full-ide-setup.ts` keeps working unchanged. In Visual view step entry is
   inert by design: `MidiStepEntryController` drives the Monaco cursor inside
   `pat` bodies (`isCursorInsidePatBody`), and Visual edits go through the
   step-editor grid, so there is no Record role there — the spec non-goal
   ("Record remains disabled and is not part of the strip") covers this.
5. **Record armed indicator** — with Rec off the strip, the armed state gets a
   visible home in the **status bar** (a `● Rec` indicator), fed by the
   existing `onArmedChanged` callback / `isMidiRecordArmed`
   (`desktop-workspace.ts:834`). It can only be armed from Code view, so no
   mode-specific logic is needed.

## Coupling with spec 132 (song-level-directive-settings)

- 132 is explicitly ordered after 125 and its pending decision 2 / FR-002 are
  "blocked on spec 125's tempo editor": today the transport only has ±1
  **runtime** nudge buttons, which 125 removes. After 125 the BPM-button tempo
  editor is the *single* tempo editing path.
- Therefore 125's handle must expose a programmatic `openTempoEditor()` (not
  just a click handler) so 132's Song Settings can display the saved BPM and
  route **Edit tempo** to the same popover — 132 FR-002 forbids duplicating it.
- Per the resolved decision, the popover is a numeric input (no nudge steppers)
  whose commit writes the `bpm` directive in one undoable edit; that is also
  the path 132's FR-009 expects for saved settings, and `parse:success` →
  `setBpm` keeps the strip button in sync when the directive changes from
  either surface (or from typing in Code mode).
- 132's Song Settings summary reads the saved BPM from the AST/source — no
  handle change needed beyond `setBpm` label sync.

## Technical context

- **Packages / surfaces**:
  - `packages/app-core` — `playback/transport-bar-fit.ts` (parameterize
    `maxLevel`, default 5 keeps web-ui unchanged), `playback/transport-controls.ts`
    (opt-in `mergedPlayPause`), plus unit tests.
  - `apps/desktop` — `features/transport/DesktopTransportBar.tsx` (strip
    rewrite), new `features/transport/TempoEditorPopover.tsx`,
    `features/app-bar/AppBar.tsx` (comment), `styles.css` +
    `features/app-bar/app-bar.css` (strip styles, fit-level rules, retire legacy
    transport LCD/knob CSS on the desktop side only), `lib/desktop-workspace.ts`,
    `lib/full-ide-setup.ts`, `components/shell/status-bar.ts` (render
    `playbackTimeLabel`), e2e specs.
- **Language**: TypeScript (strict), ESM; React via `renderToStaticMarkup` for
  the strip, as today.
- **Testing**: Jest — app-core unit tests (`packages/app-core/tests/`), desktop
  jsdom tests (`apps/desktop/tests/`), Playwright e2e
  (`apps/desktop/tests/e2e/`); `npm test` includes `mockups:check`.
- **Client profile**: desktop-full. Web-lite (spec 123) is a non-goal: its
  `transport-bar.ts` and `styles.css` keep the legacy rack and the default
  5-level fit.
- **Handle API (FR-005)**: `DesktopTransportBarHandle` keeps `el`, both button
  fields, `dispose/show/hide/toggle/isVisible`, `setBpm`, `setBarBeat`,
  `setLoopActive`, `resetPosition`, inert `setVol`/`volKnob`, and detached
  `recordButton`. `setTimeLabel` / `setStep` / `flashBeatLed` /
  `bpmDownButton` / `bpmUpButton` are removed (their LCD/LED/nudge targets are
  gone); the few call sites in `desktop-workspace.ts` / `full-ide-setup.ts` are
  updated. `TransportControls` is constructed with `playButton === pauseButton`
  plus `mergedPlayPause: true`; the existing state-gated `handlePlay` /
  `handlePause` listeners compose correctly on one element (stopped → play,
  playing → pause, paused → resume), so shortcuts and `App.tsx` clicks keep
  working.
- **Tempo editor**: popover anchored to the BPM button with a numeric input
  (clamp 20–300) — no nudge steppers; commit writes the `bpm N` line through
  the same undoable-edit path visual write-backs use (Monaco `executeEdits`
  via the editor handle, so it lands in the shared undo stack — see 136);
  parse:success then refreshes `currentBpm`/`setBpm`. Escape / outside click
  closes and returns focus to the BPM button.
- **Fit levels**: `attachTransportBarFit(el, { maxLevel: 3 })` on desktop. CSS:
  level ≥ 1 hides `.transport-position`; ≥ 2 also hides `.transport-rewind` +
  `.transport-apply`; ≥ 3 also hides `.transport-loop`, `.transport-chip`,
  `.transport-live`. Tokens only (`--bb-color-*`, `--bb-space-*`); zero
  hardcoded colours (SC-003).
- **Status bar time (FR-008)**: `playbackTimeLabel` is already set by
  `PlaybackManager`; `status-bar.ts` currently has a reserved no-op listener —
  render the label in the status bar and drop the transport TIME LCD.

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or language behavior — the tempo editor writes the
      existing `bpm` directive; no parser/AST/ISM change
- [x] AST / ISM / scheduler / expansion impact identified — none; UI + one
      source edit through the existing undoable-edit path
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
- [x] Determinism and compatibility preserved — `data-fit-level` mechanism
      retained (re-leveled, overflow-measured as before); web-ui untouched via
      default `maxLevel: 5`; handle API behaviour unchanged (FR-005)
- [x] Tests planned — SC-001 mockups:check stays green; SC-002 grep-audit + e2e
      side-by-side; SC-003 e2e transport tests + token audit

**Exceptions**: none.

## Project structure

```
packages/app-core/src/playback/transport-bar-fit.ts      maxLevel option (default 5)
packages/app-core/src/playback/transport-controls.ts     mergedPlayPause opt-in
packages/app-core/tests/transport-bar-fit.test.ts         + maxLevel cases
packages/app-core/tests/transport-controls.test.ts        + merged-mode cases (or new file)
apps/desktop/src/renderer/src/features/transport/
  DesktopTransportBar.tsx                                 strip rewrite + handle
  TempoEditorPopover.tsx                                  new: BPM popover editor
  rotary-knob.ts                                          stays (knob bar uses it)
apps/desktop/src/renderer/src/features/app-bar/
  AppBar.tsx                                              comment only
  app-bar.css                                             strip layout in the row
apps/desktop/src/renderer/src/styles.css                  strip styles + fit-level rules; retire LCD/knob CSS (desktop only)
apps/desktop/src/renderer/src/lib/desktop-workspace.ts   drop LCD call sites; keep position/volume-stub calls
apps/desktop/src/renderer/src/lib/full-ide-setup.ts       tempo popover wiring; inert vol stubs; detached recordButton
apps/desktop/src/renderer/src/components/shell/status-bar.ts  render playbackTimeLabel + Record-armed indicator
apps/desktop/tests/desktop-transport-strip.test.tsx       new jsdom tests
apps/desktop/tests/e2e/seamless-shell.spec.ts             strip assertions (fit 0–3, no LCD)
apps/desktop/tests/e2e/desktop-integration.spec.ts        replace vol-knob/LCD assertions
```

## Verification mapping

- **SC-001**: `npm run mockups:check` stays green (mockup 13 + png captures
  already committed).
- **SC-002**: e2e side-by-side at 1920/1024, both themes, both modes; grep
  audit finds no `.bb-transport__lcd` / `.rotary-knob` under the transport row.
- **SC-003**: existing e2e transport tests updated and passing; token audit of
  the new strip CSS.
