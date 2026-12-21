# Tasks: Transport strip redesign (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

- **[P]**: can run in parallel (different files, no shared-write dependency)
- **[USn]**: maps to a user story in spec.md

## Phase 0: app-core — fit-level parameterization + merged Play/Pause

- [x] T001 `packages/app-core/src/playback/transport-bar-fit.ts`: `attachTransportBarFit(el, options?: { maxLevel?: number })` — cap the fit loop at `maxLevel` (default 5, web-ui unchanged); export the options type from `packages/app-core/src/playback/index.ts`.
- [x] T002 `packages/app-core/tests/transport-bar-fit.test.ts`: default behavior unchanged (levels 0–5); new `maxLevel: 3` cases (stops at 3, position/rewind/apply/loop/chip/live classes still just read `data-fit-level`).
- [x] T003 `packages/app-core/src/playback/transport-controls.ts`: add opt-in `mergedPlayPause?: boolean` to `TransportControlsConfig`; when true, `updateButtonStates` drives the single button — stopped → `aria-label="Play"`, `▶`, disabled only when `hasErrors`; playing → `aria-label="Pause"`, `⏸`, enabled; paused → `aria-label="Play"`, `▶` (resume). State-gated `handlePlay`/`handlePause` already compose on one element; no change when the flag is absent.
- [x] T004 `packages/app-core/tests/transport-controls.test.ts` (or new test file if none exists): merged mode — single element gets correct aria-label/text/disabled per state; play→pause→resume via clicks; two-button mode unchanged.

**Checkpoint**: app-core compiles, existing app-core tests green, web-ui default path untouched.

## Phase 1: Desktop strip rewrite

- [x] T010 [US1] `apps/desktop/src/renderer/src/features/transport/DesktopTransportBar.tsx`: new strip markup per mockup 13 — Rewind, single Play/Pause (`.transport-play`), Stop, Apply, Loop (`.transport-loop`, `aria-pressed`), position readout (`.transport-position`, `aria-label="Position, bar N beat M"`, text `001:1`), BPM button (`.transport-bpm`, `140 BPM`, `aria-label="Tempo: 140 BPM. Open tempo editor"`), chip label (`.transport-chip`), Live (`.transport-live`, `aria-pressed`, `⚡ Live off/on`). Remove all `.bb-transport__lcd*` blocks, beat LED, nudge wrap, Rec button, and vol group from the DOM. Tooltips carry shortcuts via `formatCommandShortcut` (Play F5, Stop F8, Apply Ctrl+Enter).
- [x] T011 [US2] Same file, handle: `playButton` + `pauseButton` alias the single button; `stopButton`/`applyButton`/`liveButton`/`rewindButton`/`loopButton` keep `data-button` attrs; `recordButton` = detached `<button>` — kept only as the `onArmedChanged` target for MIDI step entry, never in the strip (strip identical in both modes, FR-006; step entry itself stays reachable in Code view via command palette `midiStepEntry.toggle`); `volKnob` = inert stub (`el`: detached div, `onChange`/`setValue`/`redraw` no-ops) and `setVol` no-op; `setBpm` updates button text + aria-label; `setBarBeat`/`resetPosition` drive `.transport-position`; `setLoopActive` sets `aria-pressed` on the loop button; drop `setTimeLabel`/`setStep`/`flashBeatLed`/`bpmDownButton`/`bpmUpButton`.
- [x] T012 [US1] New `apps/desktop/src/renderer/src/features/transport/TempoEditorPopover.tsx`: popover anchored to the BPM button with a **numeric input only** (validated, clamp 20–300 — no ± steppers; tempo is also editable by typing `bpm` in Code mode and later via 132's Song Settings); commit writes the `bpm N` directive in one undoable source edit (same `executeEdits` path visual write-backs use); Escape / outside click closes, focus returns to the BPM button. BPM button click opens it; handle exposes `bpmButton` + `openTempoEditor()` (programmatic open for 132's FR-002).
- [x] T013 `apps/desktop/src/renderer/src/styles.css` + `features/app-bar/app-bar.css`: token-only strip styles; fit rules `[data-fit-level="1"]` hides `.transport-position`, `"2"` + `.transport-rewind`/`.transport-apply`, `"3"` + `.transport-loop`/`.transport-chip`/`.transport-live`; wire `attachTransportBarFit(el, { maxLevel: 3 })`; retire desktop-side `.bb-transport__lcd*` / beat-LED / nudge / vol-knob CSS (web-ui `styles.css` untouched). Active Loop/Live styling via `aria-pressed="true"`.
- [x] T014 [P] `apps/desktop/src/renderer/src/features/app-bar/AppBar.tsx`: update the header comment (cut-down strip per mockup 13 / §1.16, identical in both modes — no markup change expected).
- [x] T015 [US2] `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`: remove `setTimeLabel` / `setStep` / `flashBeatLed` calls; keep `setBarBeat` / `resetPosition` (position readout) and the inert `volKnob.redraw()`; construct `TransportControls` with `playButton === pauseButton` + `mergedPlayPause: true`.
- [x] T016 [US2] `apps/desktop/src/renderer/src/lib/full-ide-setup.ts` + `FullIdeTransportHandle`: remove `bpmDownButton`/`bpmUpButton` + `attachHoldRepeat` and the now-unreachable runtime-override path (`applyBpmStep`/`setBpmOverride`/override decoration — the popover writes the `bpm` directive directly and `parse:success` refreshes `currentBpm`/`setBpm`); keep inert `setVol`/`volKnob.onChange` calls; `recordButton` wiring unchanged (detached element — MIDI step entry remains armable from Code view via the `midiStepEntry.*` command-palette commands and `window.__beatbax_midiStepEntry`; no Visual-view role since step entry is Monaco/`pat`-body-bound); `applyLiveMode` also sets `aria-pressed` on the live button; `applyLoopMode` keeps `setLoopActive` (aria-pressed).
- [x] T017 [US1] FR-008 `apps/desktop/src/renderer/src/components/shell/status-bar.ts`: render `playbackTimeLabel` in the status bar (replace the reserved no-op listener at line ~433); `PlaybackManager` already sets the atom.
- [x] T018 [US2] Record armed indicator in `apps/desktop/src/renderer/src/components/shell/status-bar.ts`: a `● Rec` status-bar item shown while MIDI step entry is armed, fed from the existing `onArmedChanged` callback in `full-ide-setup.ts` (via an event-bus event or small store atom; `desktop-workspace.ts:834` already exposes `isMidiRecordArmed`). Token-styled, `aria-live` polite; visible only when armed (only reachable from Code view).

**Checkpoint**: strip renders per mockup 13 at 1920/1024 in both themes and both modes; no LCD/knob/LED elements under the transport row (grep audit).

## Phase 2: Tests + verification

- [x] T020 [P] `apps/desktop/tests/desktop-transport-strip.test.tsx` (new jsdom): persistent control set present; `playButton === pauseButton`; loop/live `aria-pressed`; `setBpm`/`setBarBeat`/`setLoopActive` update the strip; inert `setVol`/`volKnob` safe to call; no `.bb-transport__lcd` / rotary-knob / record button in the strip DOM; `data-fit-level` 0–3; `recordButton` exists on the handle but is detached, and `window.__beatbax_midiStepEntry` wiring is untouched (Code-view step entry via command palette); status bar shows the `● Rec` armed indicator when `onArmedChanged(true)` fires and hides it on disarm.
- [x] T021 `apps/desktop/tests/e2e/seamless-shell.spec.ts`: replace LCD / vol-group / `data-fit-level /^[0-5]$/` assertions with strip assertions (fit /^[0-3]$/, position readout hides first at 1024 px, Play/Stop/BPM survive at narrow widths, identical in Visual and Code).
- [x] T022 `apps/desktop/tests/e2e/desktop-integration.spec.ts`: replace `.bb-transport__vol-knob` (line ~170) and `[data-lcd="vol"]` (line ~783) assertions with strip equivalents; volume behavior now asserted via Settings/mixer source only.
- [x] T023 app-core (970), desktop jsdom (732), web-ui (321) suites green; `mockups:check` green (SC-001); desktop typecheck node+web green; token audit: strip CSS uses tokens only. E2E specs updated but NOT run — Electron cannot launch in this sandbox (`bad option: --no-sandbox` at launch, all specs fail identically); run `npm run test:e2e` in a desktop environment to close SC-002/SC-003.

**Checkpoint**: SC-001..SC-003 green.

## Polish

- [x] T900 Move this folder to `specs/complete/125-transport-strip-redesign/` and update `specs/STATUS.md` (mark shipped; unblocks 132's tempo path) when shipped. — shipped in #314; the T023 e2e caveat closed with CI: "Validate desktop shell" (46 specs) and all three OS jobs green on the final head.
