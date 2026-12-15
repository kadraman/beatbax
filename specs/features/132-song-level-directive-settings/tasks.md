# Tasks: Song-level directive settings (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 0: Foundation

- [x] T001 Confirm existing directives and control boundaries in the feature spec and mockups; no language or engine changes.
- [x] T002 Add the Song Settings / Mix volume mockup design and generated captures.

**Checkpoint**: design review and mockup drift check pass.

## Phase 1: Song Settings

- [ ] T010 [US1] Add a compact summary below metadata and an in-place editor with Save/Cancel and source-backed `stepsPerBar` and scale controls in `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`, projecting current values in `packages/app-core/src/editor/song-page-model.ts`.
- [ ] T011 [US1] Show BPM in `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx` and route tempo editing to `apps/desktop/src/renderer/src/features/transport/DesktopTransportBar.tsx`.
- [ ] T012 [US2] Show chip identity read-only and add the NES/SMS-only region control in `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`.
- [ ] T013 [US1,US2] Test the summary, Save/Cancel, parser diagnostics, and undo in `apps/desktop/tests/desktop-song-page.test.ts`.

**Checkpoint**: musical settings round-trip without changing parser or scheduler semantics.

## Phase 2: Mix volume separation

- [ ] T020 [US3] Add saved Song Volume to `apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx` and distinguish it from live Master Output.
- [ ] T021 [US3] Test source-backed Song Volume, source-independent Master Output, and independent WAV options in `apps/desktop/tests/desktop-channel-mixer.test.ts`.

## Polish

- [ ] T900 Keep directive and Mix guidance accurate in `docs/grammar/metadata-directives.md` and the relevant Desktop documentation if control behavior changes.
- [ ] T901 Run targeted tests and `npm run mockups:check`.
- [ ] T902 Move this folder to `specs/complete/132-song-level-directive-settings/` and update `specs/STATUS.md` when shipped.
